import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../db";
import { authenticatorUri, decryptAuthenticatorSecret, matchAuthenticatorCode } from "../services/superAdminMfa.service";
import { createAuditLog } from "../utils/auditLogger";

const setupAccount = async (req: Request) => {
  const bearer = req.headers.authorization || "";
  if (!bearer.startsWith("Bearer ")) return null;
  const decoded = jwt.verify(bearer.slice(7), process.env.JWT_SECRET as string) as {
    id: string; role: string; purpose: string;
  };
  if (decoded.role !== "SUPERADMIN" || decoded.purpose !== "mfa-setup") return null;
  const account = await pool.query(
    "SELECT company.id, company.username, company.role, company.status, " +
    "mfa.secret_ciphertext, mfa.enabled_at FROM company_users company " +
    "JOIN company_user_mfa mfa ON mfa.company_user_id = company.id WHERE company.id = $1",
    [decoded.id]
  );
  const row = account.rows[0];
  return row && row.role === "SUPERADMIN" && String(row.status).toUpperCase() === "ACTIVE" && !row.enabled_at ? row : null;
};

export const getAuthenticatorSetup = async (req: Request, res: Response) => {
  try {
    const account = await setupAccount(req);
    if (!account) return res.status(401).json({ message: "Authenticator setup session expired. Sign in again." });
    const secret = decryptAuthenticatorSecret(account.secret_ciphertext);
    return res.json({ secret, uri: authenticatorUri(account.username, secret), username: account.username });
  } catch {
    return res.status(401).json({ message: "Authenticator setup session expired. Sign in again." });
  }
};

export const confirmAuthenticatorSetup = async (req: Request, res: Response) => {
  try {
    const account = await setupAccount(req);
    if (!account) return res.status(401).json({ message: "Authenticator setup session expired. Sign in again." });
    const counter = matchAuthenticatorCode(
      decryptAuthenticatorSecret(account.secret_ciphertext),
      String(req.body?.code || "").trim()
    );
    if (counter === null) return res.status(400).json({ message: "Enter a valid code from your authenticator app." });
    const enabled = await pool.query(
      "UPDATE company_user_mfa SET enabled_at = NOW(), last_counter = $2 " +
      "WHERE company_user_id = $1 AND enabled_at IS NULL RETURNING company_user_id",
      [account.id, counter]
    );
    if (!enabled.rows.length) return res.status(409).json({ message: "Authenticator setup has already finished." });
    await createAuditLog({
      adminId: account.id, adminName: account.username, adminRole: "SUPERADMIN",
      action: "MFA_ENABLED", module: "AUTH", targetEntity: account.username,
      targetType: "COMPANY_USER", description: "Authenticator enabled for Super Admin",
      ipAddress: req.ip, device: req.headers["user-agent"],
    });
    const token = jwt.sign(
      { id: account.id, role: "SUPERADMIN", name: account.username, purpose: "session", mfaVerified: true },
      process.env.JWT_SECRET as string,
      { expiresIn: "8h" }
    );
    return res.json({ success: true, token, role: "SUPERADMIN", username: account.username });
  } catch {
    return res.status(401).json({ message: "Authenticator setup session expired. Sign in again." });
  }
};
