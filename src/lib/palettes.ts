import type { HighlightColor, Palette } from "@/db/schema";

/**
 * Highlight/comment palettes. Annotations store a slot (yellow/green/blue/pink); the palette decides
 * what each slot looks like and what it's called, so switching palettes recolors existing marks.
 */
export const PALETTE_DEFS: Record<Palette, { label: string; slots: Record<HighlightColor, { name: string; hex: string }> }> = {
  classic: {
    label: "Classic",
    slots: {
      yellow: { name: "Yellow", hex: "#fde047" },
      green: { name: "Green", hex: "#86efac" },
      blue: { name: "Blue", hex: "#7dd3fc" },
      pink: { name: "Pink", hex: "#f9a8d4" },
    },
  },
  pastel: {
    label: "Pastel",
    slots: {
      yellow: { name: "Peach", hex: "#fed7aa" },
      green: { name: "Mint", hex: "#bbf7d0" },
      blue: { name: "Lavender", hex: "#ddd6fe" },
      pink: { name: "Rose", hex: "#fecdd3" },
    },
  },
  vivid: {
    label: "Vivid",
    slots: {
      yellow: { name: "Orange", hex: "#fb923c" },
      green: { name: "Lime", hex: "#a3e635" },
      blue: { name: "Cyan", hex: "#22d3ee" },
      pink: { name: "Magenta", hex: "#e879f9" },
    },
  },
  earth: {
    label: "Earth",
    slots: {
      yellow: { name: "Sand", hex: "#e9d8a6" },
      green: { name: "Sage", hex: "#b5c99a" },
      blue: { name: "Slate", hex: "#a9bcd0" },
      pink: { name: "Clay", hex: "#e0a899" },
    },
  },
  colorblind: {
    label: "Colorblind-safe",
    // Okabe–Ito colors: distinguishable with the common forms of color blindness.
    slots: {
      yellow: { name: "Yellow", hex: "#f0e442" },
      green: { name: "Bluish green", hex: "#5ed3b0" },
      blue: { name: "Sky blue", hex: "#56b4e9" },
      pink: { name: "Orange", hex: "#e69f00" },
    },
  },
};

/** CSS: `[data-palette=…] { --hl-yellow: … }` for every palette. Rendered once in the root layout. */
export function paletteCss() {
  return Object.entries(PALETTE_DEFS)
    .map(([id, p]) => {
      const vars = Object.entries(p.slots)
        .map(([slot, { hex }]) => `--hl-${slot}:${hex}`)
        .join(";");
      return `${id === "classic" ? ":root," : ""}:root[data-palette="${id}"]{${vars}}`;
    })
    .join("\n");
}

/** A slot's color, optionally see-through (for highlight fills). Follows the active palette. */
export function hl(slot: HighlightColor, opacity = 1) {
  return opacity >= 1 ? `var(--hl-${slot})` : `color-mix(in srgb, var(--hl-${slot}) ${Math.round(opacity * 100)}%, transparent)`;
}
