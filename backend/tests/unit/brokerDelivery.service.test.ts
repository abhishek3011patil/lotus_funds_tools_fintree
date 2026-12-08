import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/db", () => ({
  pool: { query: vi.fn() },
}));
vi.mock("../../src/utils/telegramClientFactory", () => ({ createClient: vi.fn() }));
vi.mock("../../src/services/researchCallMedia.service", () => ({
  loadResearchCallMedia: vi.fn(),
  sendTelegramMessageWithMedia: vi.fn(),
}));

import { pool } from "../../src/db";
import { createClient } from "../../src/utils/telegramClientFactory";
import { loadResearchCallMedia, sendTelegramMessageWithMedia } from "../../src/services/researchCallMedia.service";
import { distributeBrokerCallUpdate, sendTelegramToOwnerParticipants } from "../../src/services/brokerDelivery.service";

describe("broker follow-up delivery access", () => {
  beforeEach(() => vi.resetAllMocks());

  it("excludes brokers without an active platform subscription", async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

    const result = await distributeBrokerCallUpdate({
      researchCallId: "call-2",
      rootCallId: "call-1",
      eventType: "RESEARCH_CALL_ERRATA",
      message: "Correction",
    });

    expect(result.brokers).toBe(0);
    const sql = String(vi.mocked(pool.query).mock.calls[0][0]);
    expect(sql).toContain("platform_subscription.status = 'ACTIVE'");
    expect(sql).toContain("platform_plan.audience_type = 'BROKER'");
  });

  it("sends an exit update without resending the call's attachments", async () => {
    vi.mocked(pool.query).mockImplementation(async (sql: any) => {
      if (String(sql).includes("SELECT telegram_session")) return { rows: [{ telegram_session: "session" }] } as any;
      if (String(sql).includes("FROM telegram_users")) return { rows: [{ telegram_user_id: "123", entity_type: "USER" }] } as any;
      return { rows: [] } as any;
    });
    vi.mocked(createClient).mockResolvedValue({
      getEntity: vi.fn().mockResolvedValue("recipient"),
      disconnect: vi.fn(),
    } as any);
    vi.mocked(sendTelegramMessageWithMedia).mockResolvedValue({ messageIds: [1], failedAttachments: [] });

    const result = await sendTelegramToOwnerParticipants("broker-user", "Exit update", {
      brokerId: "broker-id", researchCallId: "call-2", rootCallId: "call-1",
      eventType: "RESEARCH_CALL_EXITED",
    });

    expect(result.queued).toBe(1);
    await vi.waitFor(() => expect(sendTelegramMessageWithMedia).toHaveBeenCalled());
    expect(sendTelegramMessageWithMedia).toHaveBeenCalledWith(expect.anything(), "recipient", "Exit update", []);
    expect(loadResearchCallMedia).not.toHaveBeenCalled();
  });
});
