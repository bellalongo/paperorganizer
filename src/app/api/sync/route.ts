import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { isRange } from "@/lib/ranges";
import { syncFromArxiv } from "@/lib/sync";

/**
 * Trigger a sync without the UI, e.g. from a daily cron:
 *   curl -X POST "localhost:3000/api/sync?range=today"   # or 3d, week
 * Fetches what every account needs: all of astro-ph if anyone has no subfields selected,
 * otherwise the union of everyone's subfields.
 */
export async function POST(request: Request) {
  const range = new URL(request.url).searchParams.get("range");

  const [users, picks] = await Promise.all([
    db.select({ id: schema.user.id }).from(schema.user),
    db
      .select({ userId: schema.interests.userId, value: schema.interests.value })
      .from(schema.interests)
      .where(eq(schema.interests.kind, "category")),
  ]);
  const usersWithPicks = new Set(picks.map((p) => p.userId));
  const everyoneNarrowed = users.length > 0 && users.every((u) => usersWithPicks.has(u.id));
  const subfields = everyoneNarrowed ? [...new Set(picks.map((p) => p.value))] : [];

  const result = await syncFromArxiv({ range: isRange(range) ? range : "today", subfields });
  revalidatePath("/");
  return Response.json(result);
}
