import { describe, expect, it } from "vitest";
import {
  CALL_TEMPLATE_STORAGE_KEY,
  CALL_TEMPLATE_VERSION,
  DEFAULT_RA_CANVAS,
  createDefaultCallTemplate,
  formatDefaultRaErrata,
  formatResearchCallMessage,
  normalizeLegacyErrataCanvas,
  formatSavedResearchCallMessage,
  isValidCallTemplate,
  parseStoredCallTemplate,
  reorderTemplateBlocks,
  type CallTemplate,
} from "./researchCallTemplate.utils";

const callData = {
  publishedAt: "29 July 2026, 10:30 AM",
  instrument: "Example Industries",
  symbol: "EXAMPLE",
  exchange: "NSE / STOCK",
  action: "BUY",
  callType: "Cash",
  entry: "100 - 105",
  targets: [120, null, null],
  stopLosses: [95, null, null],
  expiry: "N/A",
  timeHorizon: "Short Term",
  holdingPeriod: "2 weeks",
};

const raData = {
  fullName: "Sample Analyst",
  organizationName: "Tarkashh",
  sebiRegistrationNumber: "INH000000000",
  disclaimer: "Mandatory sample disclaimer.",
  disclaimerLink:
    "https://lotusfunds.com/disclaimer&disclosure",
};

