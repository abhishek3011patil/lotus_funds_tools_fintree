import type { NextFunction, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verify: vi.fn(), query: vi.fn() }));
vi.mock("jsonwebtoken", () => ({ default: { verify: mocks.verify } }));
vi.mock("../../src/db", () => ({ pool: { query: mocks.query } }));
import { authenticate, AuthRequest } from "../../src/middlewares/auth.middleware";

afterEach(() => {
  delete process.env.SUPER_ADMIN_MFA_ENABLED;
  vi.resetAllMocks();
});

describe("Super Admin session protection", () => {
  it.each([
    [undefined, "session", false, false],
    ["false", "session", false, true],
    ["false", "mfa-setup", false, false],
    ["true", "session", true, true],
  ])("checks setting %s, purpose %s and verified %s", async (setting, purpose, verified, allowed) => {
    if (setting !== undefined) process.env.SUPER_ADMIN_MFA_ENABLED = setting as string;
    mocks.verify.mockReturnValue({ id: "company-1", role: "SUPERADMIN", purpose, mfaVerified: verified });
    mocks.query.mockResolvedValue({ rows: [{ role: "SUPERADMIN", status: "ACTIVE" }] });
    const req = { headers: { authorization: "Bearer test" } } as AuthRequest;
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    const next = vi.fn();
    await authenticate(req, res as unknown as Response, next as NextFunction);
    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
    if (!allowed) expect(res.status).toHaveBeenCalledWith(401);
  });
});
