import { Response } from "express";
import { unlink } from "fs/promises";
import { findContractExpiries, findContractLotSize, searchInstruments } from "../services/instrumentSearch.service";
import { pool } from "../db";
import { AuthRequest } from "../middlewares/auth.middleware";
import { Router } from "express";
import { createAuditLog } from "../utils/auditLogger";
import { queueWhatsAppResearchCall } from "../services/deliveryQueue.service";
import { distributeBrokerCallUpdate } from "../services/brokerDelivery.service";
import {
  getResearchCallTemplate,
  parseResearchCallTemplateSnapshot,
} from "../services/researchCallTemplate.service";
import { createClientNotification } from "./clientNotification.controller";
import {
  recordUnderlyingStudySelections,
  validateUnderlyingStudySubmission,
} from "../services/underlyingStudyPreferences.service";
import { calculateResearchCallRiskReward } from "../services/researchCallRiskReward.service";
import { notifyAssociatedBrokersOfResearchCall } from "../services/brokerNotification.service";
import {
  audienceClientIds,
  audienceWhatsAppParticipantIds,
  parseAudienceSelection,
  resolveAudienceDisclaimer,
  resolveResearchAudience,
} from "../services/researchAudience.service";

const getClientIp = (req: any): string => {
  let ip =
    req.headers?.["x-forwarded-for"] ||
    req.socket?.remoteAddress ||
    req.ip ||
    "Unknown";

  if (Array.isArray(ip)) {
    ip = ip[0];
  }

  if (typeof ip === "string" && ip.includes(",")) {
    ip = ip.split(",")[0].trim();
  }

  if (ip === "::1") {
    ip = "127.0.0.1";
  }

  if (typeof ip === "string" && ip.startsWith("::ffff:")) {
    ip = ip.replace("::ffff:", "");
  }

  return String(ip);
};

/* =========================================================
   CREATE RESEARCH CALL  (POST /api/research/calls)
   ========================================================= */
/* =========================================================
   CREATE RESEARCH CALL (POST /api/research/calls)
   ========================================================= */
export const createResearchCall = async (
  req: AuthRequest,
  res: Response
) => {
  const files = Array.isArray(req.files)
    ? req.files
    : Object.values(req.files || {}).flat();
  if (req.file) files.push(req.file);
  let attachmentsSaved = false;
  try {
    const filePath = files[0]?.path || null;
    const attachments = files.map(file => ({
      url: `/uploads/${file.filename}`,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));

    const {
      status = "DRAFT",
      message_text,
      underlying_study_values,
      exchange_type,
      market_type,
      symbol,
      display_name,
      action,
      call_type,
      trade_type,
      expiry_date,
      lot_size: submittedLotSize,
      entry_price,
      entry_price_low,
      entry_price_upper,
      target_price,
      target_price_2,
      target_price_3,
      stop_loss,
      stop_loss_2,
      stop_loss_3,
      holding_period,
      rationale,
      underlying_study,
      is_algo,
      has_vested_interest,
      research_remarks,
    } = req.body;

    const lotSize = submittedLotSize === undefined || submittedLotSize === null || submittedLotSize === ""
      ? null
      : Number(submittedLotSize);
    if (lotSize !== null && (!Number.isSafeInteger(lotSize) || lotSize < 1)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_LOT_SIZE",
        message: "Lot Size must be a positive whole number.",
      });
    }

    const normalizedStatus =
      String(status).trim().toUpperCase();

    if (
      normalizedStatus !== "DRAFT" &&
      normalizedStatus !== "PUBLISHED"
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_RESEARCH_CALL_STATUS",
        message:
          "Status must be DRAFT or PUBLISHED.",
      });
    }

    const studyValidation = validateUnderlyingStudySubmission({
      studyText: underlying_study,
      studyValues: underlying_study_values,
      required: normalizedStatus === "PUBLISHED",
    });

    if (!studyValidation.valid) {
      return res.status(400).json({
        success: false,
        code: "INVALID_UNDERLYING_STUDY",
        message: studyValidation.message,
      });
    }

    const riskRewardRatio = calculateResearchCallRiskReward({
      action,
      entryPrice: entry_price,
      entryPriceLow: entry_price_low,
      entryPriceUpper: entry_price_upper,
      targetPrice: target_price,
      stopLoss: stop_loss,
    });

    if (normalizedStatus === "PUBLISHED" && riskRewardRatio === null) {
      return res.status(400).json({
        success: false,
        code: "INVALID_RISK_REWARD",
        message: "Entry, Target 1 and primary Stop Loss must form a valid risk/reward ratio.",
      });
    }

    const disclaimerResult = await pool.query(
      `
        SELECT
          additional_comments,
          disclaimer_updated_at
        FROM ra_details
        WHERE user_id = $1
      `,
      [req.user!.id]
    );

    const disclaimerSnapshot =
      disclaimerResult.rows[0]?.additional_comments || null;

    const disclaimerSnapshotAt =
      disclaimerResult.rows[0]?.disclaimer_updated_at || null;

    const publishedMessageText =
      normalizedStatus === "PUBLISHED"
        ? String(message_text || "").trim() || null
        : null;
    const storedMessageTemplate =
      normalizedStatus === "PUBLISHED"
        ? await getResearchCallTemplate(
            pool,
            req.user!.id,
            "NEW_CALL"
          )
        : null;
    const submittedMessageTemplate =
      normalizedStatus === "PUBLISHED"
        ? parseResearchCallTemplateSnapshot(
            req.body?.message_template_snapshot,
            "NEW_CALL"
          )
        : null;
    const messageTemplateSnapshot =
      submittedMessageTemplate ??
      storedMessageTemplate?.template ??
      null;

    const requestedAudience = parseAudienceSelection(req.body || {});
    let resolvedAudience: Awaited<ReturnType<typeof resolveResearchAudience>> = {
      mode: "ALL_CONNECTED",
      selectedGroups: [] as Array<{ id: string; name: string }>,
      recipients: [],
    };
    // Preserve a draft's selected groups so Initiate can restore the audience.
    // Resolve recipients again at publish time, when membership may have changed.
    if (normalizedStatus === "PUBLISHED" || requestedAudience.mode === "GROUPS") {
      try {
        resolvedAudience = await resolveResearchAudience({
          raUserId: req.user!.id,
          mode: requestedAudience.mode,
          groupIds: requestedAudience.groupIds,
          db: pool,
          allowEmptyRecipients: normalizedStatus === "DRAFT",
        });
      } catch (audienceError) {
        return res.status(400).json({
          success: false,
          code: "INVALID_RESEARCH_AUDIENCE",
          message: audienceError instanceof Error ? audienceError.message : "Invalid research audience.",
        });
      }
    }
    const effectiveDisclaimerSnapshot = resolveAudienceDisclaimer(
      disclaimerSnapshot,
      resolvedAudience.selectedGroups,
    );
    const effectiveDisclaimerSnapshotAt = resolvedAudience.selectedGroups.some(
      group => Boolean(group.customDisclaimer?.trim()),
    ) ? new Date() : disclaimerSnapshotAt;

      console.log("DISPLAY NAME DEBUG:", {
  value: display_name,
  length:
    typeof display_name === "string"
      ? display_name.length
      : null,
});

    const query = `
      INSERT INTO research_calls (
        ra_user_id,
        status,
        exchange_type,
        market_type,
        symbol,
        display_name,
        action,
        call_type,
        trade_type,
        expiry_date,
        entry_price,
        entry_price_low,
        entry_price_upper,
        target_price,
        target_price_2,
        target_price_3,
        stop_loss,
        stop_loss_2,
        stop_loss_3,
        holding_period,
        rationale,
        underlying_study,
        is_algo,
        has_vested_interest,
        research_remarks,
        file_url,
        disclaimer_snapshot,
        disclaimer_snapshot_at,
        published_message_text,
        message_template_version,
        message_template_snapshot,
        attachments,
        risk_reward_ratio,
        audience_mode,
        audience_groups_snapshot,
        audience_recipient_snapshot,
        lot_size
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,$17,$18,$19,
        $20,$21,$22,$23,$24,$25,$26,$27,$28,
        $29,$30,$31,$32,$33,$34,$35,$36,$37
      )
      RETURNING *;
    `;

    const values = [
      req.user!.id,
      normalizedStatus,
      exchange_type,
      market_type,
      symbol,
      display_name,
      action,
      call_type,
      trade_type,
      expiry_date || null,
      entry_price || null,
      entry_price_low || null,
      entry_price_upper || null,
      target_price || null,
      target_price_2 || null,
      target_price_3 || null,
      stop_loss || null,
      stop_loss_2 || null,
      stop_loss_3 || null,
      holding_period || null,
      rationale || null,
      studyValidation.text,
      is_algo === true || is_algo === "true",
      has_vested_interest === true ||
        has_vested_interest === "true",
      research_remarks || null,
      filePath,
      effectiveDisclaimerSnapshot,
      effectiveDisclaimerSnapshotAt,
      publishedMessageText,
      messageTemplateSnapshot?.version ??
        storedMessageTemplate?.templateVersion ??
        null,
      messageTemplateSnapshot
        ? JSON.stringify(messageTemplateSnapshot)
        : null,
      JSON.stringify(attachments),
      riskRewardRatio,
      resolvedAudience.mode,
      JSON.stringify(resolvedAudience.selectedGroups),
      JSON.stringify(resolvedAudience.recipients),
      lotSize,
    ];

