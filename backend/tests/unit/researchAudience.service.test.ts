import { describe, expect, it, vi } from "vitest";
import { parseAudienceSelection, resolveResearchAudience } from "../../src/services/researchAudience.service";

const groupA = "00000000-0000-4000-8000-000000000001";
const clientA = "00000000-0000-4000-8000-000000000002";
const brokerA = "00000000-0000-4000-8000-000000000003";
const telegramA = "00000000-0000-4000-8000-000000000004";
const whatsappA = "00000000-0000-4000-8000-000000000005";

describe("research audience", () => {
  it("defaults to every connected recipient", () => {
    expect(parseAudienceSelection({})).toEqual({ mode: "ALL_CONNECTED", groupIds: [] });
  });

  it("normalizes and deduplicates selected groups", () => {
    expect(parseAudienceSelection({ audience_mode: "groups", audience_group_ids: JSON.stringify([groupA, groupA, "bad"]) }))
      .toEqual({ mode: "GROUPS", groupIds: [groupA] });
  });

  it("resolves a mixed group into immutable platform and channel recipients", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: groupA, name: "Priority" }] })
      .mockResolvedValueOnce({ rows: [{ id: clientA, name: "Client One" }] })
      .mockResolvedValueOnce({ rows: [{ id: brokerA, name: "Broker One" }] })
      .mockResolvedValueOnce({ rows: [{ id: telegramA, name: "Telegram One" }] })
      .mockResolvedValueOnce({ rows: [{ id: whatsappA, name: "WhatsApp One" }] });
    const result = await resolveResearchAudience({
      raUserId: "ra-user",
      mode: "GROUPS",
      groupIds: [groupA],
      db: { query } as never,
    });
    expect(result.selectedGroups).toEqual([{ id: groupA, name: "Priority", customDisclaimer: null }]);
    expect(result.recipients).toEqual([
      { type: "CLIENT", id: clientA, name: "Client One" },
      { type: "BROKER", id: brokerA, name: "Broker One" },
      { type: "TELEGRAM", id: telegramA, name: "Telegram One" },
      { type: "WHATSAPP", id: whatsappA, name: "WhatsApp One" },
    ]);
    const brokerSql = String(query.mock.calls[2][0]);
    expect(brokerSql).toContain("platform_subscription.status = 'ACTIVE'");
    expect(brokerSql).toContain("platform_plan.audience_type = 'BROKER'");
  });

  it("rejects missing or empty selected groups", async () => {
    await expect(resolveResearchAudience({ raUserId: "ra-user", mode: "GROUPS", groupIds: [], db: { query: vi.fn() } as never }))
      .rejects.toThrow("Select at least one audience group");
  });

  it("allows an empty owned group for a draft while publishing still requires recipients", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: groupA, name: "Future clients" }] })
      .mockResolvedValue({ rows: [] });
    const input = { raUserId: "ra-user", mode: "GROUPS" as const, groupIds: [groupA], db: { query } as never };
    await expect(resolveResearchAudience({ ...input, allowEmptyRecipients: true }))
      .resolves.toMatchObject({ selectedGroups: [{ id: groupA, name: "Future clients" }], recipients: [] });

    query.mockReset()
      .mockResolvedValueOnce({ rows: [{ id: groupA, name: "Future clients" }] })
      .mockResolvedValue({ rows: [] });
    await expect(resolveResearchAudience(input)).rejects.toThrow("no active recipients");
  });
});
