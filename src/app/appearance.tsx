"use client";

import { useEffect } from "react";
import type { Appearance } from "@/lib/settings";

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