const { rows } = await pool.query(query, values);
attachmentsSaved = true;
const createdCall = rows[0];
await notifyAssociatedBrokersOfResearchCall({ raUserId: req.user!.id, callId: createdCall.id, symbol: createdCall.symbol, action: createdCall.action });


try {
  await recordUnderlyingStudySelections({
    raUserId: req.user!.id,
    studyValues: studyValidation.values,
  });
} catch (preferenceError) {
  // Personalization failure must not fail call creation.
  console.error(
    "RECORD STUDY PREFERENCES ERROR:",
    preferenceError
  );
}
// Get RA name
const raResult = await pool.query(
  `
  SELECT name
  FROM users
  WHERE id = $1
  `,
  [req.user!.id]
);

const raName = raResult.rows[0]?.name || "Research Analyst";

for (const clientId of audienceClientIds(resolvedAudience.recipients)) {
  await createClientNotification({
    userId: clientId,
    type: "New Recommendation",
    title: `${createdCall.action} Recommendation`,
    message: `${raName} published a ${createdCall.action} call on ${createdCall.symbol}.`,
    referenceId: createdCall.id,
    referenceType: "research_call",
  });
}
    

    if (
      String(createdCall.status).toUpperCase() ===
      "PUBLISHED"
    ) {
      const whatsappMessage = String(
        message_text || ""
      ).trim();

      if (!whatsappMessage) {
        console.warn(
          "WHATSAPP MESSAGE NOT QUEUED: message_text is empty",
          createdCall.id
        );
      } else {
        try {
          await queueWhatsAppResearchCall({
            researchCallId: createdCall.id,
            raUserId: req.user!.id,
            eventType: "RESEARCH_CALL_PUBLISHED",
            message: whatsappMessage,
            clientUserIds: resolvedAudience.mode === "GROUPS"
              ? audienceClientIds(resolvedAudience.recipients)
              : undefined,
            participantIds: resolvedAudience.mode === "GROUPS"
              ? audienceWhatsAppParticipantIds(resolvedAudience.recipients)
              : undefined,
          });
        } catch (queueError) {
          console.error(
            "WHATSAPP QUEUE ERROR:",
            queueError
          );
        }
      }
    }

    await createAuditLog({
      adminId: req.user?.id,
      adminName: req.user?.name,
      adminRole: req.user?.role,
      action:
        createdCall.status === "DRAFT"
          ? "CALL_DRAFT_CREATED"
          : "CALL_CREATED",
      module: "RESEARCH_CALL",
      targetEntity: createdCall.symbol,
      targetType: "CALL",
      description:
        createdCall.status === "DRAFT"
          ? `Draft research call created: ${createdCall.symbol}`
          : `Research call created: ${createdCall.symbol}`,
      status: "SUCCESS",
      ipAddress: getClientIp(req),
      device: req.headers["user-agent"] as string,
      newValue: createdCall,
    });

    return res.status(201).json({
      message:
        createdCall.status === "PUBLISHED"
          ? "Research call published and WhatsApp delivery queued"
          : "Research call saved as draft",
      id: createdCall.id,
      created_at: createdCall.created_at,
      file: filePath,
      attachments,
    });
  } catch (err) {
    console.error("CREATE CALL ERROR:", err);

    return res.status(500).json({
      message: "Server error",
    });
  } finally {
    if (!attachmentsSaved) {
      await Promise.all(files.map(file => unlink(file.path).catch(error => {
        if (error.code !== "ENOENT") console.error("UPLOAD CLEANUP ERROR:", error);
      })));
    }
  }
};


/* =========================================================
   CREATE RESEARCH CALL  (POST /api/research/performance)
   ========================================================= */
/* =========================================================
   GET RESEARCH PERFORMANCE (GET /api/research/performance)
   ========================================================= */
