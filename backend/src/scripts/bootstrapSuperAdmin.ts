import bcrypt from "bcrypt";
import { pool } from "../db";

// Run once through a private operator shell. The password arrives on stdin.
const [usernameInput, emailInput] = process.argv.slice(2);
const username = String(usernameInput || "").trim().toLowerCase();
const email = String(emailInput || "").trim().toLowerCase();
if (!/^[a-z0-9._-]{3,100}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: node dist/scripts/bootstrapSuperAdmin.js <username> <email> < password-input");
  process.exit(2);
}

const run = async () => {
  if (process.stdin.isTTY) throw new Error("Supply the password through private stdin, not a command argument.");
  let input = "";
  for await (const chunk of process.stdin) input += String(chunk);
  const password = input.replace(/[\r\n]+$/, "");
  input = "";
  if (password.length < 14 || password.length > 128 || password.toLowerCase().includes(username)) {
    throw new Error("Use a unique password of 14–128 characters that does not contain the username.");
  }
  const hash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(72418015)");
    const existing = await client.query("SELECT COUNT(*)::int AS count FROM company_users WHERE role = 'SUPERADMIN'");
    if (existing.rows[0].count > 0) throw new Error("A Super Admin already exists. No account was changed.");
    const duplicate = await client.query(
      "SELECT 1 FROM company_users WHERE LOWER(username) = $1 OR LOWER(email) = $2",
      [username, email]
    );
    if (duplicate.rows.length) throw new Error("Username or email already belongs to a company account.");
    const created = await client.query(
      "INSERT INTO company_users (username, email, password_hash, role, status) " +
      "VALUES ($1, $2, $3, 'SUPERADMIN', 'ACTIVE') RETURNING id",
      [username, email, hash]
    );
    await client.query(
      "INSERT INTO audit_logs (admin_name, admin_id, admin_role, action, module, target_entity, " +
      "target_type, description, status) VALUES ($1,$2,'SUPERADMIN','BOOTSTRAP','SUPER_ADMIN',$1," +
      "'COMPANY_USER','Initial Super Admin account created by operator','SUCCESS')",
      [username, created.rows[0].id]
    );
    await client.query("COMMIT");
    console.log("Super Admin account created. Sign in to enroll an authenticator.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

run().catch((error) => {
  console.error(error instanceof Error ? error.message : "Unable to create Super Admin");
  process.exitCode = 1;
}).finally(() => pool.end());
