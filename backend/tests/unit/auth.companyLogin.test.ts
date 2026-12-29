import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(), compare: vi.fn(), sign: vi.fn(), audit: vi.fn(),
  createSecret: vi.fn(), encrypt: vi.fn(), decrypt: vi.fn(), matchCode: vi.fn(),
}));
vi.mock("../../src/db", () => ({ pool: { query: mocks.query } }));
vi.mock("bcrypt", () => ({ default: { compare: mocks.compare } }));
vi.mock("jsonwebtoken", () => ({ default: { sign: mocks.sign } }));
vi.mock("../../src/utils/auditLogger", () => ({ createAuditLog: mocks.audit }));
vi.mock("../../src/config/mailer", () => ({ sendOtpMail: vi.fn(), sendApprovalMail: vi.fn() }));
vi.mock("../../src/services/email", () => ({ emailService: { send: vi.fn() } }));
vi.mock("../../src/services/superAdminMfa.service", () => ({
  createAuthenticatorSecret: mocks.createSecret,
  encryptAuthenticatorSecret: mocks.encrypt,
  decryptAuthenticatorSecret: mocks.decrypt,
  matchAuthenticatorCode: mocks.matchCode,
}));

import { getMe, login } from "../../src/controllers/auth.controller";

const request = (otp = "") => ({
  body: { loginId: "company-user", password: "test-password", requestedRole: "ADMIN", otp },
  headers: {}, socket: { remoteAddress: "127.0.0.1" },
}) as Request;
const response = () => {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response;
};
const account = (role: string, status = "ACTIVE") => ({
  id: "company-1", username: "company-user", password_hash: "hash", role, status,
});

describe("shared company login portal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.SUPER_ADMIN_MFA_ENABLED;
    process.env.SUPER_ADMIN_MFA_KEY = "a".repeat(64);
    mocks.compare.mockResolvedValue(true);
    mocks.sign.mockReturnValue("test-token");
    mocks.createSecret.mockReturnValue("SECRET");
    mocks.encrypt.mockReturnValue("encrypted");
    mocks.decrypt.mockReturnValue("SECRET");
    mocks.matchCode.mockReturnValue(42);
  });

  it.each(["ADMIN", "EMPLOYEE"])("logs in an active %s account", async (role) => {
    mocks.query.mockResolvedValueOnce({ rows: [account(role)] });
    const res = response();
    await login(request(), res);
    expect(mocks.sign).toHaveBeenCalledWith(
      expect.objectContaining({ role, purpose: "session" }), process.env.JWT_SECRET, { expiresIn: "8h" },
    );
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, role, token: "test-token" }));
  });

  it("requires authenticator enrollment before issuing a Super Admin session", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [account("SUPERADMIN")] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ secret_ciphertext: "encrypted", enabled_at: null }] });
    const res = response();
    await login(request(), res);
    expect(mocks.sign).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: "mfa-setup" }), process.env.JWT_SECRET, { expiresIn: "10m" },
    );
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ mfaSetupRequired: true }));
  });

  it("allows password-only Super Admin sessions when MFA is explicitly disabled", async () => {
    process.env.SUPER_ADMIN_MFA_ENABLED = "false";
    mocks.query.mockResolvedValueOnce({ rows: [account("SUPERADMIN")] });
    const res = response();
    try {
      await login(request(), res);
      expect(mocks.sign).toHaveBeenCalledWith(
        expect.objectContaining({ role: "SUPERADMIN", purpose: "session", mfaVerified: false }),
        process.env.JWT_SECRET, { expiresIn: "8h" },
      );
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: "test-token" }));
      expect(mocks.createSecret).not.toHaveBeenCalled();
    } finally {
      delete process.env.SUPER_ADMIN_MFA_ENABLED;
    }
  });

  it("verifies an authenticator code before issuing a Super Admin session", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [account("SUPERADMIN")] })
      .mockResolvedValueOnce({ rows: [{ secret_ciphertext: "encrypted", enabled_at: new Date(), last_counter: 41 }] })
      .mockResolvedValueOnce({ rows: [{ company_user_id: "company-1" }] });
    const res = response();
    await login(request("123456"), res);
    expect(mocks.matchCode).toHaveBeenCalledWith("SECRET", "123456");
    expect(mocks.sign).toHaveBeenCalledWith(
      expect.objectContaining({ role: "SUPERADMIN", mfaVerified: true }), process.env.JWT_SECRET, { expiresIn: "8h" },
    );
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ token: "test-token" }));
  });

  it("rejects suspended company accounts", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [account("ADMIN", "SUSPENDED")] });
    const res = response();
    await login(request(), res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(mocks.compare).not.toHaveBeenCalled();
  });

  it("rejects a bad password before MFA checks", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [account("SUPERADMIN")] });
    mocks.compare.mockResolvedValueOnce(false);
    const res = response();
    await login(request(), res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["42", "employees"],
    ["6b9165e7-455c-4123-a535-9c7a3d888c67", "company_users"],
  ])("loads employee profile %s from %s", async (id, table) => {
    mocks.query.mockResolvedValueOnce({ rows: [{ id, username: "employee", role: "EMPLOYEE" }] });
    const res = response();
    await getMe({ user: { id, role: "EMPLOYEE" } } as never, res);
    expect(mocks.query.mock.calls[0][0]).toContain(`FROM ${table}`);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ username: "employee" }));
  });
});