export const getRecommendationHistory = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const offset = (page - 1) * limit;

    const search = String(req.query.search || "").trim();

    const query = `
      SELECT
        rc.id,
        rc.created_at AS date_time,
        rc.file_url,
        rc.attachments,

        COALESCE(rc.action, '-') AS action,
        COALESCE(rc.exchange_type, '-') AS exchange,
        COALESCE(rc.call_type, '-') AS type,
        COALESCE(rc.trade_type, '-') AS category,

        COALESCE(
          rc.display_name,
          rc.symbol,
          '-'
        ) AS instrument,

        COALESCE(rc.symbol, '-') AS symbol,

        rc.expiry_date AS expiry,

        COALESCE(
          rc.entry_price,
          rc.entry_price_low,
          rc.entry_price_upper
        ) AS entry,

        rc.exit_price,
        COALESCE(rc.status, '-') AS status,
        rc.version_type,

        CASE
          WHEN rc.exit_price IS NULL THEN 0

          WHEN UPPER(COALESCE(rc.action, '')) = 'BUY' THEN
            rc.exit_price -
            COALESCE(
              rc.entry_price,
              rc.entry_price_low,
              rc.entry_price_upper,
              rc.exit_price
            )

          WHEN UPPER(COALESCE(rc.action, '')) = 'SELL' THEN
            COALESCE(
              rc.entry_price,
              rc.entry_price_low,
              rc.entry_price_upper,
              rc.exit_price
            ) - rc.exit_price

          ELSE 0
        END AS profit_loss,

COALESCE(
  NULLIF(TRIM(u.name), ''),
  NULLIF(TRIM(u.username), ''),
  'Research Analyst'
) AS researcher_name

      FROM research_calls rc

      LEFT JOIN users u
        ON u.id = rc.ra_user_id

      WHERE rc.is_latest IS TRUE
        AND (
          $1 = ''
          OR COALESCE(rc.display_name, '') ILIKE $2
          OR COALESCE(rc.symbol, '') ILIKE $2
          OR COALESCE(rc.exchange_type, '') ILIKE $2
          OR COALESCE(rc.call_type, '') ILIKE $2
          OR COALESCE(rc.trade_type, '') ILIKE $2
          OR COALESCE(rc.action, '') ILIKE $2
          OR COALESCE(rc.status, '') ILIKE $2
          OR COALESCE(u.name, '') ILIKE $2
        )

      ORDER BY rc.created_at DESC

      LIMIT $3
      OFFSET $4
    `;

    const { rows } = await pool.query(query, [
      search,
      `%${search}%`,
      limit,
      offset,
    ]);

    return res.status(200).json(rows);

  } catch (err) {
    console.error(
      "RECOMMENDATION HISTORY API ERROR:",
      err
    );

    return res.status(500).json({
      success: false,
      message: "Unable to fetch recommendation history",
    });
  }
};

/* =========================================================
   GET MY CALLS  (GET /api/research/calls/my)
   ========================================================= */
/* =========================================================
   GET MY RESEARCH CALLS (GET /api/research/calls/my)
   ========================================================= */
