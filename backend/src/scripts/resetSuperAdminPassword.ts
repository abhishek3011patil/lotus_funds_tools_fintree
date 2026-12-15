import bcrypt from "bcrypt";
import { pool } from "../db";

// Operator recovery command. Password must arrive on private stdin.
const username = String(process.argv[2] || "").trim().toLowerCase();
const run = async () => {
  if (!/^[a-z0-9._-]{3,100}$/.test(username) || process.stdin.isTTY) {
    throw new Error("Usage: node dist/scripts/resetSuperAdminPassword.js <username> < password-input");
  }
  let input = "";
  for await (const chunk of process.stdin) input += String(chunk);
  const password = input.replace(/[\r\n]+$/, "");
  input = "";
  if (password.length < 14 || password.length > 128 || password.toLowerCase().includes(username)) {
    throw new Error("Use 14–128 characters without the username.");
  }
  const hash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "UPDATE company_users SET password_hash = $1, updated_at = NOW() " +
      "WHERE LOWER(username) = $2 AND role = 'SUPERADMIN' RETURNING id",
      [hash, username]
    );
    if (result.rows.length !== 1) throw new Error("Expected exactly one Super Admin account.");
    await client.query(
      "INSERT INTO audit_logs (admin_name, admin_id, admin_role, action, module, target_entity, " +
      "target_type, description, status) VALUES ($1,$2,'SUPERADMIN','PASSWORD_RESET','AUTH',$1," +
      "'COMPANY_USER','Super Admin password reset by operator','SUCCESS')",
      [username, result.rows[0].id]
    );
    await client.query("COMMIT");
    console.log("Password updated for the Super Admin account.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
};
run().catch((error) => {
  console.error(error instanceof Error ? error.message : "Password reset failed");
  process.exitCode = 1;
}).finally(() => pool.end());
