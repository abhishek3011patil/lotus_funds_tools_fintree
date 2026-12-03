export const sentimentColors = {
  positive: "#15803d",
  negative: "#b91c1c",
  neutral: "#6b7280",
} as const;

type Sentiment = keyof typeof sentimentColors;

export const sentimentFromText = (text: string): Sentiment | null =>
  (text.toLowerCase().match(/\b(positive|negative|neutral)\b/)?.[1] as Sentiment | undefined) || null;

/** Keep trend and bias cells in sync with edited text, including older saved reports. */
export const updateSentimentCell = (cell: HTMLTableCellElement) => {
  const row = cell.closest("tr");
  const table = row?.closest("table");
  const headerRow = table && Array.from(table.querySelectorAll("tr")).find(item => item.querySelector("th"));
  if (!row || !table || row === headerRow) return;
  const index = Array.from(row.children).indexOf(cell);
  const heading = headerRow?.querySelectorAll("th")[index]?.textContent?.trim().toLowerCase();
  const exactSentiment = /^(positive|negative|neutral)$/i.test(cell.textContent?.trim() || "");
  if (heading !== "trend" && heading !== "bias" && !exactSentiment) return;
  cell.classList.remove("positive", "negative", "neutral", "trend-pos", "trend-neg", "trend-neu");
  const sentiment = sentimentFromText(cell.textContent || "");
  if (sentiment) cell.classList.add(sentiment);
};

export const colorSentimentCells = (root: ParentNode) => {
  root.querySelectorAll<HTMLTableCellElement>("table td").forEach(updateSentimentCell);
};