export const getResearchCalls = async (req: AuthRequest, res: Response) => {
    console.log("Logged in user:", req.user);

    try {
        if (!req.user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        const query = `
  SELECT *
  FROM research_calls
  WHERE ra_user_id = $1
  AND is_latest = true
  ORDER BY created_at DESC
`;

        const { rows } = await pool.query(query, [req.user.id]);

        const formatted = rows.map((row) => ({
    id: row.id,
    status: row.status,
    created_at: row.created_at,

    is_latest: row.is_latest,
    version_type: row.version_type,
    parent_call_id: row.parent_call_id,
    file_url: row.file_url,
    attachments: row.attachments,

    exchange: row.exchange_type,
    instrument: row.market_type,

    symbol: row.symbol,
    name: row.display_name,
    lotSize: row.lot_size,
    
    action: row.action,
    call_type: row.call_type,
    trade_type: row.trade_type,

    expiry_date: row.expiry_date,

    entry: {
        low: row.entry_price_low,
        ideal: row.entry_price,
        high: row.entry_price_upper,
    },

    targets: [
        row.target_price,
        row.target_price_2,
        row.target_price_3,
    ].filter(Boolean),

    stop_losses: [
        row.stop_loss,
        row.stop_loss_2,
        row.stop_loss_3,
    ].filter(Boolean),

    holding_period: row.holding_period,
    rationale: row.rationale,
    underlying_study: row.underlying_study,

    flags: {
        algo: row.is_algo,
        vested_interest: row.has_vested_interest,
    },

    remarks: row.research_remarks,
    audience_mode: row.audience_mode,
    audience_groups_snapshot: row.audience_groups_snapshot,
}));

        return res.json(formatted);
    } catch (err) {
        console.error("GET MY CALLS ERROR:", err);
        return res.status(500).json({ message: "Server Error" });
    }
};

/* =========================================================
   GET PUBLISHED CALLS (GET /api/research/calls/published)
   ========================================================= */
/* =========================================================
   GET PUBLISHED RESEARCH CALLS (GET /api/research/calls/published)
   ========================================================= */
export const getPublishedCalls = async (_req: AuthRequest, res: Response) => {
    try {
        const query = `
      SELECT
        id,
        status,
        created_at,

        exchange_type,
        market_type,

        symbol,
        display_name,

        action,
        call_type,
        trade_type,

        entry_price_low,
        entry_price,
        entry_price_upper,

        target_price,
        target_price_2,
        target_price_3,

        stop_loss,
        stop_loss_2,
        stop_loss_3,

        holding_period,
        rationale,
        underlying_study,

        is_algo,
        has_vested_interest,
        research_remarks
      FROM research_calls
      ORDER BY created_at DESC;
    `;

        const { rows } = await pool.query(query);

        const response = rows.map((row) => ({
            id: row.id,
            status: row.status,
            created_at: row.created_at,

            exchange: row.exchange_type,
            instrument: row.market_type,

            symbol: row.symbol,
            name: row.display_name,

            action: row.action,
            call_type: row.call_type,
            trade_type: row.trade_type,

            entry: {
                low: row.entry_price_low,
                ideal: row.entry_price,
                high: row.entry_price_upper
            },

            targets: [
                row.target_price,
                row.target_price_2,
                row.target_price_3
            ].filter(Boolean),

            stop_losses: [
                row.stop_loss,
                row.stop_loss_2,
                row.stop_loss_3
            ].filter(Boolean),

            holding_period: row.holding_period,
            rationale: row.rationale,
            underlying_study: row.underlying_study,

            flags: {
                algo: row.is_algo,
                vested_interest: row.has_vested_interest
            },

            remarks: row.research_remarks
        }));

        return res.json(response);
    } catch (err) {
        console.error("GET PUBLISHED CALLS ERROR:", err);
        return res.status(500).json({ message: "Server error" });
    }
};

/* =========================================================
   CREATE ERRATA (POST /api/research/calls/errata)
   ========================================================= */

export const createErrata = async (
  req: AuthRequest,
  res: Response
) => {
  const files = Array.isArray(req.files)
    ? req.files
    : Object.values(req.files || {}).flat();
  if (req.file) files.push(req.file);
  let attachmentsSaved = false;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const {
  call_id,
  updates: submittedUpdates,
  message_text,
  errata_reason,
  underlying_study_values: submittedUnderlyingStudyValues,
} = req.body;

let updates = submittedUpdates;
let underlying_study_values = submittedUnderlyingStudyValues;
try {
  if (typeof updates === "string") updates = JSON.parse(updates);
  if (typeof underlying_study_values === "string") {
    underlying_study_values = JSON.parse(underlying_study_values);
  }
} catch {
  await client.query("ROLLBACK");
  return res.status(400).json({ message: "Errata details are invalid." });
}



    const userId = req.user?.id;

    if (!userId) {
  await client.query("ROLLBACK");

  return res.status(401).json({
    message: "Unauthorized",
  });
}


if (
  !errata_reason ||
  typeof errata_reason !== "string" ||
  !errata_reason.trim()
) {
  await client.query("ROLLBACK");

  return res.status(400).json({
    message: "Errata reason is required",
  });
}

if (!call_id) {
  await client.query("ROLLBACK");

  return res.status(400).json({
    message: "Call ID is required",
  });
}

if (
  !updates ||
  typeof updates !== "object" ||
  Array.isArray(updates)
) {
  await client.query("ROLLBACK");

  return res.status(400).json({
    message: "Errata updates are required",
  });
}

const studyValidation = validateUnderlyingStudySubmission({
  studyText: updates.underlying_study,
  studyValues: underlying_study_values,
  required: false,
});

if (!studyValidation.valid) {
  await client.query("ROLLBACK");
  return res.status(400).json({
    success: false,
    code: "INVALID_UNDERLYING_STUDY",
    message: studyValidation.message,
  });
}

    // =========================================================
    // 1️⃣ GET EXISTING CALL
    // =========================================================
const callResult = await client.query(
  `
  SELECT *
  FROM research_calls
  WHERE id = $1
    AND ra_user_id = $2
    AND is_latest = true
  FOR UPDATE
  `,
  [call_id, userId]
);

  if ((callResult.rowCount ?? 0) === 0) {
  await client.query("ROLLBACK");

  return res.status(404).json({
    message:
      "Latest research call not found or this call has already been replaced",
  });
}

    const existingCall = callResult.rows[0];
const nextLotSize = updates.lot_size === undefined
  ? existingCall.lot_size ?? null
  : updates.lot_size === null || updates.lot_size === ""
    ? null
    : Number(updates.lot_size);
if (nextLotSize !== null && (!Number.isSafeInteger(nextLotSize) || nextLotSize < 1)) {
  await client.query("ROLLBACK");
  return res.status(400).json({ message: "Lot Size must be a positive whole number." });
}
    const newAttachments = files.map(file => ({
      url: `/uploads/${file.filename}`,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));
    // The previous version keeps its own files in call history. An Errata
    // version only owns files uploaded with that correction, so no channel
    // re-sends an earlier attachment as though it were new.
    const attachments = newAttachments;

    // =========================================================
    // 2️⃣ VALIDATE STATUS
    // =========================================================
if (existingCall.status === "CLOSED") {
  await client.query("ROLLBACK");

  return res.status(400).json({
    message: "Cannot create Errata for a closed call",
  });
}

if (existingCall.status !== "PUBLISHED") {
  await client.query("ROLLBACK");

  return res.status(400).json({
    message: "Only published calls can have an Errata",
  });
}

let errataAudience: Awaited<ReturnType<typeof resolveResearchAudience>> = {
  mode: existingCall.audience_mode === "GROUPS" ? "GROUPS" as const : "ALL_CONNECTED" as const,
  selectedGroups: Array.isArray(existingCall.audience_groups_snapshot)
    ? existingCall.audience_groups_snapshot
    : [],
  recipients: Array.isArray(existingCall.audience_recipient_snapshot)
    ? existingCall.audience_recipient_snapshot
    : [],
};

if (req.body?.audience_mode !== undefined) {
  const requestedAudience = parseAudienceSelection(req.body || {});
  try {
    errataAudience = await resolveResearchAudience({
      raUserId: userId,
      mode: requestedAudience.mode,
      groupIds: requestedAudience.groupIds,
      db: client,
    });
  } catch (audienceError) {
    await client.query("ROLLBACK");
    return res.status(400).json({
      success: false,
      code: "INVALID_RESEARCH_AUDIENCE",
      message: audienceError instanceof Error ? audienceError.message : "Invalid Errata audience.",
    });
  }
}
const errataDisclaimerSnapshot = resolveAudienceDisclaimer(
  existingCall.disclaimer_snapshot,
  errataAudience.selectedGroups,
);
const errataDisclaimerSnapshotAt = errataAudience.selectedGroups.some(
  group => Boolean(group.customDisclaimer?.trim()),
) ? new Date() : existingCall.disclaimer_snapshot_at;

    // =========================================================
    // 3️⃣ DETERMINE ROOT CALL
    // =========================================================
    const rootId = existingCall.parent_call_id
      ? existingCall.parent_call_id
      : existingCall.id;

    // =========================================================
    // 4️⃣ MARK OLD VERSIONS AS NOT LATEST
    // =========================================================
await client.query(
  `
  UPDATE research_calls
  SET is_latest = false
  WHERE (id = $1 OR parent_call_id = $1)
    AND is_latest = true
  `,
  [rootId]
);
const versionResult = await client.query(
  `
  SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
  FROM research_calls
  WHERE id = $1
     OR parent_call_id = $1
  `,
  [rootId]
);

const nextVersionNumber = Number(
  versionResult.rows[0].next_version
);
const publishedErrataMessage =
  String(message_text || "").trim() || null;
const storedErrataTemplate =
  await getResearchCallTemplate(
    client,
    userId,
    "ERRATA"
  );
const submittedErrataTemplate =
  parseResearchCallTemplateSnapshot(
    req.body?.message_template_snapshot,
    "ERRATA"
  );
const errataTemplateSnapshot =
  submittedErrataTemplate ??
  storedErrataTemplate?.template ??
  null;
const nextAction = updates.action ?? existingCall.action;
const nextEntryPrice = updates.entry_price ?? existingCall.entry_price;
const nextEntryPriceLow = updates.entry_price_low ?? existingCall.entry_price_low;
const nextEntryPriceUpper = updates.entry_price_upper ?? existingCall.entry_price_upper;
const nextTargetPrice = updates.target_price ?? existingCall.target_price;
const nextStopLoss = updates.stop_loss ?? existingCall.stop_loss;
const riskRewardRatio = calculateResearchCallRiskReward({
  action: nextAction,
  entryPrice: nextEntryPrice,
  entryPriceLow: nextEntryPriceLow,
  entryPriceUpper: nextEntryPriceUpper,
  targetPrice: nextTargetPrice,
  stopLoss: nextStopLoss,
});

const hasRiskRewardUpdate = [
  updates.action,
  updates.entry_price,
  updates.entry_price_low,
  updates.entry_price_upper,
  updates.target_price,
  updates.stop_loss,
].some(value => value !== undefined && value !== null && value !== "");

if (riskRewardRatio === null && hasRiskRewardUpdate) {
  await client.query("ROLLBACK");
  return res.status(400).json({
    success: false,
    code: "INVALID_RISK_REWARD",
    message: "Corrected Entry, Target 1 and primary Stop Loss must form a valid risk/reward ratio.",
  });
}
    // =========================================================
    // 5️⃣ CREATE NEW ERRATA VERSION
    // =========================================================
const insertResult = await client.query(
  `
  INSERT INTO research_calls (
    ra_user_id,
    status,
    version_type,
    version_number,

    exchange_type,
    market_type,

    symbol,
    display_name,

    action,
    call_type,
    trade_type,

    expiry_date,

    entry_price,
    entry_price_low,
    entry_price_upper,

    target_price,
    target_price_2,
    target_price_3,

    stop_loss,
    stop_loss_2,
    stop_loss_3,

    holding_period,

    rationale,
    underlying_study,

    is_algo,
    has_vested_interest,

    research_remarks,
    errata_reason,

    file_url,
    disclaimer_snapshot,
    disclaimer_snapshot_at,

    published_message_text,
    message_template_version,
    message_template_snapshot,

    parent_call_id,
    is_latest,
    attachments,
    risk_reward_ratio,
    audience_mode,
    audience_groups_snapshot,
    audience_recipient_snapshot,
    lot_size
  )
  VALUES (
    $1,
    $2,
    $3,
    $4,

    $5,
    $6,

    $7,
    $8,

    $9,
    $10,
    $11,

    $12,

    $13,
    $14,
    $15,

    $16,
    $17,
    $18,

    $19,
    $20,
    $21,

    $22,

    $23,
    $24,

    $25,
    $26,

    $27,
    $28,

    $29,
    $30,
    $31,

    $32,
    $33,
    $34,

    $35,
    $36,
    $37,
    $38,
    $39,
    $40,
    $41,
    $42
  )
  RETURNING *
  `,
  [
    userId,
    "PUBLISHED",
    "ERRATA",
    nextVersionNumber,

    existingCall.exchange_type,
    existingCall.market_type,

    existingCall.symbol,
    existingCall.display_name,

    nextAction,
    updates.call_type ?? existingCall.call_type,
    updates.trade_type ?? existingCall.trade_type,

    updates.expiry_date ?? existingCall.expiry_date,

    nextEntryPrice,
    nextEntryPriceLow,
    nextEntryPriceUpper,

    nextTargetPrice,
    updates.target_price_2 ?? existingCall.target_price_2,
    updates.target_price_3 ?? existingCall.target_price_3,

    nextStopLoss,
    updates.stop_loss_2 ?? existingCall.stop_loss_2,
    updates.stop_loss_3 ?? existingCall.stop_loss_3,

    updates.holding_period ?? existingCall.holding_period,

    updates.rationale ?? existingCall.rationale,
    studyValidation.text ?? existingCall.underlying_study,

    existingCall.is_algo,
    existingCall.has_vested_interest,

    updates.research_remarks ??
      existingCall.research_remarks,

    errata_reason.trim(),

    files[0]?.path ?? null,
    errataDisclaimerSnapshot,
    errataDisclaimerSnapshotAt,

    publishedErrataMessage,
    errataTemplateSnapshot?.version ??
      storedErrataTemplate?.templateVersion ??
      null,
    errataTemplateSnapshot
      ? JSON.stringify(errataTemplateSnapshot)
      : null,

    rootId,
    true,
    JSON.stringify(attachments),
    riskRewardRatio,
    errataAudience.mode,
    JSON.stringify(errataAudience.selectedGroups),
    JSON.stringify(errataAudience.recipients),
    nextLotSize,
  ]
);

const errataCall = insertResult.rows[0];
const whatsappMessage = publishedErrataMessage || "";

if (whatsappMessage) {
  await queueWhatsAppResearchCall({
    researchCallId: errataCall.id,
    originalCallId: rootId,
    raUserId: req.user!.id,
    eventType: "RESEARCH_CALL_ERRATA",
    message: whatsappMessage,
    client,
    clientUserIds: errataAudience.mode === "GROUPS"
      ? audienceClientIds(errataAudience.recipients)
      : undefined,
    participantIds: errataAudience.mode === "GROUPS"
      ? audienceWhatsAppParticipantIds(errataAudience.recipients)
      : undefined,
  });
  await distributeBrokerCallUpdate({
    researchCallId: errataCall.id,
    rootCallId: rootId,
    eventType: "RESEARCH_CALL_ERRATA",
    message: whatsappMessage,
    client,
  });
} else {
  console.warn(
    "ERRATA WHATSAPP NOT QUEUED: message_text is empty",
    errataCall.id
  );
}

  await client.query("COMMIT");
  attachmentsSaved = true;

  try {
  await recordUnderlyingStudySelections({
    raUserId: userId,
    studyValues: studyValidation.values,
  });
} catch (preferenceError) {
  console.error(
    "RECORD ERRATA STUDY PREFERENCES ERROR:",
    preferenceError
  );
}

try {
  await createAuditLog({
    adminId: req.user?.id,
    adminName: req.user?.name,
    adminRole: req.user?.role,
    action: "ERRATA_CREATED",
    module: "RESEARCH_CALL",
    targetEntity: errataCall.symbol,
    targetType: "CALL",
    description: `Errata created for research call: ${errataCall.symbol}`,
    status: "SUCCESS",
    ipAddress: getClientIp(req),
    device: req.headers["user-agent"] as string,
    oldValue: existingCall,
    newValue: errataCall,
  });
} catch (auditError) {
  console.error("ERRATA AUDIT LOG ERROR:", auditError);
}

return res.status(201).json({
  message: "Errata created successfully",
  data: errataCall,
});

  }  catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch (rollbackError) {
    console.error("ERRATA ROLLBACK ERROR:", rollbackError);
  }

  console.error("ERRATA ERROR:", error);

  return res.status(500).json({
    message: "Internal server error",
  });
} finally {
    client.release();
    if (!attachmentsSaved) {
      await Promise.all(files.map(file => unlink(file.path).catch(error => {
        if (error.code !== "ENOENT") console.error("ERRATA UPLOAD CLEANUP ERROR:", error);
      })));
    }
  }
};


