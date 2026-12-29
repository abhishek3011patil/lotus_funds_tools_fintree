
import { Request, Response } from "express";
import { pool } from "../db";
import type { AuthRequest } from "../middlewares/auth.middleware";

// --------------------------------------------------
// SHARED HELPERS
// --------------------------------------------------


const isIntegerId = (id: unknown): boolean => {
  return /^\d+$/.test(String(id));
};

const getActorDetails = async (userId: string, userRole?: string) => {
  const normalizedRole = String(userRole || "").trim().toUpperCase();

  // New employees: employees table, INTEGER ID
  if (normalizedRole === "EMPLOYEE" && isIntegerId(userId)) {
    const employeeResult = await pool.query(
      `
      SELECT id, name, username
      FROM employees
      WHERE id = $1
      `,
      [Number(userId)]
    );

    if (employeeResult.rows.length > 0) {
      const employee = employeeResult.rows[0];

      return {
        id: employee.id,
        name: employee.name || employee.username,
        role: "EMPLOYEE",
        senderType: "EMPLOYEE",
        isAdmin: false,
        employeeId: employee.id,
        companyUserId: null,
      };
    }

    return null;
  }

  // Existing Admin / Superadmin / company employee accounts
  const companyResult = await pool.query(
    `
    SELECT id, username, role
    FROM company_users
    WHERE id = $1
    `,
    [userId]
  );

  if (companyResult.rows.length > 0) {
    const companyUser = companyResult.rows[0];
    const role = String(companyUser.role).trim().toUpperCase();

    return {
      id: companyUser.id,
      name: companyUser.username,
      role,
      senderType: ["ADMIN", "SUPERADMIN"].includes(role)
        ? "ADMIN"
        : role === "EMPLOYEE"
        ? "EMPLOYEE"
        : null,
      isAdmin: ["ADMIN", "SUPERADMIN"].includes(role),
      employeeId: null,
      companyUserId: companyUser.id,
    };
  }

  // Client / RA / Broker accounts
  const result = await pool.query(
    `
    SELECT id, name, role
    FROM users
    WHERE id = $1
    `,
    [userId]
  );

  if (result.rows.length === 0) return null;

  const user = result.rows[0];
  const role = String(user.role).trim().toUpperCase();

  const roleMap: Record<string, string> = {
    RESEARCH_ANALYST: "RA",
    RA: "RA",
    BROKER: "BROKER",
    CLIENT: "CLIENT",
  };

  return {
    id: user.id,
    name: user.name,
    role,
    senderType: roleMap[role] || null,
    isAdmin: false,
    employeeId: null,
    companyUserId: null,
  };
};

const supportRequestSelect = `
  id,
  '#' || LPAD(id::text, 5, '0') AS "ticketId",
  user_type AS "userType",
  sender_name AS "senderName",
 user_id AS "userId",
employee_id AS "employeeId",
company_user_id AS "companyUserId",
  complaint,
  category,
  description,
  priority,
  status,
  assigned_to AS "assignedTo",
  due_date AS "dueDate",

  CASE
    WHEN due_date IS NULL THEN NULL
    ELSE due_date - CURRENT_DATE
  END AS "daysLeft",

  attachment_name AS "attachmentName",
  attachment_url AS "attachmentUrl",
  created_at AS "submittedAt",
  updated_at AS "updatedAt",

  -- Latest conversation message
  (
    SELECT m.message
    FROM support_request_messages m
    WHERE m.support_request_id = support_requests.id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1
  ) AS "latestMessage",

  (
    SELECT m.sender_type
    FROM support_request_messages m
    WHERE m.support_request_id = support_requests.id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1
  ) AS "latestMessageSenderType",

  (
    SELECT m.sender_name
    FROM support_request_messages m
    WHERE m.support_request_id = support_requests.id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1
  ) AS "latestMessageSenderName",

  (
    SELECT m.created_at
    FROM support_request_messages m
    WHERE m.support_request_id = support_requests.id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 1
  ) AS "latestMessageAt",

  -- Incoming replies received after the latest Admin response
  (
    SELECT COUNT(*)
    FROM support_request_messages m
    WHERE m.support_request_id = support_requests.id
     AND UPPER(m.sender_type) IN ('RA', 'CLIENT', 'BROKER', 'EMPLOYEE')
      AND m.created_at > COALESCE(
        (
          SELECT MAX(admin_msg.created_at)
          FROM support_request_messages admin_msg
          WHERE admin_msg.support_request_id = support_requests.id
            AND UPPER(admin_msg.sender_type) = 'ADMIN'
        ),
        '-infinity'::timestamp
      )
  ) AS "incomingReplyCount"
`;


