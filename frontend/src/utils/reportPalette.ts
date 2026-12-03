const FALLBACK_ACCENT = "#0758b5";
const DARK_TEXT = "#163249";
const LIGHT_TEXT = "#ffffff";
const MAX_CONTRAST_TEXT = "#000000";

const channelsOf = (color: string): number[] => {
  const normalized = /^#[\da-f]{6}$/i.test(color) ? color : FALLBACK_ACCENT;
  return [1, 3, 5].map(offset => parseInt(normalized.slice(offset, offset + 2), 16));
};

const luminance = (channels: number[]): number => {
  const [red, green, blue] = channels.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const hexOf = (channels: number[]): string =>
  `#${channels.map(channel => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;

/** Keep logo hues recognizable while avoiding nearly black or washed-out report headings. */
export const reportAccent = (color: string): string => {
  if (!/^#[\da-f]{6}$/i.test(color)) return FALLBACK_ACCENT;
  const channels = channelsOf(color);
  const value = luminance(channels);
  if (value >= 0.08 && value <= 0.7) return color.toLowerCase();

  const target = value < 0.08 ? 0.08 : 0.7;
  const end = value < 0.08 ? 255 : 0;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const midpoint = (low + high) / 2;
    const blended = channels.map(channel => channel + (end - channel) * midpoint);
    if ((luminance(blended) < target) === (value < target)) low = midpoint;
    else high = midpoint;
  }
  return hexOf(channels.map(channel => channel + (end - channel) * high));
};

/** Choose the more legible foreground for the report accent. */
export const reportText = (accent: string): string => {
  const background = luminance(channelsOf(accent));
  const dark = luminance(channelsOf(DARK_TEXT));
  const darkContrast = (Math.max(background, dark) + 0.05) / (Math.min(background, dark) + 0.05);
  const lightContrast = 1.05 / (background + 0.05);
  if (darkContrast >= 4.5) return DARK_TEXT;
  if (lightContrast >= 4.5) return LIGHT_TEXT;
  return MAX_CONTRAST_TEXT;
};

/** Use a brand-colored title that stays readable on a white report page. */
export const reportInk = (color: string): string => {
  const accent = reportAccent(color);
  const channels = channelsOf(accent);
  if (luminance(channels) <= 0.18) return accent;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const midpoint = (low + high) / 2;
    if (luminance(channels.map(channel => channel * (1 - midpoint))) > 0.18) low = midpoint;
    else high = midpoint;
  }
  return hexOf(channels.map(channel => channel * (1 - high)));
};
