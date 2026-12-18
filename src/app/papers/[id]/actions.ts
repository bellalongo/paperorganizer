"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { ANNOTATION_KINDS, HIGHLIGHT_COLORS, type AnnotationKind, type AnnotationRect, type HighlightColor } from "@/db/schema";
import type { FoundDefinition } from "@/lib/define";
import { requireUser } from "@/lib/session";

const isColor = (c: unknown): c is HighlightColor => HIGHLIGHT_COLORS.includes(c as HighlightColor);
const frac = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= -0.01 && n <= 1.01;

function cleanRects(rects: unknown): AnnotationRect[] {
  if (!Array.isArray(rects) || rects.length === 0 || rects.length > 500) throw new Error("Invalid selection");
  return rects.map((r) => {
    if (!Number.isInteger(r?.page) || r.page < 1 || ![r.x, r.y, r.w, r.h].every(frac)) throw new Error("Invalid selection");
    return { page: r.page, x: r.x, y: r.y, w: r.w, h: r.h };
  });
}

export async function createAnnotation(input: {
  paperId: string;
  rects: AnnotationRect[];
  quote: string;
  color: HighlightColor;
  comment?: string;
  kind?: AnnotationKind;
}) {
  const user = await requireUser();
  const rects = cleanRects(input.rects);
  const [row] = await db
    .insert(schema.annotations)
    .values({
      userId: user.id,
      paperId: String(input.paperId),
      page: Math.min(...rects.map((r) => r.page)),
      rects,
      quote: String(input.quote ?? "").slice(0, 10_000),
      color: isColor(input.color) ? input.color : "yellow",
      comment: input.comment ? String(input.comment).slice(0, 20_000) : null,
      kind: ANNOTATION_KINDS.includes(input.kind as AnnotationKind) ? input.kind : "highlight",
    })
    .returning();
  revalidatePath("/papers");
  return row;
}

export type AnnotationPatch = {
  comment?: string | null;
  color?: HighlightColor;
  rects?: AnnotationRect[];
  /** A re-read of the highlighted text with better spacing; must have the same letters as before. */
  quote?: string;
};

/** Just the letters and digits, for checking a quote fix only changes spacing and line-break hyphens. */
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export async function updateAnnotation(id: number, patch: AnnotationPatch) {
  const user = await requireUser();
  const set: Partial<typeof schema.annotations.$inferInsert> = { updatedAt: new Date() };
  if (patch.comment !== undefined) set.comment = patch.comment ? String(patch.comment).slice(0, 20_000) : null;
  if (patch.color !== undefined && isColor(patch.color)) set.color = patch.color;
  if (typeof patch.quote === "string") {
    const [current] = await db
      .select({ quote: schema.annotations.quote })
      .from(schema.annotations)
      .where(and(eq(schema.annotations.id, id), eq(schema.annotations.userId, user.id)));
    if (current?.quote && letters(current.quote) === letters(patch.quote)) set.quote = patch.quote.trim().slice(0, 20_000);
  }
  // Moving a sticky note.
  if (patch.rects !== undefined) {
    set.rects = cleanRects(patch.rects);
    set.page = Math.min(...set.rects.map((r) => r.page));
  }
  const [row] = await db
    .update(schema.annotations)
    .set(set)
    .where(and(eq(schema.annotations.id, id), eq(schema.annotations.userId, user.id)))
    .returning();
  revalidatePath("/papers");
  return row ?? null;
}

export async function deleteAnnotation(id: number) {
  const user = await requireUser();
  await db
    .delete(schema.annotations)
    .where(and(eq(schema.annotations.id, id), eq(schema.annotations.userId, user.id)));
  revalidatePath("/papers");
}

/** Your free-form notes on a paper (one note document per paper). */
/** Remember where you are in a paper's PDF. */
export async function saveReadingPosition(paperId: string, page: number, offset: number) {
  const user = await requireUser();
  if (!Number.isInteger(page) || page < 1 || page > 10_000 || !Number.isFinite(offset)) return;
  const values = { page, offset: Math.min(1, Math.max(0, offset)), updatedAt: new Date() };
  await db
    .insert(schema.readingPositions)
    .values({ userId: user.id, paperId: String(paperId), ...values })
    .onConflictDoUpdate({ target: [schema.readingPositions.userId, schema.readingPositions.paperId], set: values });
}

export async function savePaperNote(paperId: string, body: string) {
  const user = await requireUser();
  const text = String(body ?? "").slice(0, 100_000);
  const match = and(eq(schema.notes.userId, user.id), eq(schema.notes.paperId, String(paperId)));
  const [existing] = await db.select({ id: schema.notes.id }).from(schema.notes).where(match).limit(1);
  if (existing) {
    await db.update(schema.notes).set({ body: text, updatedAt: new Date() }).where(eq(schema.notes.id, existing.id));
  } else if (text.trim()) {
    await db.insert(schema.notes).values({ userId: user.id, paperId: String(paperId), body: text });
  }
  revalidatePath("/papers");
  return { savedAt: new Date() };
}

/**
 * Save a key term from this paper, with what the browser found in the PDF: what an acronym stands
 * for and the sentence that uses it. You write the definition. Saving it again keeps yours.
 */
export async function saveTerm(input: { paperId: string; term: string; found: FoundDefinition | null }) {
  const user = await requireUser();
  const term = String(input.term ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!term) throw new Error("Empty term");
  const paperId = String(input.paperId);
  const f = input.found;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const expansion = str(f?.expansion, 200);
  const context = str(f?.context, 1_000);
  const page = Number.isInteger(f?.page) && f!.page > 0 ? f!.page : null;
  const existing = await db
    .select()
    .from(schema.savedTerms)
    .where(and(eq(schema.savedTerms.userId, user.id), eq(schema.savedTerms.paperId, paperId)));
  const same = existing.find((t) => t.term.toLowerCase() === term.toLowerCase());
  let row: typeof schema.savedTerms.$inferSelect;
  if (same) {
    [row] = await db
      .update(schema.savedTerms)
      .set({
        expansion: same.expansion ?? expansion,
        context: same.context ?? context,
        page: same.page ?? page,
        updatedAt: new Date(),
      })
      .where(eq(schema.savedTerms.id, same.id))
      .returning();
  } else {
    [row] = await db
      .insert(schema.savedTerms)
      .values({ userId: user.id, paperId, term, expansion, context, page })
      .returning();
  }
  revalidatePath("/glossary");
  return row;
}

export async function updateTerm(id: number, edit: { term: string; definition: string }) {
  const user = await requireUser();
  const term = String(edit.term ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const [row] = await db
    .update(schema.savedTerms)
    .set({
      ...(term ? { term } : {}),
      definition: String(edit.definition ?? "").slice(0, 5_000).trim() || null,
      source: "you",
      updatedAt: new Date(),
    })
    .where(and(eq(schema.savedTerms.id, id), eq(schema.savedTerms.userId, user.id)))
    .returning();
  revalidatePath("/glossary");
  return row ?? null;
}

export async function deleteTerm(id: number) {
  const user = await requireUser();
  await db.delete(schema.savedTerms).where(and(eq(schema.savedTerms.id, id), eq(schema.savedTerms.userId, user.id)));
  revalidatePath("/glossary");
}