/* =========================================================
      GET CALL VERSION HISTORY
   GET /api/research/calls/:callId/versions
   ========================================================= */


export const getCallVersionHistory = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const { callId } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const selectedResult = await pool.query(
      `
      SELECT
        id,
        parent_call_id
      FROM research_calls
      WHERE id = $1
        AND ra_user_id = $2
      `,
      [callId, userId]
    );

    if ((selectedResult.rowCount ?? 0) === 0) {
      return res.status(404).json({
        success: false,
        message: "Research call not found",
      });
    }

    const selectedCall = selectedResult.rows[0];

    const rootId =
      selectedCall.parent_call_id ?? selectedCall.id;

  const historyResult = await pool.query(
  `
  SELECT
    id,
    parent_call_id,
    version_type,
    is_latest,
    status,
    created_at,

    symbol,
    display_name,
    action,
    call_type,
    trade_type,

    entry_price,
    entry_price_low,
    entry_price_upper,

    target_price,
    target_price_2,
    target_price_3,

    stop_loss,
    stop_loss_2,
    stop_loss_3,

    risk_reward_ratio,

    holding_period,
    rationale,
    underlying_study,
    research_remarks,
    errata_reason,

    file_url,
    attachments,
    disclaimer_snapshot,
    disclaimer_snapshot_at,
    published_message_text,
    message_template_version,
    message_template_snapshot
  FROM research_calls
  WHERE ra_user_id = $2
    AND (
      id = $1
      OR parent_call_id = $1
    )
  ORDER BY created_at DESC, id DESC
  `,
  [rootId, userId]
);

    const versions = historyResult.rows.map(
      (row, index, rows) => ({
        ...row,
        version_number: rows.length - index,
      })
    );

    return res.status(200).json({
      success: true,
      root_call_id: rootId,
      versions,
    });
  } catch (error) {
    console.error(
      "GET CALL VERSION HISTORY ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load version history",
    });
  }
};
/* =========================================================
   publish Draft (POST /api/research/calls/:id/publish)
   ========================================================= */


/* =========================================================
   PUBLISH DRAFT RESEARCH CALL (PATCH /api/research/calls/:id/publish)
   ========================================================= */
