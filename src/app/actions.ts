"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { syncFromArxiv } from "@/lib/sync";

export async function fetchTodaysPapers() {
  const result = await syncFromArxiv({ days: 1 });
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
