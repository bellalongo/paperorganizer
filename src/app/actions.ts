"use server";

import { revalidatePath } from "next/cache";
import { eq, not } from "drizzle-orm";
import { db, schema } from "@/db";
import { syncFromArxiv } from "@/lib/sync";

export async function fetchTodaysPapers() {
  // arXiv announces papers a day or two after submission, so look back a few days.
  // Already-saved papers are skipped, so overlap is harmless.
  const result = await syncFromArxiv({ days: 3 });
  revalidatePath("/");
  return result;
}

export async function addInterest(formData: FormData) {
  const kind = formData.get("kind") === "keyword" ? "keyword" : "category";
  const value = String(formData.get("value") ?? "").trim();
  if (!value) return;
  await db.insert(schema.interests).values({ kind, value }).onConflictDoNothing();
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
