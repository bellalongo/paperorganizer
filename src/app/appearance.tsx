"use client";

import { useEffect } from "react";
import type { Appearance } from "@/lib/settings";

/** The default look (same as DEFAULT_SETTINGS in lib/settings, which is server-only). */
const DEFAULT_LOOK: Appearance = { mode: "system", theme: "twilight", palette: "classic" };

const STORAGE_KEY = "appearance";

/** Apply appearance to <html> now and remember it so the next page load paints correctly at once. */
export function applyAppearance(a: Partial<Appearance>) {
  const d = document.documentElement;
  if (a.mode) d.dataset.mode = a.mode;
  if (a.theme) d.dataset.theme = a.theme;
  if (a.palette) d.dataset.palette = a.palette;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, ...a }));
  } catch {}
}

/** Keeps the page in step with the settings saved on your account (e.g. changed on another device). */
export function AppearanceSync({ settings }: { settings: Appearance }) {
  const { mode, theme, palette } = settings;
  useEffect(() => applyAppearance({ mode, theme, palette }), [mode, theme, palette]);
  return null;
}

function setOnPage(a: Partial<Appearance>) {
  const d = document.documentElement;
  if (a.mode) d.dataset.mode = a.mode;
  if (a.theme) d.dataset.theme = a.theme;
  if (a.palette) d.dataset.palette = a.palette;
}

/**
 * On the login page: show the default look (Twilight) whatever theme was last used on this browser,
 * and put your saved look back when you leave it (e.g. after signing in).
 */
export function DefaultAppearance() {
  useEffect(() => {
    setOnPage(DEFAULT_LOOK);
    return () => {
      try {
        setOnPage({ ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") });
      } catch {}
    };
  }, []);
  return null;
}