export const publishDraftCall = async (
  req: AuthRequest,
  res: Response
) => {
  const files = Array.isArray(req.files)
    ? req.files
    : Object.values(req.files || {}).flat();
  if (req.file) files.push(req.file);
  try {
    const { id } = req.params;
    const raUserId = req.user?.id;

    const messageText = String(
      req.body?.message_text || ""
    ).trim();

    if (!raUserId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!messageText) {
      return res.status(400).json({
        success: false,
        message: "Message text is required",
      });
    }

    const userResult = await pool.query(
      `
      SELECT telegram_session
      FROM users
      WHERE id = $1
      `,
      [raUserId]
    );

    const telegramSession =
      userResult.rows[0]?.telegram_session;

    if (
      !telegramSession ||
      telegramSession === "null" ||
      telegramSession.trim() === ""
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Telegram is not connected. Please connect Telegram first.",
      });
    }

    const requestedAudience = parseAudienceSelection(req.body || {});
    let resolvedAudience: Awaited<ReturnType<typeof resolveResearchAudience>>;
    try {
      resolvedAudience = await resolveResearchAudience({
        raUserId,
        mode: requestedAudience.mode,
        groupIds: requestedAudience.groupIds,
        db: pool,
      });
    } catch (audienceError) {
      return res.status(400).json({
        success: false,
        code: "INVALID_RESEARCH_AUDIENCE",
        message: audienceError instanceof Error ? audienceError.message : "Invalid research audience.",
      });
    }

    const uploadedAttachments = files.map(file => ({
      url: `/uploads/${file.filename}`,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));
    const result = await pool.query(
      `
      UPDATE research_calls
      SET
        status = 'PUBLISHED',
        published_message_text = $3,
        message_template_version = NULL,
        message_template_snapshot = NULL,
        audience_mode = $4,
        audience_groups_snapshot = $5::jsonb,
        audience_recipient_snapshot = $6::jsonb,
        disclaimer_snapshot = COALESCE($7, disclaimer_snapshot),
        disclaimer_snapshot_at = CASE WHEN $7 IS NOT NULL THEN NOW() ELSE disclaimer_snapshot_at END,
        attachments = COALESCE(attachments, '[]'::jsonb) || $8::jsonb,
        file_url = COALESCE(file_url, $9)
      WHERE id = $1
        AND status = 'DRAFT'
        AND ra_user_id = $2
        AND NULLIF(TRIM(underlying_study), '') IS NOT NULL
        AND CHAR_LENGTH(underlying_study) <= 255
      RETURNING *
      `,
      [id, raUserId, messageText, resolvedAudience.mode,
        JSON.stringify(resolvedAudience.selectedGroups), JSON.stringify(resolvedAudience.recipients),
        resolveAudienceDisclaimer(null, resolvedAudience.selectedGroups), JSON.stringify(uploadedAttachments),
        files[0]?.path || null]
    );

    if ((result.rowCount ?? 0) === 0) {
      return res.status(400).json({
        success: false,
        message: "Cannot publish this call",
      });
    }

    const publishedCall = result.rows[0];
    await notifyAssociatedBrokersOfResearchCall({ raUserId, callId: publishedCall.id, symbol: publishedCall.symbol, action: publishedCall.action });

    try {
      await queueWhatsAppResearchCall({
        researchCallId: publishedCall.id,
        raUserId,
        eventType: "RESEARCH_CALL_PUBLISHED",
        message: messageText,
        clientUserIds: resolvedAudience.mode === "GROUPS"
          ? audienceClientIds(resolvedAudience.recipients)
          : undefined,
        participantIds: resolvedAudience.mode === "GROUPS"
          ? audienceWhatsAppParticipantIds(resolvedAudience.recipients)
          : undefined,
      });

      console.log("WHATSAPP PUBLISH QUEUED:", {
        researchCallId: publishedCall.id,
        raUserId,
      });
    } catch (queueError: any) {
      console.error("WHATSAPP PUBLISH QUEUE ERROR:", {
        message: queueError?.message,
        code: queueError?.code,
        detail: queueError?.detail,
      });
    }

    await createAuditLog({
      adminId: req.user?.id,
      adminName: req.user?.name,
      adminRole: req.user?.role,
      action: "DRAFT_PUBLISHED",
      module: "RESEARCH_CALL",
      targetEntity: publishedCall.symbol,
      targetType: "CALL",
      description: `Draft research call published: ${publishedCall.symbol}`,
      status: "SUCCESS",
      ipAddress: getClientIp(req),
      device: req.headers["user-agent"] as string,
      oldValue: { status: "DRAFT" },
      newValue: publishedCall,
    });

    return res.status(200).json({
      success: true,
      message:
        "Call published and WhatsApp delivery queued",
      data: publishedCall,
    });
  } catch (err: any) {
    console.error("PUBLISH ERROR:", {
      message: err?.message,
      code: err?.code,
      detail: err?.detail,
      stack: err?.stack,
    });

    return res.status(500).json({
      success: false,
      message: err?.message || "Server error",
    });
  }
};


    // =========================================================
    // 1️⃣ change disclaimer 
    // =========================================================



/* =========================================================
   GET RESEARCH ANALYST DISCLAIMER (GET /api/registration/research/disclaimer)
   ========================================================= */
export const getRADisclaimer = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized user",
      });
    }

    const result = await pool.query(
      `
      SELECT additional_comments
      FROM ra_details
      WHERE user_id = $1
      `,
      [userId]
    );

    return res.json({
      success: true,
      disclaimer:
        result.rows[0]?.additional_comments || "",
    });
  } catch (error) {
    console.error("GET DISCLAIMER ERROR:", error);

    return res.status(500).json({
      message: "Server error",
    });
  }
};

/* =========================================================
   UPDATE RESEARCH ANALYST DISCLAIMER (PUT /api/registration/research/disclaimer)
   ========================================================= */
