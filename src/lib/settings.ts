import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export const DEFAULT_SETTINGS = { mode: "system", theme: "nebula", palette: "classic" } as const;
export type Appearance = Pick<schema.UserSettings, "mode" | "theme" | "palette">;

export async function getSettings(userId: string): Promise<Appearance> {
  const [row] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  return row ? { mode: row.mode, theme: row.theme, palette: row.palette } : { ...DEFAULT_SETTINGS };
}