// --------------------------------------------------
// GET ALL SUPPORT REQUESTS - ADMIN
// --------------------------------------------------

export const getAllSupportRequests = async (
  req: Request,
  res: Response
) => {
  try {
    const { search, status, priority, userType, assignedTo } = req.query;

    const conditions: string[] = [];
    const values: any[] = [];

    if (search) {
      values.push(`%${String(search).trim()}%`);
      conditions.push(`
        (
          sender_name ILIKE $${values.length}
          OR complaint ILIKE $${values.length}
          OR description ILIKE $${values.length}
          OR id::text ILIKE $${values.length}
          OR assigned_to ILIKE $${values.length}
        )
      `);
    }

    if (status) {
      values.push(String(status).trim().toUpperCase());
      conditions.push(`status = $${values.length}`);
    }

    if (priority) {
      values.push(String(priority).trim().toUpperCase());
      conditions.push(`priority = $${values.length}`);
    }

    if (userType) {
      values.push(String(userType).trim().toUpperCase());
      conditions.push(`user_type = $${values.length}`);
    }

    if (assignedTo) {
      values.push(String(assignedTo).trim());
      conditions.push(`assigned_to = $${values.length}`);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `
      SELECT
        ${supportRequestSelect}
      FROM support_requests
      ${whereClause}
      ORDER BY created_at DESC
      `,
      values
    );

    return res.status(200).json({
      success: true,
      message: "Support requests fetched successfully",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get support requests error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch support requests",
    });
  }
};

// --------------------------------------------------
// GET SINGLE SUPPORT REQUEST - ADMIN
// --------------------------------------------------

