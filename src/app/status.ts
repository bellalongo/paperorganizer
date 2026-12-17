/**
 * Colours for reading status, used the same way everywhere: green = read, orange = to read.
 * They stay fixed across themes so a status always looks the same.
 */
export const STATUS = {
  readOn: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300",
  queuedOn: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300",
  queuedOff:
    "border border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-800 dark:text-orange-300 dark:hover:bg-orange-950/40",
  off: "border border-line hover:bg-chip",
} as const;

export type BadgeTone = "read" | "queued" | "default";

export const BADGE_TONES: Record<BadgeTone, string> = {
  read: STATUS.readOn,
  queued: STATUS.queuedOn,
  default: "bg-accent-soft text-accent",
};
