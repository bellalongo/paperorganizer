"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { APPEARANCE_MODES, PALETTES, THEMES } from "@/db/schema";
import { requireUser } from "@/lib/session";
import type { Appearance } from "@/lib/settings";

const pick = <T extends string>(allowed: readonly T[], v: unknown): T | undefined =>
  allowed.includes(v as T) ? (v as T) : undefined;

/** Save any of mode / theme / palette for the signed-in account. */
export async function saveAppearance(changes: Partial<Appearance>) {
  const user = await requireUser();
  const set = {
    ...(pick(APPEARANCE_MODES, changes.mode) && { mode: pick(APPEARANCE_MODES, changes.mode) }),
    ...(pick(THEMES, changes.theme) && { theme: pick(THEMES, changes.theme) }),
    ...(pick(PALETTES, changes.palette) && { palette: pick(PALETTES, changes.palette) }),
  };
  if (Object.keys(set).length === 0) return;
  await db
    .insert(schema.userSettings)
    .values({ userId: user.id, ...set })
    .onConflictDoUpdate({ target: schema.userSettings.userId, set: { ...set, updatedAt: new Date() } });
  revalidatePath("/", "layout");
}

/** Remember that the welcome tour was finished or skipped. */
export async function finishTutorial() {
  const user = await requireUser();
  const now = new Date();
  await db
    .insert(schema.userSettings)
    .values({ userId: user.id, tutorialSeenAt: now })
    .onConflictDoUpdate({ target: schema.userSettings.userId, set: { tutorialSeenAt: now, updatedAt: now } });
}
