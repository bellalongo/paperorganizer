"use client";

import { useState } from "react";
import { APPEARANCE_MODES, HIGHLIGHT_COLORS, PALETTES, THEMES, type AppearanceMode, type Theme } from "@/db/schema";
import { PALETTE_DEFS } from "@/lib/palettes";
import type { Appearance } from "@/lib/settings";
import { applyAppearance } from "../appearance";
import { saveAppearance } from "./actions";

const MODE_LABELS: Record<AppearanceMode, string> = { system: "Match system", light: "Light", dark: "Dark" };
/** Swatches for the picker; the real theme colours live in globals.css (both come from the same colormaps). */
const THEME_DEFS: Record<Theme, { label: string; swatch: string; tint: string; ramp: string[] }> = {
  twilight: { label: "Twilight", swatch: "#a45d8f", tint: "#f9edef", ramp: ["#3a2b64",  "#6e4084",  "#9f5a8f",  "#cb798c",  "#f2a49b",  "#fdd5c3"] },
  dawn: { label: "Dawn", swatch: "#475996", tint: "#f8f1f5", ramp: ["#2c376b",  "#50609c",  "#8a7fb2",  "#c096b8",  "#efa9a5",  "#fcd4ac"] },
  morning: { label: "Morning", swatch: "#557899", tint: "#f0f5fa", ramp: ["#29455e",  "#456786",  "#6589ab",  "#8bafd2",  "#bccfe0",  "#e3e5e5"] },
  daylight: { label: "Daylight", swatch: "#2b77c6", tint: "#ecf4fc", ramp: ["#163b77",  "#195da9",  "#3782d0",  "#67a7e5",  "#9fc8ee",  "#cfe4f6"] },
  noon: { label: "Noon", swatch: "#436f98", tint: "#f4f1ee", ramp: ["#274770",  "#45719a",  "#79919e",  "#a39b8f",  "#d6aa6c",  "#f3d79b"] },
  dusk: { label: "Dusk", swatch: "#c24f5a", tint: "#fdf0e7", ramp: ["#612444",  "#9b3a56",  "#d35858",  "#ef8450",  "#f0b859",  "#f9e49d"] },
  sunset: { label: "Sunset", swatch: "#cd4455", tint: "#fbe7e6", ramp: ["#542557",  "#802d5e",  "#af395b",  "#dc4c50",  "#f77346",  "#fe9d53"] },
  midnight: { label: "Midnight", swatch: "#4c669c", tint: "#eceff6", ramp: ["#142240",  "#2c4271",  "#4a6399",  "#6e87b7",  "#97abd0",  "#becde6"] },
};

export function SettingsForm({ initial }: { initial: Appearance }) {
  const [settings, setSettings] = useState(initial);
  const [saved, setSaved] = useState(false);

  const update = async (changes: Partial<Appearance>) => {
    setSettings((s) => ({ ...s, ...changes }));
    applyAppearance(changes); // instant preview
    setSaved(false);
    await saveAppearance(changes);
    setSaved(true);
  };

  return (
    <section className="space-y-6 rounded-xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Appearance</h2>
        <span className="text-xs text-muted">{saved ? "Saved to your account" : ""}</span>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Mode</legend>
        <div className="inline-flex rounded-full border border-line p-0.5">
          {APPEARANCE_MODES.map((m) => (
            <button
              key={m}
              onClick={() => update({ mode: m })}
              aria-pressed={settings.mode === m}
              className={`rounded-full px-3 py-1.5 text-sm ${settings.mode === m ? "btn-primary" : "text-fg-2 hover:bg-chip"}`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Theme</legend>
        <p className="mb-2 text-xs text-muted">Built from Grant Tremblay&apos;s Paranal colormaps.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEMES.map((t) => (
            <button
              key={t}
              onClick={() => update({ theme: t })}
              aria-pressed={settings.theme === t}
              className={`overflow-hidden rounded-2xl border text-left text-sm transition hover:-translate-y-0.5 ${
                settings.theme === t ? "border-accent-solid ring-2 ring-accent-solid/40" : "border-line hover:border-faint"
              }`}
            >
              <span className="flex h-10">
                {THEME_DEFS[t].ramp.map((c) => (
                  <span key={c} className="flex-1" style={{ background: c }} />
                ))}
              </span>
              <span className="block px-2 py-1.5">{THEME_DEFS[t].label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Highlight &amp; comment colors</legend>
        <p className="mb-2 text-xs text-muted">Changing the palette recolors highlights, comments, and sticky notes you&apos;ve already made.</p>
        <div className="space-y-1.5">
          {PALETTES.map((p) => (
            <button
              key={p}
              onClick={() => update({ palette: p })}
              aria-pressed={settings.palette === p}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm ${
                settings.palette === p ? "border-accent-solid ring-2 ring-accent-solid/40" : "border-line hover:border-faint"
              }`}
            >
              <span className="w-32 shrink-0 font-medium">{PALETTE_DEFS[p].label}</span>
              <span className="flex flex-1 flex-wrap gap-2">
                {HIGHLIGHT_COLORS.map((c) => (
                  <span key={c} className="flex items-center gap-1 text-xs text-muted">
                    <span className="inline-block h-4 w-7 rounded" style={{ background: PALETTE_DEFS[p].slots[c].hex }} />
                    {PALETTE_DEFS[p].slots[c].name}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