export const updateRADisclaimer = async (
  req: AuthRequest,
  res: Response
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userId = req.user?.id;
    const { disclaimer } = req.body;

    if (!userId) {
      await client.query("ROLLBACK");
      return res.status(401).json({
        message: "Unauthorized user",
      });
    }

    if (!disclaimer || !disclaimer.trim()) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Disclaimer is required",
      });
    }

    const oldResult = await client.query(
      `
      SELECT additional_comments, disclaimer_updated_at
      FROM ra_details
      WHERE user_id = $1
      `,
      [userId]
    );

    const oldDisclaimer = oldResult.rows[0]?.additional_comments || "";

    const versionResult = await client.query(
      `
      SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
      FROM disclaimer_history
      WHERE ra_user_id = $1
      `,
      [userId]
    );

    const nextVersion = Number(versionResult.rows[0].next_version);

    await client.query(
      `
      INSERT INTO disclaimer_history (
        ra_user_id,
        disclaimer_text,
        version_number
      )
      VALUES ($1, $2, $3)
      `,
      [userId, disclaimer.trim(), nextVersion]
    );

    const result = await client.query(
      `
      UPDATE ra_details
      SET
        additional_comments = $1,
        disclaimer_updated_at = NOW()
      WHERE user_id = $2
      RETURNING additional_comments, disclaimer_updated_at
      `,
      [disclaimer.trim(), userId]
    );

    await client.query("COMMIT");

    await createAuditLog({
      adminId: req.user?.id,
      adminName: req.user?.name || "RA",
      adminRole: req.user?.role || "RESEARCH_ANALYST",
      action: "DISCLAIMER_UPDATED",
      module: "RA_PROFILE",
      targetEntity: req.user?.name || userId,
      targetType: "DISCLAIMER",
      description: `RA disclaimer updated. Version ${nextVersion} created.`,
      status: "SUCCESS",
      ipAddress: getClientIp(req),
      device: req.headers["user-agent"] as string,
      oldValue: {
        disclaimer: oldDisclaimer,
        disclaimerUpdatedAt: oldResult.rows[0]?.disclaimer_updated_at || null,
      },
      newValue: {
        disclaimer: result.rows[0]?.additional_comments,
        version: nextVersion,
        disclaimerUpdatedAt: result.rows[0]?.disclaimer_updated_at,
      },
    });

    return res.json({
      success: true,
      disclaimer: result.rows[0]?.additional_comments || "",
      disclaimerUpdatedAt: result.rows[0]?.disclaimer_updated_at || null,
      version: nextVersion,
      message: "Disclaimer updated successfully",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("UPDATE DISCLAIMER ERROR:", error);

    return res.status(500).json({
      message: "Server error",
    });
  } finally {
    client.release();
  }
};



/* =========================================================
   GET RESEARCH ANALYST MESSAGE PROFILE (GET /api/ra/message-profile)
   ========================================================= */
export const getRAMessageProfile = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const raUserId = req.user?.id;

    if (!raUserId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const result = await pool.query(
      `
      SELECT
        salutation,
        first_name,
        middle_name,
        surname,
        org_name,
        sebi_reg_no,
        mobile,
        email,
        additional_comments
      FROM ra_details
      WHERE user_id = $1
      `,
      [raUserId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "RA details not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("GET RA MESSAGE PROFILE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load RA message profile",
    });
  }
};



export const getMyRecommendationHistory = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const raUserId = req.user?.id;

    if (!raUserId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // 👇 ADD THIS HERE
    const check = await pool.query(`
      SELECT
        rc.created_at,
        rc.symbol,
        u.name
      FROM research_calls rc
      JOIN users u
        ON u.id = rc.ra_user_id
      ORDER BY rc.created_at DESC
      LIMIT 5
    `);

    console.log("CHECK QUERY:", check.rows);

    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const offset = (page - 1) * limit;
    const search = String(req.query.search || "").trim();

    const query = `
      SELECT
        rc.id,
        rc.ra_user_id,
        rc.created_at AS date_time,
        rc.file_url,
        rc.attachments,

        COALESCE(rc.action, '-') AS action,
        COALESCE(rc.exchange_type, '-') AS exchange,
        COALESCE(rc.call_type, '-') AS type,
        COALESCE(rc.trade_type, '-') AS category,

        COALESCE(
          rc.display_name,
          rc.symbol,
          '-'
        ) AS instrument,

        COALESCE(rc.symbol, '-') AS symbol,

        rc.expiry_date AS expiry,

        COALESCE(
          rc.entry_price,
          rc.entry_price_low,
          rc.entry_price_upper
        ) AS entry,

        rc.target_price,
        rc.stop_loss,
        rc.holding_period,
        rc.disclaimer_snapshot,

        rc.exit_price,
        COALESCE(rc.status, '-') AS status,
        rc.version_type,

        CASE
          WHEN rc.exit_price IS NULL THEN 0

          WHEN UPPER(COALESCE(rc.action, '')) = 'BUY' THEN
            rc.exit_price -
            COALESCE(
              rc.entry_price,
              rc.entry_price_low,
              rc.entry_price_upper,
              rc.exit_price
            )

          WHEN UPPER(COALESCE(rc.action, '')) = 'SELL' THEN
            COALESCE(
              rc.entry_price,
              rc.entry_price_low,
              rc.entry_price_upper,
              rc.exit_price
            ) - rc.exit_price

          ELSE 0
        END AS profit_loss,

       COALESCE(
  NULLIF(TRIM(u.name), ''),
  NULLIF(TRIM(u.username), ''),
  'Research Analyst'
) AS researcher_name
      FROM research_calls rc
LEFT JOIN users u
  ON u.id = rc.ra_user_id

WHERE rc.ra_user_id = $1
  AND rc.is_latest IS TRUE
  AND (
    $2 = ''
    OR COALESCE(rc.display_name, '') ILIKE $3
    OR COALESCE(rc.symbol, '') ILIKE $3
    OR COALESCE(rc.exchange_type, '') ILIKE $3
    OR COALESCE(rc.call_type, '') ILIKE $3
    OR COALESCE(rc.trade_type, '') ILIKE $3
    OR COALESCE(rc.action, '') ILIKE $3
    OR COALESCE(rc.status, '') ILIKE $3
    OR COALESCE(u.name, '') ILIKE $3
)

ORDER BY rc.created_at DESC

LIMIT $4
OFFSET $5
    `;

  console.log("raUserId:", raUserId);
console.log("search:", search);

const { rows } = await pool.query(query, [
  raUserId,
  search,
  `%${search}%`,
  limit,
  offset,
]);

console.log("Returned rows:", rows.length);

rows.forEach((r) => {
  console.log(
    r.date_time,
    r.symbol,
    r.researcher_name,
    r.status,
    r.version_type
  );
});
    return res.status(200).json(rows);
  } catch (error) {
    console.error(
      "GET MY RECOMMENDATION HISTORY ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to fetch recommendation history",
    });
  }
};

export const getInstruments = async (req: AuthRequest, res: Response) => {
  const exchange = String(req.query.exchange || "").toUpperCase();
  const search = String(req.query.search || "").trim();

  if (exchange !== "NSE" && exchange !== "BSE") {
    return res.status(400).json({
      success: false,
      message: "exchange must be NSE or BSE",
    });
  }

  if (search.length < 2 || search.length > 100) {
    return res.status(400).json({
      success: false,
      message: "search must contain between 2 and 100 characters",
    });
  }

  try {
    const data = await searchInstruments(exchange, search);
    return res.json({ success: true, data });
  } catch (error: any) {
    console.error("Instrument search failed:", error?.message || error);
    return res.status(502).json({
      success: false,
      message: "Instrument provider is temporarily unavailable",
    });
  }
};

