import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { THEMES } from "@/db/schema";

export const DEFAULT_SETTINGS = { mode: "system", theme: "twilight", palette: "classic" } as const;
export type Appearance = Pick<schema.UserSettings, "mode" | "theme" | "palette">;

export async function getSettings(userId: string): Promise<Appearance> {
  const [row] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  if (!row) return { ...DEFAULT_SETTINGS };
  // Guard against theme names from older versions of the app.
  const theme = (THEMES as readonly string[]).includes(row.theme) ? row.theme : DEFAULT_SETTINGS.theme;
  return { mode: row.mode, theme, palette: row.palette };
}

/** Whether to show the welcome tour (new accounts that haven't finished or skipped it). */
export async function needsTutorial(userId: string) {
  const [row] = await db
    .select({ seen: schema.userSettings.tutorialSeenAt })
    .from(schema.userSettings)
    .where(eq(schema.userSettings.userId, userId));
  return !row?.seen;
}