describe("research-call template utilities", () => {
  it("creates a valid default with enabled mandatory blocks", () => {
    const template = createDefaultCallTemplate();

    expect(isValidCallTemplate(template)).toBe(true);
    expect(
      template.blocks
        .filter(
          (block) =>
            block.type === "field" && block.locked
        )
        .every((block) => block.enabled)
    ).toBe(true);
  });

  it("creates a separate valid Errata layout with locked correction fields", () => {
    const template =
      createDefaultCallTemplate("ERRATA");

    expect(
      isValidCallTemplate(template, "ERRATA")
    ).toBe(true);
    expect(
      template.blocks.some(
        (block) =>
          block.type === "field" &&
          block.fieldKey === "errataHeading" &&
          block.locked
      )
    ).toBe(true);
    expect(
      template.blocks.some(
        (block) =>
          block.type === "field" &&
          block.fieldKey === "errataReason" &&
          block.locked
      )
    ).toBe(true);
    expect(
      isValidCallTemplate(template, "NEW_CALL")
    ).toBe(false);
  });

  it("creates a broker layout with locked RA attribution and an optional disclaimer", () => {
    const template = createDefaultCallTemplate("NEW_CALL", "BROKER");

    expect(isValidCallTemplate(template, "NEW_CALL", "BROKER")).toBe(true);
    expect(template.blocks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fieldKey: "dynamicRaName", locked: true, enabled: true }),
        expect.objectContaining({ fieldKey: "brokerDisclaimer", locked: false, enabled: true }),
      ])
    );
    expect(isValidCallTemplate(template, "NEW_CALL", "RA")).toBe(false);
  });

  it("resolves the selected analyst and current broker disclaimer dynamically", () => {
    const template = createDefaultCallTemplate("NEW_CALL", "BROKER");
    const firstMessage = formatResearchCallMessage(
      template,
      callData,
      { ...raData, fullName: "Anita Sharma" },
      "NEW_CALL",
      "BROKER",
      { disclaimer: "Disclaimer for Alpha Securities." }
    );
    const secondMessage = formatResearchCallMessage(
      template,
      callData,
      { ...raData, fullName: "Rohan Mehta" },
      "NEW_CALL",
      "BROKER",
      { disclaimer: "Updated broker disclaimer." }
    );

    expect(firstMessage).toContain("Research Analyst: Anita Sharma");
    expect(firstMessage).toContain("BROKER DISCLAIMER:\n\nDisclaimer for Alpha Securities.");
    expect(secondMessage).toContain("Research Analyst: Rohan Mehta");
    expect(secondMessage).toContain("BROKER DISCLAIMER:\n\nUpdated broker disclaimer.");
  });

  it("formats Errata with its locked heading and reason", () => {
    const message = formatResearchCallMessage(
      createDefaultCallTemplate("ERRATA"),
      {
        ...callData,
        errataReason: "Corrected entry range.",
      },
      { ...raData, disclaimer: "", disclaimerLink: "" },
      "ERRATA"
    );

    expect(message).toContain("ERRATA / CORRECTION:");
    expect(message).toContain(
      "Reason for Correction: Corrected entry range."
    );
    expect(message).toContain(
      "SEBI Registration No: INH000000000"
    );
    expect(message).toContain(
      "Disclaimer: Investment/Trading in equities is subject to market risks."
    );
  });

  it("uses the full stock name in the default Errata message", () => {
    const fullName = "A Very Long Company Name Beyond The Symbol Limit";
    const message = formatDefaultRaErrata(
      { ...callData, instrument: fullName, symbol: "A Very Long Company Name Bey" },
      raData,
    );

    expect(message).toContain(fullName);
    expect(DEFAULT_RA_CANVAS.ERRATA).toContain("{{instrument}}");
  });

  it("upgrades the stock line in an older saved Errata canvas without changing other fields", () => {
    const fullName = "A Very Long Company Name Beyond The Symbol Limit";
    const saved = {
      ...createDefaultCallTemplate("ERRATA"),
      standardLayout: false,
      canvasText: DEFAULT_RA_CANVAS.ERRATA.replace("{{instrument}}", "{{symbol}}"),
    };
    const normalized = normalizeLegacyErrataCanvas(saved, "ERRATA");
    const message = formatResearchCallMessage(
      normalized,
      { ...callData, instrument: fullName, symbol: fullName.slice(0, 30), errataReason: "Corrected target" },
      raData,
      "ERRATA",
    );

    expect(message).toContain(fullName);
    expect(message).toContain("Reason for Correction: Corrected target");
    expect(normalized.canvasText).toContain("{{action}} {{instrument}} {{expiry}} {{callType}}");
    expect(saved.canvasText).toContain("{{action}} {{symbol}} {{expiry}} {{callType}}");
    expect(normalizeLegacyErrataCanvas(saved, "NEW_CALL")).toBe(saved);
  });

  it("keeps only the spacing typed in an RA canvas and resolves live values", () => {
    const template = {
      ...createDefaultCallTemplate(),
      standardLayout: false,
      canvasText: "{{exchangeType}} {{tradeType}}\nEntry: {{entry}}\nTarget: {{target1}}\nRisk: {{riskPerLot}}\n\nRA: {{raName}} ({{raFirstName}})",
    };
    expect(formatResearchCallMessage(template, { ...callData, exchangeType: "NSE", timeHorizon: "BTST", riskPerLot: 250 }, { ...raData, firstName: "Sample" })).toBe(
      "NSE BTST\nEntry: 100 - 105\nTarget: 120\nRisk: 250\n\nRA: Sample Analyst (Sample)"
    );
  });

  it("inserts the full risk and reward line with a two-decimal ratio", () => {
    const template = {
      ...createDefaultCallTemplate(),
      standardLayout: false,
      canvasText: "{{riskRewardPerLot}}",
    };
    expect(formatResearchCallMessage(template, { ...callData, riskPerLot: 57575, rewardPerLot: 157500, riskRewardRatio: 157500 / 57575 }, raData)).toBe(
      "Risk /Reward on 1 Lot: Rs.57575/Rs. 157500; 1:2.74"
    );
    expect(formatResearchCallMessage({ ...template, canvasText: "{{riskRewardRatio}}" }, { ...callData, riskPerLot: 57575, rewardPerLot: 157500 }, raData)).toBe("1:2.74");
  });

  it("reorders blocks without dropping fields", () => {
    const template = createDefaultCallTemplate();
    const first = template.blocks[0].id;
    const second = template.blocks[1].id;
    const reordered = reorderTemplateBlocks(
      template,
      first,
      second
    );

    expect(reordered.blocks[1].id).toBe(first);
    expect(reordered.blocks).toHaveLength(
      template.blocks.length
    );
  });

  it("renders normalized custom plain text", () => {
    const template: CallTemplate = {
      ...createDefaultCallTemplate(),
      standardLayout: false,
      blocks: [
        ...createDefaultCallTemplate().blocks,
        {
          id: "text:test",
          type: "text",
          text: "  Custom   plain text  ",
          enabled: true,
          locked: false,
        },
      ],
    };

    const message = formatResearchCallMessage(
      template,
      callData,
      raData
    );

    expect(message).toContain("Custom plain text");
  });

  it("rejects a disabled mandatory block", () => {
    const template = createDefaultCallTemplate();
    const corrupted = {
      ...template,
      blocks: template.blocks.map((block) =>
        block.type === "field" &&
        block.fieldKey === "entry"
          ? { ...block, enabled: false }
          : block
      ),
    };

    expect(isValidCallTemplate(corrupted)).toBe(false);
  });

  it("restores defaults for corrupt or unsupported storage", () => {
    expect(
      isValidCallTemplate(
        parseStoredCallTemplate("{not-json")
      )
    ).toBe(true);
    expect(
      parseStoredCallTemplate(
        JSON.stringify({
          version: CALL_TEMPLATE_VERSION + 1,
          blocks: [],
        })
      )
    ).toEqual(createDefaultCallTemplate());
  });

  it("uses safe placeholders and omits missing optional targets", () => {
    const message = formatResearchCallMessage(
      { ...createDefaultCallTemplate(), standardLayout: false },
      {
        ...callData,
        instrument: undefined,
      },
      raData
    );

    expect(message).toContain("Stock Name: N/A");
    expect(message).not.toContain("T2:");
    expect(message).not.toContain("T3:");
  });

  it("falls back when storage is missing, invalid, or inaccessible", () => {
    const fallback = () => "ORIGINAL FORMATTER";
    const missingStorage = {
      getItem: () => null,
    };
    const invalidStorage = {
      getItem: (key: string) =>
        key === CALL_TEMPLATE_STORAGE_KEY
          ? JSON.stringify({ version: 99, blocks: [] })
          : null,
    };
    const throwingStorage = {
      getItem: () => {
        throw new Error("Storage unavailable");
      },
    };

    expect(
      formatSavedResearchCallMessage(
        callData,
        raData,
        fallback,
        missingStorage
      )
    ).toBe("ORIGINAL FORMATTER");
    expect(
      formatSavedResearchCallMessage(
        callData,
        raData,
        fallback,
        invalidStorage
      )
    ).toBe("ORIGINAL FORMATTER");
    expect(
      formatSavedResearchCallMessage(
        callData,
        raData,
        fallback,
        throwingStorage
      )
    ).toBe("ORIGINAL FORMATTER");
  });

  it("falls back safely for an invalid Errata template", () => {
    const fallback = () => "ORIGINAL ERRATA FORMAT";
    const invalidStorage = {
      getItem: () =>
        JSON.stringify(
          createDefaultCallTemplate("NEW_CALL")
        ),
    };

    expect(
      formatSavedResearchCallMessage(
        {
          ...callData,
          errataReason: "Correction reason",
        },
        raData,
        fallback,
        invalidStorage,
        "ERRATA"
      )
    ).toBe("ORIGINAL ERRATA FORMAT");
  });
});