export const getSupportRequestById = async (
  req: Request,
  res: Response
) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request ID",
      });
    }

    const result = await pool.query(
      `
      SELECT ${supportRequestSelect}
      FROM support_requests
      WHERE id = $1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Support request not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Support request details fetched successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get support request details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch support request details",
    });
  }
};

// --------------------------------------------------
// UPDATE SUPPORT REQUEST - ADMIN
// Supports status, priority, assignment and due date
// --------------------------------------------------

export const updateSupportRequest = async (
  req: Request,
  res: Response
) => {
  try {
    const id = Number(req.params.id);
    const { status, priority, assignedTo, dueDate } = req.body;

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request ID",
      });
    }

    const validStatuses = [
      "OPEN",
      "IN PROGRESS",
      "RESOLVED",
      "CLOSED",
    ];

    const validPriorities = ["HIGH", "MEDIUM", "LOW"];

    const hasAssignedTo = Object.prototype.hasOwnProperty.call(
      req.body,
      "assignedTo"
    );

    const hasDueDate = Object.prototype.hasOwnProperty.call(
      req.body,
      "dueDate"
    );

    if (
      status === undefined &&
      priority === undefined &&
      !hasAssignedTo &&
      !hasDueDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update",
      });
    }

    const selectedStatus =
      status !== undefined
        ? String(status).trim().toUpperCase()
        : undefined;

    const selectedPriority =
      priority !== undefined
        ? String(priority).trim().toUpperCase()
        : undefined;

    if (
      selectedStatus !== undefined &&
      !validStatuses.includes(selectedStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request status",
      });
    }

    if (
      selectedPriority !== undefined &&
      !validPriorities.includes(selectedPriority)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request priority",
      });
    }

    let selectedAssignedTo: string | null | undefined;

    if (hasAssignedTo) {
      if (assignedTo === null || assignedTo === "") {
        selectedAssignedTo = null;
      } else if (
        typeof assignedTo === "string" &&
        assignedTo.trim().length > 0 &&
        assignedTo.trim().length <= 100
      ) {
        selectedAssignedTo = assignedTo.trim();
      } else {
        return res.status(400).json({
          success: false,
          message: "Invalid assigned team or employee",
        });
      }
    }

    let selectedDueDate: string | null | undefined;

    if (hasDueDate) {
      if (dueDate === null || dueDate === "") {
        selectedDueDate = null;
      } else if (
        typeof dueDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
      ) {
        const parsedDate = new Date(`${dueDate}T00:00:00.000Z`);

        if (
          Number.isNaN(parsedDate.getTime()) ||
          parsedDate.toISOString().slice(0, 10) !== dueDate
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid due date",
          });
        }

        selectedDueDate = dueDate;
      } else {
        return res.status(400).json({
          success: false,
          message: "Due date must be in YYYY-MM-DD format",
        });
      }
    }

    const fields: string[] = [];
    const values: any[] = [];

    if (selectedStatus !== undefined) {
      values.push(selectedStatus);
      fields.push(`status = $${values.length}`);
    }

    if (selectedPriority !== undefined) {
      values.push(selectedPriority);
      fields.push(`priority = $${values.length}`);
    }

    if (hasAssignedTo) {
      values.push(selectedAssignedTo);
      fields.push(`assigned_to = $${values.length}`);
    }

    if (hasDueDate) {
      values.push(selectedDueDate);
      fields.push(`due_date = $${values.length}`);
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");

    values.push(id);

    const result = await pool.query(
      `
      UPDATE support_requests
      SET ${fields.join(", ")}
      WHERE id = $${values.length}
      RETURNING
        id,
        '#' || LPAD(id::text, 5, '0') AS "ticketId",
        status,
        priority,
        assigned_to AS "assignedTo",
        due_date AS "dueDate",
        CASE
          WHEN due_date IS NULL THEN NULL
          ELSE due_date - CURRENT_DATE
        END AS "daysLeft",
        updated_at AS "updatedAt"
      `,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Support request not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Support request updated successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update support request error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update support request",
    });
  }
};

// --------------------------------------------------
// CREATE SUPPORT REQUEST - RA, BROKER, CLIENT
// --------------------------------------------------

export const createSupportRequest = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }

    const { complaint, category, description, priority } = req.body;

    if (
      typeof complaint !== "string" ||
      !complaint.trim() ||
      typeof category !== "string" ||
      !category.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Complaint, category and description are required",
      });
    }

    const selectedPriority = String(priority || "MEDIUM")
      .trim()
      .toUpperCase();

    if (!["HIGH", "MEDIUM", "LOW"].includes(selectedPriority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid priority",
      });
    }

    const role = String(req.user?.role || "").trim().toUpperCase();

    let user: any = null;
    let userType: string | null = null;
    let employeeId: number | null = null;
    let companyUserId: string | null = null;

    if (role === "EMPLOYEE" && isIntegerId(userId)) {
      // New employee account
      const employeeResult = await pool.query(
        `
        SELECT id, name, username
        FROM employees
        WHERE id = $1
        `,
        [Number(userId)]
      );

      if (employeeResult.rows.length > 0) {
        user = employeeResult.rows[0];
        userType = "EMPLOYEE";
        employeeId = user.id;
      }
    } else if (role === "EMPLOYEE") {
      // Legacy employee account stored in company_users
      const companyResult = await pool.query(
        `
        SELECT id, username AS name, role
        FROM company_users
        WHERE id = $1
          AND UPPER(role) = 'EMPLOYEE'
        `,
        [userId]
      );

      if (companyResult.rows.length > 0) {
        user = companyResult.rows[0];
        userType = "EMPLOYEE";
        companyUserId = user.id;
      }
    } else {
      // RA, Broker and Client
      const userResult = await pool.query(
        `
        SELECT id, name, role
        FROM users
        WHERE id = $1
        `,
        [userId]
      );

      if (userResult.rows.length > 0) {
        const normalUser = userResult.rows[0];
        const normalRole = String(normalUser.role)
          .trim()
          .toUpperCase();

        const roleMap: Record<string, string> = {
          RESEARCH_ANALYST: "RA",
          RA: "RA",
          BROKER: "BROKER",
          CLIENT: "CLIENT",
        };

        userType = roleMap[normalRole] || null;

        if (userType) {
          user = normalUser;
        }
      }
    }

    if (!user || !userType) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to submit support requests",
      });
    }

    const attachmentName = req.file?.originalname || null;

    const attachmentUrl = req.file
      ? `/uploads/${req.file.filename}`
      : null;

    const result = await pool.query(
      `
      INSERT INTO support_requests (
        user_id,
        employee_id,
        company_user_id,
        user_type,
        sender_name,
        complaint,
        category,
        description,
        priority,
        attachment_name,
        attachment_url
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING
        ${supportRequestSelect}
      `,
      [
        employeeId !== null || companyUserId !== null ? null : user.id,
        employeeId,
        companyUserId,
        userType,
        user.name || user.username,
        complaint.trim(),
        category.trim(),
        description.trim(),
        selectedPriority,
        attachmentName,
        attachmentUrl,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Support request submitted successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create support request error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit support request",
    });
  }
};


// --------------------------------------------------
// GET MY SUPPORT REQUESTS - RA, BROKER, CLIENT
// --------------------------------------------------
export const getMySupportRequests = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const userRole = String(req.user?.role || "").trim().toUpperCase();

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }

    let result;

    if (userRole === "EMPLOYEE" && isIntegerId(userId)) {
      // New employee: search by integer employee_id
      result = await pool.query(
        `
        SELECT
          ${supportRequestSelect},

          (
            SELECT m.message
            FROM support_request_messages m
            WHERE m.support_request_id = support_requests.id
              AND UPPER(m.sender_type) = 'ADMIN'
              AND m.created_at > COALESCE(
                support_requests.admin_reply_viewed_at,
                '-infinity'::timestamp
              )
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
          ) AS "latestAdminNote",

          (
            SELECT COUNT(*)::int
            FROM support_request_messages m
            WHERE m.support_request_id = support_requests.id
              AND UPPER(m.sender_type) = 'ADMIN'
              AND m.created_at > COALESCE(
                support_requests.admin_reply_viewed_at,
                '-infinity'::timestamp
              )
          ) AS "adminReplyCount"

        FROM support_requests
        WHERE employee_id = $1
        ORDER BY created_at DESC
        `,
        [Number(userId)]
      );
    } else {
      // Existing UUID-based users and legacy company employees.
      const ownerColumn = userRole === "EMPLOYEE" ? "company_user_id" : "user_id";
      result = await pool.query(
        `
        SELECT
          ${supportRequestSelect},

          (
            SELECT m.message
            FROM support_request_messages m
            WHERE m.support_request_id = support_requests.id
              AND UPPER(m.sender_type) = 'ADMIN'
              AND m.created_at > COALESCE(
                support_requests.admin_reply_viewed_at,
                '-infinity'::timestamp
              )
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
          ) AS "latestAdminNote",

          (
            SELECT COUNT(*)::int
            FROM support_request_messages m
            WHERE m.support_request_id = support_requests.id
              AND UPPER(m.sender_type) = 'ADMIN'
              AND m.created_at > COALESCE(
                support_requests.admin_reply_viewed_at,
                '-infinity'::timestamp
              )
          ) AS "adminReplyCount"

        FROM support_requests
        WHERE ${ownerColumn} = $1
        ORDER BY created_at DESC
        `,
        [userId]
      );
    }

    return res.status(200).json({
      success: true,
      message: "Your support requests fetched successfully",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get my support requests error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch your support requests",
    });
  }
};

// --------------------------------------------------
// GET SUPPORT REQUEST CONVERSATION
// ADMIN, RA, BROKER, CLIENT
// --------------------------------------------------
export const getSupportRequestMessages = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const userRole = String(req.user?.role || "").trim().toUpperCase();
    const id = Number(req.params.id);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request ID",
      });
    }

    const actor = await getActorDetails(userId, userRole);

    if (!actor) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!actor.senderType) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to view this conversation",
      });
    }

    const ticketResult = await pool.query(
      `
      SELECT id, user_id, employee_id, company_user_id
      FROM support_requests
      WHERE id = $1
      `,
      [id]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Support request not found",
      });
    }

    const ticket = ticketResult.rows[0];

    if (!actor.isAdmin) {
      let isOwner = false;

      if (actor.employeeId !== null) {
        isOwner =
          Number(ticket.employee_id) === Number(actor.employeeId);
      } else if (actor.companyUserId !== null) {
        isOwner = String(ticket.company_user_id) === String(actor.companyUserId);
      } else {
        isOwner =
          String(ticket.user_id) === String(userId);
      }

      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to view this conversation",
        });
      }

      // Mark Admin replies as viewed
      if (actor.employeeId !== null) {
        await pool.query(
          `
          UPDATE support_requests
          SET admin_reply_viewed_at = (
            SELECT MAX(created_at)
            FROM support_request_messages
            WHERE support_request_id = $1
              AND UPPER(sender_type) = 'ADMIN'
          )
          WHERE id = $1
            AND employee_id = $2
            AND EXISTS (
              SELECT 1
              FROM support_request_messages
              WHERE support_request_id = $1
                AND UPPER(sender_type) = 'ADMIN'
            )
          `,
          [id, actor.employeeId]
        );
      } else {
        const ownerColumn = actor.companyUserId !== null ? "company_user_id" : "user_id";
        await pool.query(
          `
          UPDATE support_requests
          SET admin_reply_viewed_at = (
            SELECT MAX(created_at)
            FROM support_request_messages
            WHERE support_request_id = $1
              AND UPPER(sender_type) = 'ADMIN'
          )
          WHERE id = $1
            AND ${ownerColumn} = $2
            AND EXISTS (
              SELECT 1
              FROM support_request_messages
              WHERE support_request_id = $1
                AND UPPER(sender_type) = 'ADMIN'
            )
          `,
          [id, userId]
        );
      }
    }

    const result = await pool.query(
      `
      SELECT
        id,
        support_request_id AS "supportRequestId",
        sender_user_id AS "senderUserId",
        sender_company_user_id AS "senderCompanyUserId",
        sender_employee_id AS "senderEmployeeId",
        sender_type AS "senderType",
        sender_name AS "senderName",
        message,
        created_at AS "createdAt"
      FROM support_request_messages
      WHERE support_request_id = $1
      ORDER BY created_at ASC, id ASC
      `,
      [id]
    );

    return res.status(200).json({
      success: true,
      message: "Support request conversation fetched successfully",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get support request messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch support request conversation",
    });
  }
};

// --------------------------------------------------
// ADD SUPPORT REQUEST REPLY
// ADMIN, RA, BROKER, CLIENT
// --------------------------------------------------
export const addSupportRequestMessage = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const userRole = String(req.user?.role || "").trim().toUpperCase();
    const id = Number(req.params.id);
    const { message } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid support request ID",
      });
    }

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 5000
    ) {
      return res.status(400).json({
        success: false,
        message: "Message is required and must not exceed 5000 characters",
      });
    }

    const actor = await getActorDetails(userId, userRole);

    if (!actor) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!actor.senderType) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to reply to support requests",
      });
    }

    const ticketResult = await pool.query(
      `
      SELECT id, user_id, employee_id, company_user_id, status
      FROM support_requests
      WHERE id = $1
      `,
      [id]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Support request not found",
      });
    }

    const ticket = ticketResult.rows[0];

    // Check ticket ownership
    if (!actor.isAdmin) {
      let isOwner = false;

      if (actor.employeeId !== null) {
        isOwner =
          Number(ticket.employee_id) === Number(actor.employeeId);
      } else if (actor.companyUserId !== null) {
        isOwner = String(ticket.company_user_id) === String(actor.companyUserId);
      } else {
        isOwner =
          String(ticket.user_id) === String(userId);
      }

      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to reply to this support request",
        });
      }
    }

    if (["RESOLVED", "CLOSED"].includes(
      String(ticket.status).trim().toUpperCase()
    )) {
      return res.status(400).json({
        success: false,
        message: "Replies are not allowed on resolved or closed tickets",
      });
    }

    let result;

    // New employee: integer ID
    if (actor.employeeId !== null) {
      result = await pool.query(
        `
        INSERT INTO support_request_messages (
          support_request_id,
          sender_user_id,
          sender_company_user_id,
          sender_employee_id,
          sender_type,
          sender_name,
          message
        )
        VALUES ($1, NULL, NULL, $2, $3, $4, $5)
        RETURNING
          id,
          support_request_id AS "supportRequestId",
          sender_user_id AS "senderUserId",
          sender_company_user_id AS "senderCompanyUserId",
          sender_employee_id AS "senderEmployeeId",
          sender_type AS "senderType",
          sender_name AS "senderName",
          message,
          created_at AS "createdAt"
        `,
        [
          id,
          actor.employeeId,
          actor.senderType,
          actor.name,
          message.trim(),
        ]
      );
    } else if (actor.companyUserId !== null) {
      // Admin / Superadmin / legacy company employee: UUID
      result = await pool.query(
        `
        INSERT INTO support_request_messages (
          support_request_id,
          sender_user_id,
          sender_company_user_id,
          sender_employee_id,
          sender_type,
          sender_name,
          message
        )
        VALUES ($1, NULL, $2, NULL, $3, $4, $5)
        RETURNING
          id,
          support_request_id AS "supportRequestId",
          sender_user_id AS "senderUserId",
          sender_company_user_id AS "senderCompanyUserId",
          sender_employee_id AS "senderEmployeeId",
          sender_type AS "senderType",
          sender_name AS "senderName",
          message,
          created_at AS "createdAt"
        `,
        [
          id,
          actor.companyUserId,
          actor.senderType,
          actor.name,
          message.trim(),
        ]
      );
    } else {
      // Client / RA / Broker: UUID
      result = await pool.query(
        `
        INSERT INTO support_request_messages (
          support_request_id,
          sender_user_id,
          sender_company_user_id,
          sender_employee_id,
          sender_type,
          sender_name,
          message
        )
        VALUES ($1, $2, NULL, NULL, $3, $4, $5)
        RETURNING
          id,
          support_request_id AS "supportRequestId",
          sender_user_id AS "senderUserId",
          sender_company_user_id AS "senderCompanyUserId",
          sender_employee_id AS "senderEmployeeId",
          sender_type AS "senderType",
          sender_name AS "senderName",
          message,
          created_at AS "createdAt"
        `,
        [
          id,
          actor.id,
          actor.senderType,
          actor.name,
          message.trim(),
        ]
      );
    }

    await pool.query(
      `
      UPDATE support_requests
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      `,
      [id]
    );

    return res.status(201).json({
      success: true,
      message: "Reply added successfully",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Add support request message error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add reply",
    });
  }
};
// --------------------------------------------------
// GET NEW SUPPORT REQUEST COUNT - ADMIN
// --------------------------------------------------

export const getNewSupportRequestCount = async (
  req: Request,
  res: Response
) => {
  try {
    const result = await pool.query(
      `
      SELECT COUNT(*)::int AS count
      FROM support_requests
      WHERE status = 'OPEN'
      `
    );

    return res.status(200).json({
      success: true,
      count: result.rows[0].count,
    });
  } catch (error) {
    console.error("Get new support request count error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch new support request count",
    });
  }
};
