import type { Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../../src/db", () => ({ pool: { query: mocks.query } }));

import { createSupportRequest, getMySupportRequests } from "../../src/controllers/support.controller";

const response = () => {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response;
};
const request = (id: string) => ({
  user: { id, role: "EMPLOYEE" },
  body: { complaint: "Workspace", category: "Tools", description: "Cannot open a report" },
});

describe("employee support ownership", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([
    ["42", "employees", null, 42, null],
    ["6b9165e7-455c-4123-a535-9c7a3d888c67", "company_users", null, null, "6b9165e7-455c-4123-a535-9c7a3d888c67"],
  ])("stores ticket owner %s in the correct column", async (id, table, userId, employeeId, companyUserId) => {
    mocks.query.mockResolvedValueOnce({ rows: [{ id: table === "employees" ? Number(id) : id, name: "Employee", username: "employee" }] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] });
    const res = response();

    await createSupportRequest(request(id) as never, res);

    expect(mocks.query.mock.calls[0][0]).toContain(`FROM ${table}`);
    expect(mocks.query.mock.calls[1][0]).toContain("company_user_id");
    expect(mocks.query.mock.calls[1][1].slice(0, 3)).toEqual([userId, employeeId, companyUserId]);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it.each([
    ["42", "employee_id"],
    ["6b9165e7-455c-4123-a535-9c7a3d888c67", "company_user_id"],
  ])("lists ticket owner %s using %s", async (id, column) => {
    mocks.query.mockResolvedValueOnce({ rows: [] });
    await getMySupportRequests(request(id) as never, response());
    expect(mocks.query.mock.calls[0][0]).toContain(`WHERE ${column} = $1`);
  });
});
