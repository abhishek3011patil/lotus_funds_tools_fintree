import { describe, expect, it, vi } from "vitest";
import { requireSuperAdmin } from "../../src/middlewares/superAdmin.middleware";

const response = () => {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
};

describe("requireSuperAdmin", () => {
  it("allows the Super Admin role", () => {
    const next = vi.fn();
    requireSuperAdmin({ user: { role: "SUPERADMIN" } } as never, response() as never, next);
    expect(next).toHaveBeenCalledOnce();
  });
  it.each(["ADMIN", "EMPLOYEE", "RESEARCH_ANALYST"])("denies %s", (role) => {
    const next = vi.fn();
    const res = response();
    requireSuperAdmin({ user: { role } } as never, res as never, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
