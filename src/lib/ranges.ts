/** How far back "Fetch" looks. "today" = arXiv's latest daily announcement. */
export const RANGES = {
  today: { label: "Today", days: null },
  "3d": { label: "Last 3 days", days: 3 },
  week: { label: "Last week", days: 7 },
} as const;

export type Range = keyof typeof RANGES;
export const isRange = (r: unknown): r is Range => typeof r === "string" && r in RANGES;