export const getContractLotSize = async (req: AuthRequest, res: Response) => {
  const exchange = String(req.query.exchange || "").toUpperCase();
  const symbol = String(req.query.symbol || "").trim();
  const name = String(req.query.name || "").trim();
  const expiry = String(req.query.expiry || "").slice(0, 10);
  const callType = String(req.query.callType || "").toUpperCase();
  const contractType = callType === "CASH" ? "CASH" : callType === "FUTURES" ? "FUTURES"
    : callType === "OPTION CALL" ? "CE" : callType === "OPTION PUT" ? "PE" : null;
  if ((exchange !== "NSE" && exchange !== "BSE") || !contractType ||
      (!/^[A-Za-z0-9&._-]{1,50}$/.test(symbol) && (name.length < 2 || name.length > 100)) ||
      (contractType !== "CASH" && !/^\d{4}-\d{2}-\d{2}$/.test(expiry))) {
    return res.status(400).json({ success: false, message: "Select an exchange, listed symbol, contract type and expiry." });
  }
  try {
    let resolvedSymbol = symbol;
    if (!resolvedSymbol) {
      const normalizeName = (value: string) => value.trim().toUpperCase().replace(/\s+(LIMITED|LTD\.?)$/, "");
      const matches = (await searchInstruments(exchange, name))
        .filter(instrument => normalizeName(instrument.name) === normalizeName(name));
      if (matches.length === 1) resolvedSymbol = matches[0].symbol;
    }
    const lotSize = resolvedSymbol
      ? await findContractLotSize(exchange, resolvedSymbol, expiry, contractType)
      : null;
    return res.json({ success: true, lotSize });
  } catch (error) {
    console.error("Contract lot size lookup failed:", error);
    return res.status(502).json({ success: false, message: "Contract lot size is temporarily unavailable." });
  }
};

export const getContractExpiries = async (req: AuthRequest, res: Response) => {
  const exchange = String(req.query.exchange || "").toUpperCase();
  const symbol = String(req.query.symbol || "").trim();
  const callType = String(req.query.callType || "").toUpperCase();
  const contractType = callType === "FUTURES" ? "FUTURES"
    : callType === "OPTION CALL" ? "CE" : callType === "OPTION PUT" ? "PE" : null;
  if ((exchange !== "NSE" && exchange !== "BSE") || !contractType ||
      !/^[A-Za-z0-9&._-]{1,50}$/.test(symbol)) {
    return res.status(400).json({ success: false, message: "Select a listed symbol and contract type." });
  }
  try {
    const expiries = await findContractExpiries(exchange, symbol, contractType);
    return res.json({ success: true, expiries });
  } catch (error) {
    console.error("Contract expiry lookup failed:", error);
    return res.status(502).json({ success: false, message: "Contract expiries are temporarily unavailable." });
  }
};

export const getAllResearchAnalysts = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { rows } = await pool.query(`
      SELECT
        id,
        name,
        username,
        email
      FROM users
      WHERE role = 'RESEARCH_ANALYST'
        AND status = 'active'
      ORDER BY name ASC
    `);

    return res.status(200).json(rows);
  } catch (err) {
    console.error("GET ALL RESEARCH ANALYSTS ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch Research Analysts",
    });
  }
};

export const getAdminCallsLog = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    // ADMIN-only access
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!["ADMIN", "SUPERADMIN"].includes(String(req.user.role).toUpperCase())) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin only.",
      });
    }

    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );
    const offset = (page - 1) * limit;

    const search = String(req.query.search || "").trim();
    const raUserId = String(req.query.raUserId || "").trim();
    const status = String(req.query.status || "").trim().toUpperCase();
    const versionType = String(req.query.versionType || "").trim().toUpperCase();
    const fromDate = String(req.query.fromDate || "").trim();
    const toDate = String(req.query.toDate || "").trim();
    const exportAll = String(req.query.export || "").toLowerCase() === "true";

    // Validate date format
    const isValidDate = (value: string) => {
      if (!value) return true;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
      }

      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    };

    if (!isValidDate(fromDate) || !isValidDate(toDate)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format. Use YYYY-MM-DD.",
      });
    }

    if (fromDate && toDate && fromDate > toDate) {
      return res.status(400).json({
        success: false,
        message: "From date cannot be later than To date.",
      });
    }

    const conditions: string[] = [];
    const values: any[] = [];

    const addCondition = (condition: string, value: any) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    if (search) {
      values.push(`%${search}%`);
      const searchParam = `$${values.length}`;

      conditions.push(`(
        COALESCE(u.name, '') ILIKE ${searchParam}
        OR COALESCE(u.username, '') ILIKE ${searchParam}
        OR COALESCE(rc.display_name, '') ILIKE ${searchParam}
        OR COALESCE(rc.symbol, '') ILIKE ${searchParam}
      )`);
    }

    if (raUserId) {
      addCondition("rc.ra_user_id = ?", raUserId);
    }

    if (status) {
      addCondition("UPPER(rc.status) = ?", status);
    }

    if (versionType) {
      addCondition(
        "UPPER(COALESCE(rc.version_type, 'ORIGINAL')) = ?",
        versionType
      );
    }

    if (fromDate) {
      addCondition("rc.created_at >= ?::date", fromDate);
    }

    if (toDate) {
      addCondition(
        "rc.created_at < (?::date + INTERVAL '1 day')",
        toDate
      );
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const baseQuery = `
      FROM research_calls rc
      LEFT JOIN users u ON u.id = rc.ra_user_id
      ${whereClause}
    `;

    const countResult = await pool.query(
      `SELECT COUNT(*) AS total ${baseQuery}`,
      values
    );

    const total = Number(countResult.rows[0]?.total || 0);

    const summaryResult = await pool.query(
      `
        SELECT
          COUNT(*) AS total_calls,
          COUNT(*) FILTER (
            WHERE UPPER(COALESCE(rc.status, '')) = 'DRAFT'
          ) AS draft_calls,
          COUNT(*) FILTER (
            WHERE UPPER(COALESCE(rc.status, '')) = 'PUBLISHED'
          ) AS published_calls,
          COUNT(*) FILTER (
            WHERE UPPER(COALESCE(rc.version_type, '')) = 'ERRATA'
          ) AS errata_calls
        ${baseQuery}
      `,
      values
    );

    const analystsResult = await pool.query(`
      SELECT
        id,
        COALESCE(
          NULLIF(TRIM(name), ''),
          NULLIF(TRIM(username), ''),
          'Research Analyst'
        ) AS name
      FROM users
      WHERE role = 'RESEARCH_ANALYST'
      ORDER BY name ASC
    `);

    const dataValues = [...values];

    let paginationClause = "";

    if (!exportAll) {
      dataValues.push(limit);
      const limitParam = `$${dataValues.length}`;

      dataValues.push(offset);
      const offsetParam = `$${dataValues.length}`;

      paginationClause = `
        LIMIT ${limitParam}
        OFFSET ${offsetParam}
      `;
    }

const callsResult = await pool.query(
  `
    SELECT
      COALESCE(
        NULLIF(TRIM(u.name), ''),
        NULLIF(TRIM(u.username), ''),
        'Research Analyst'
      ) AS ra_name,
      rc.*
    ${baseQuery}
    ORDER BY rc.created_at DESC
    ${paginationClause}
  `,
  dataValues
);

    return res.status(200).json({
      success: true,
      calls: callsResult.rows,
      total,
      page,
      limit,
      summary: {
        total_calls: Number(summaryResult.rows[0]?.total_calls || 0),
        draft_calls: Number(summaryResult.rows[0]?.draft_calls || 0),
        published_calls: Number(summaryResult.rows[0]?.published_calls || 0),
        errata_calls: Number(summaryResult.rows[0]?.errata_calls || 0),
      },
      analysts: analystsResult.rows,
    });
  } catch (error) {
    console.error("ADMIN CALLS LOG ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch research calls log.",
    });
  }
};
