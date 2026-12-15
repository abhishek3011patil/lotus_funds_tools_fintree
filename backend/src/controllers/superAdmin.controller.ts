import type { Response } from "express";
import { pool } from "../db";
import type { AuthRequest } from "../middlewares/auth.middleware";

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getCompanyAccounts = async (_req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT id, username, email, role, status, created_at AS "createdAt",
             updated_at AS "updatedAt"
      FROM company_users
      ORDER BY CASE WHEN role = 'SUPERADMIN' THEN 0 WHEN role = 'ADMIN' THEN 1 ELSE 2 END,
               created_at DESC
    `);
    return res.json({ accounts: result.rows });
  } catch (error) {
    console.error("Super Admin accounts query failed:", error);
    return res.status(500).json({ message: "Unable to load company accounts" });
  }
};

export const updateCompanyAccount = async (req: AuthRequest, res: Response) => {
  const id = String(req.params.id || "");
  const status = String(req.body?.status || "").trim().toUpperCase();
  const reason = String(req.body?.reason || "").trim();
  if (!idPattern.test(id) || !["ACTIVE", "SUSPENDED"].includes(status) || reason.length < 8 || reason.length > 500) {
    return res.status(400).json({ message: "Choose a status and provide a reason of 8 to 500 characters" });
  }
  if (id === req.user?.id) {
    return res.status(400).json({ message: "You cannot change your own access here" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const currentResult = await client.query(
      "SELECT id, username, role, status FROM company_users WHERE id = $1 FOR UPDATE",
      [id]
    );
    const current = currentResult.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Company account not found" });
    }
    // Super Admin accounts are provisioned and recovered through the operator CLI.
    if (String(current.role).toUpperCase() === "SUPERADMIN") {
      await client.query("ROLLBACK");
      return res.status(403).json({ message: "Super Admin accounts cannot be changed on this page" });
    }
    if (String(current.status).toUpperCase() === status) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Account already has that status" });
    }
    const updated = await client.query(
      `UPDATE company_users SET status = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, username, email, role, status, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [status, id]
    );
    await client.query(
      `INSERT INTO audit_logs (admin_name, admin_id, admin_role, action, module,
       target_entity, target_type, description, status, reason, ip_address, device,
       old_value, new_value)
       VALUES ($1,$2,$3,$4,'SUPER_ADMIN',$5,'COMPANY_USER',$6,'SUCCESS',$7,$8,$9,$10,$11)`,
      [req.user?.name || "Super Admin", req.user?.id, "SUPERADMIN", "ACCOUNT_STATUS_CHANGED",
       current.username, `Changed company account status to ${status}`, reason, req.ip,
       req.headers["user-agent"] || null,
       JSON.stringify({ status: current.status }), JSON.stringify({ status })]
    );
    await client.query("COMMIT");
    return res.json({ account: updated.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Super Admin account update failed:", error);
    return res.status(500).json({ message: "Unable to update company account" });
  } finally {
    client.release();
  }
};

export const getPlatformSummary = async (_req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM company_users WHERE role = 'ADMIN' AND UPPER(status) = 'ACTIVE') AS "activeAdmins",
        (SELECT COUNT(*)::int FROM company_users WHERE role = 'EMPLOYEE' AND UPPER(status) = 'ACTIVE') AS "activeEmployees",
        (SELECT COUNT(*)::int FROM support_requests WHERE status IN ('OPEN', 'IN PROGRESS')) AS "openSupportRequests",
        (SELECT COUNT(*)::int FROM broker_call_deliveries WHERE status = 'FAILED') AS "failedBrokerDeliveries",
        (SELECT COUNT(*)::int FROM payment_orders WHERE status = 'PAID') AS "paidOrders",
        (SELECT COUNT(*)::int FROM audit_logs WHERE created_at >= NOW() - INTERVAL '24 hours') AS "auditEvents24h"
    `);
    const events = await pool.query(`
      SELECT id, created_at AS "createdAt", admin_name AS "adminName", action, module,
             target_entity AS "targetEntity", status
      FROM audit_logs ORDER BY created_at DESC LIMIT 8
    `);
    return res.json({ summary: result.rows[0], recentEvents: events.rows });
  } catch (error) {
    console.error("Super Admin summary query failed:", error);
    return res.status(500).json({ message: "Unable to load platform summary" });
  }
};
