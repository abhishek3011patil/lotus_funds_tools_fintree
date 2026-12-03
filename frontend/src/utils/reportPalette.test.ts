import { describe, expect, it } from "vitest";
import { reportAccent, reportInk, reportText } from "./reportPalette";

const luminance = (hex: string) => {
  const [red, green, blue] = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
};

describe("report palette", () => {
  it("retains ordinary brand colors and constrains extreme accents", () => {
    expect(reportAccent("#AA0365")).toBe("#aa0365");
    expect(reportAccent("invalid")).toBe("#0758b5");
    expect(luminance(reportAccent("#050505"))).toBeGreaterThanOrEqual(0.079);
    expect(luminance(reportAccent("#ffffff"))).toBeLessThanOrEqual(0.705);
  });

  it("keeps heading text legible across dark, mid-tone, and light accents", () => {
    for (const color of ["#000000", "#aa0365", "#1199a4", "#777777", "#ffffff"]) {
      const background = luminance(reportAccent(color));
      const foreground = luminance(reportText(reportAccent(color)));
      const contrast = (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps brand-colored titles readable on white", () => {
    for (const color of ["#050505", "#aa0365", "#1199a4", "#ffe680", "#ffffff"]) {
      const ink = reportInk(color);
      expect(ink).toMatch(/^#[\da-f]{6}$/);
      expect(1.05 / (luminance(ink) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
