import fs from "fs/promises";
import path from "path";
import type { PoolClient } from "pg";
import { TelegramClient } from "telegram";
import { CustomFile } from "telegram/client/uploads";
import { pool } from "../db";

export type ResearchCallMedia = {
  filePath: string;
  fileName: string;
  mimeType: string;
  size: number;
};

export type TelegramMessageSendResult = {
  messageIds: number[];
  failedAttachments: Array<{ fileName: string; reason: string }>;
};

const uploadDir = path.resolve(__dirname, "../../uploads");

const safeFileName = (value: unknown, fallback: string): string => {
  const name = path.basename(String(value || fallback).replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return name.slice(0, 200) || fallback;
};

const storedFileName = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const publicPath = /^\/uploads\/([A-Za-z0-9._-]+)$/.exec(value);
  if (publicPath) return publicPath[1];

  // Older calls stored Multer's absolute file path rather than /uploads/...
  const resolved = path.resolve(value);
  if (path.dirname(resolved) === uploadDir && /^[A-Za-z0-9._-]+$/.test(path.basename(resolved))) {
    return path.basename(resolved);
  }
  return null;
};

const historicalFileName = (value: unknown): string | null => {
  const current = storedFileName(value);
  if (current || typeof value !== "string") return current;
  // A predecessor may refer to an upload copied from an older Windows host.
  // Its basename is enough to exclude it; it is never used as a send path.
  const name = path.posix.basename(value.replace(/\\/g, "/"));
  return /^[A-Za-z0-9._-]+$/.test(name) && name !== "." && name !== ".." ? name : null;
};

export const loadResearchCallMedia = async (
  researchCallId: string,
  db: PoolClient | typeof pool = pool,
): Promise<ResearchCallMedia[]> => {
  const result = await db.query(
    `SELECT attachments, file_url, version_type, version_number, parent_call_id
     FROM research_calls WHERE id = $1`,
    [researchCallId],
  );
  if (!result.rows[0]) throw new Error(`Research call not found: ${researchCallId}`);

  const call = result.rows[0];
  const attachments = Array.isArray(call.attachments) ? call.attachments : [];
  let sources = attachments.length ? attachments : call.file_url ? [{ url: call.file_url }] : [];
  if (String(call.version_type || "").toUpperCase() === "ERRATA" && sources.length) {
    const version = Number(call.version_number);
    if (!call.parent_call_id || !Number.isSafeInteger(version) || version < 1) return [];
    const previousResult = await db.query(
      `SELECT attachments, file_url FROM research_calls
       WHERE (id = $1 OR parent_call_id = $1)
         AND id <> $2 AND COALESCE(version_number, 0) < $3
       ORDER BY COALESCE(version_number, 0) DESC, created_at DESC
       LIMIT 1`,
      [call.parent_call_id, researchCallId, version],
    );
    const previous = previousResult.rows[0];
    // Without the predecessor we cannot prove which files are new. Fail closed.
    if (!previous) return [];
    const previousFiles = new Set([
      ...(Array.isArray(previous.attachments) ? previous.attachments.map((file: { url?: unknown }) => historicalFileName(file?.url)) : []),
      historicalFileName(previous.file_url),
    ].filter(Boolean));
    sources = sources.filter((file: { url?: unknown }) => !previousFiles.has(storedFileName(file?.url)));
  }
  const media: ResearchCallMedia[] = [];
  const seen = new Set<string>();
  const realUploadDir = await fs.realpath(uploadDir);

  for (const attachment of sources) {
    const storedName = storedFileName(attachment?.url);
    if (!storedName || storedName === "." || storedName === ".." || seen.has(storedName)) continue;
    const filePath = path.join(uploadDir, storedName);
    try {
      const [realPath, stat] = await Promise.all([fs.realpath(filePath), fs.stat(filePath)]);
      if (path.dirname(realPath) !== realUploadDir || !stat.isFile()) continue;
      seen.add(storedName);
      media.push({
        filePath: realPath,
        fileName: safeFileName(attachment.name, storedName),
        mimeType: String(attachment.mimeType || "application/octet-stream"),
        size: stat.size,
      });
    } catch (error) {
      console.warn("Research call attachment is unavailable", { researchCallId, file: storedName, error });
    }
  }
  return media;
};

export const sendTelegramMessageWithMedia = async (
  client: TelegramClient,
  entity: any,
  message: string,
  media: ResearchCallMedia[],
): Promise<TelegramMessageSendResult> => {
  const sentMessage = await client.sendMessage(entity, { message });
  const messageIds = [Number(sentMessage.id)];
  const failedAttachments: Array<{ fileName: string; reason: string }> = [];
  for (const attachment of media) {
    try {
      const sentAttachment = await client.sendFile(entity, {
        file: new CustomFile(attachment.fileName, attachment.size, attachment.filePath),
        replyTo: sentMessage.id,
        forceDocument: !attachment.mimeType.startsWith("image/"),
      });
      if (sentAttachment?.id) messageIds.push(Number(sentAttachment.id));
    } catch (error) {
      failedAttachments.push({
        fileName: attachment.fileName,
        reason: error instanceof Error ? error.message : "Telegram attachment failed",
      });
    }
  }
  return { messageIds: messageIds.filter(Number.isSafeInteger), failedAttachments };
};
