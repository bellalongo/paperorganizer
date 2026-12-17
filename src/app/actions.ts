"use server";

import { revalidatePath } from "next/cache";
import { and, eq, not } from "drizzle-orm";
import { db, schema } from "@/db";
import { syncFromArxiv } from "@/lib/sync";
import { isAstroCategory } from "@/lib/astro";
import { isRange, type Range } from "@/lib/ranges";

export async function fetchPapers(range: Range) {
  // Already-saved papers are skipped, so overlapping ranges are harmless.
  const result = await syncFromArxiv({ range: isRange(range) ? range : "today" });
  revalidatePath("/");
  return result;
}

export async function addKeyword(formData: FormData) {
  const value = String(formData.get("value") ?? "").trim();
  if (!value) return;
  await db.insert(schema.interests).values({ kind: "keyword", value }).onConflictDoNothing();
  revalidatePath("/");
}

/** Turn an astro-ph subcategory on or off. None selected means all of astro-ph. */
export async function toggleCategory(code: string) {
  if (!isAstroCategory(code)) return;
  const match = and(eq(schema.interests.kind, "category"), eq(schema.interests.value, code));
  const deleted = await db.delete(schema.interests).where(match).returning({ id: schema.interests.id });
  if (deleted.length === 0) await db.insert(schema.interests).values({ kind: "category", value: code });
  revalidatePath("/");
}

export async function removeInterest(id: number) {
  await db.delete(schema.interests).where(eq(schema.interests.id, id));
  revalidatePath("/");
}

export async function setPaperStatus(id: string, status: "new" | "read" | "skipped") {
  await db
    .update(schema.papers)
    .set({ status, readAt: status === "read" ? new Date() : null })
    .where(eq(schema.papers.id, id));
  revalidatePath("/");
}

export async function toggleStar(id: string) {
  await db
    .update(schema.papers)
    .set({ starred: not(schema.papers.starred) })
    .where(eq(schema.papers.id, id));
  revalidatePath("/");
}

export async function toggleAuthorFlag(authorId: number) {
  await db
    .update(schema.authors)
    .set({ flagged: not(schema.authors.flagged) })
    .where(eq(schema.authors.id, authorId));
  revalidatePath("/");
}
