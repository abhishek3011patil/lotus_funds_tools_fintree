import { describe, expect, it } from "vitest";
import { sentimentColors, sentimentFromText } from "./sentiment";

describe("morning report sentiment", () => {
  it("recognizes edited trend and bias wording", () => {
    expect(sentimentFromText("Negative outlook")).toBe("negative");
    expect(sentimentFromText("POSITIVE")).toBe("positive");
    expect(sentimentFromText("neutral / sideways")).toBe("neutral");
    expect(sentimentFromText("No view")).toBeNull();
  });

  it("uses readable red, green, and grey on white", () => {
    const rgb = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
    const [pr, pg, pb] = rgb(sentimentColors.positive);
    const [nr, ng, nb] = rgb(sentimentColors.negative);
    const grey = rgb(sentimentColors.neutral);
    expect(pg).toBeGreaterThan(pr);
    expect(pg).toBeGreaterThan(pb);
    expect(nr).toBeGreaterThan(ng);
    expect(nr).toBeGreaterThan(nb);
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(25);
    for (const color of Object.values(sentimentColors)) {
      const [red, green, blue] = rgb(color).map(channel => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
