import type { HighlightColor } from "@/db/schema";

/** Tailwind classes per highlight color. Kept as full strings so Tailwind picks them up. */
export const HIGHLIGHT_STYLES: Record<HighlightColor, { fill: string; swatch: string; ring: string; bar: string }> = {
  yellow: { fill: "bg-yellow-300/50", swatch: "bg-yellow-300", ring: "ring-yellow-500", bar: "border-yellow-400" },
  green: { fill: "bg-green-300/50", swatch: "bg-green-300", ring: "ring-green-500", bar: "border-green-400" },
  blue: { fill: "bg-sky-300/50", swatch: "bg-sky-300", ring: "ring-sky-500", bar: "border-sky-400" },
  pink: { fill: "bg-pink-300/50", swatch: "bg-pink-300", ring: "ring-pink-500", bar: "border-pink-400" },
};
