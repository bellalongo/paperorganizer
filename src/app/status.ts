/**
 * Colours for reading status, used the same way everywhere: green = read, orange = to read.
 * They stay fixed across themes (one shade for light mode, a brighter one for dark) so a status
 * always stands out.
 */
export const STATUS = {
  // Solid, saturated fills so they pop on any theme; a brighter, lighter shade in dark mode.
  readOn:
    "border border-emerald-700 bg-emerald-500 font-bold text-emerald-950 dark:border-emerald-500 dark:bg-emerald-300 dark:text-emerald-950",
  queuedOn:
    "border border-orange-700 bg-orange-500 font-bold text-orange-950 dark:border-orange-500 dark:bg-orange-300 dark:text-orange-950",
  queuedOff:
    "border border-orange-500 text-orange-700 hover:bg-orange-100 dark:border-orange-300 dark:text-orange-200 dark:hover:bg-orange-300/15",
  off: "border border-line hover:bg-chip",
} as const;

export type BadgeTone = "read" | "queued" | "default";

export const BADGE_TONES: Record<BadgeTone, string> = {
  read: STATUS.readOn,
  queued: STATUS.queuedOn,
  default: "bg-accent-soft text-accent",
};
