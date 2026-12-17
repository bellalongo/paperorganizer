"use client";

import { useState } from "react";
import { APPEARANCE_MODES, HIGHLIGHT_COLORS, PALETTES, THEMES, type AppearanceMode, type Theme } from "@/db/schema";
import { PALETTE_DEFS } from "@/lib/palettes";
import type { Appearance } from "@/lib/settings";
import { applyAppearance } from "../appearance";
import { saveAppearance } from "./actions";

const MODE_LABELS: Record<AppearanceMode, string> = { system: "Match system", light: "Light", dark: "Dark" };
const THEME_DEFS: Record<Theme, { label: string; swatch: string; tint: string }> = {
  nebula: { label: "Nebula", swatch: "#7c3aed", tint: "#f5f3ff" },
  ocean: { label: "Ocean", swatch: "#0284c7", tint: "#f0f9ff" },
  aurora: { label: "Aurora", swatch: "#059669", tint: "#ecfdf5" },
  sunset: { label: "Sunset", swatch: "#ea580c", tint: "#fff7ed" },
  graphite: { label: "Graphite", swatch: "#27272a", tint: "#f4f4f5" },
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
        <div className="inline-flex rounded-lg border border-line p-0.5">
          {APPEARANCE_MODES.map((m) => (
            <button
              key={m}
              onClick={() => update({ mode: m })}
              aria-pressed={settings.mode === m}
              className={`rounded-md px-3 py-1.5 text-sm ${settings.mode === m ? "bg-accent-solid text-on-accent" : "text-fg-2 hover:bg-chip"}`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Theme</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {THEMES.map((t) => (
            <button
              key={t}
              onClick={() => update({ theme: t })}
              aria-pressed={settings.theme === t}
              className={`overflow-hidden rounded-lg border text-left text-sm ${
                settings.theme === t ? "border-accent-solid ring-2 ring-accent-solid/40" : "border-line hover:border-faint"
              }`}
            >
              <span className="flex h-10 items-end gap-1 p-1.5" style={{ background: THEME_DEFS[t].tint }}>
                <span className="h-4 w-8 rounded" style={{ background: THEME_DEFS[t].swatch }} />
                <span className="h-2 w-5 rounded bg-white/80" />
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
