"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { ANNOTATION_KINDS, HIGHLIGHT_COLORS, type AnnotationKind, type AnnotationRect, type HighlightColor } from "@/db/schema";
import type { FoundDefinition } from "@/lib/define";
import { requireUser } from "@/lib/session";
import { uatDefinition } from "@/lib/uat-define";
import { wikiDefinition } from "@/lib/wiki-define";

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

export type AnnotationPatch = { comment?: string | null; color?: HighlightColor; rects?: AnnotationRect[] };

export async function updateAnnotation(id: number, patch: AnnotationPatch) {
  const user = await requireUser();
  const set: Partial<typeof schema.annotations.$inferInsert> = { updatedAt: new Date() };
  if (patch.comment !== undefined) set.comment = patch.comment ? String(patch.comment).slice(0, 20_000) : null;
  if (patch.color !== undefined && isColor(patch.color)) set.color = patch.color;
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
 * Save a key term from this paper. The browser sends what it found in the PDF (the paper's own
 * definition if it gives one, what an acronym stands for, and the sentence); if the paper doesn't
 * define it, use the Unified Astronomy Thesaurus definition, then Wikipedia's (astronomy articles only). Saving a term again keeps your edits.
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
  let definition = str(f?.definition, 1_000);
  let source: "paper" | "uat" | "wikipedia" | null = definition ? "paper" : null;
  if (!definition) {
    definition = uatDefinition(term) ?? (expansion ? uatDefinition(expansion) : null);
    if (definition) source = "uat";
  }
  if (!definition) {
    definition = await wikiDefinition(expansion, term);
    if (definition) source = "wikipedia";
  }

  const existing = await db
    .select()
    .from(schema.savedTerms)
    .where(and(eq(schema.savedTerms.userId, user.id), eq(schema.savedTerms.paperId, paperId)));
  const same = existing.find((t) => t.term.toLowerCase() === term.toLowerCase());
  let row: typeof schema.savedTerms.$inferSelect;
  if (same) {
    const keepYours = same.source === "you" && same.definition;
    [row] = await db
      .update(schema.savedTerms)
      .set({
        expansion: same.expansion ?? expansion,
        context: same.context ?? context,
        page: same.page ?? page,
        ...(!keepYours && { definition, source }),
        updatedAt: new Date(),
      })
      .where(eq(schema.savedTerms.id, same.id))
      .returning();
  } else {
    [row] = await db
      .insert(schema.savedTerms)
      .values({ userId: user.id, paperId, term, expansion, definition, source, context, page })
      .returning();
  }
  revalidatePath("/glossary");
  return row;
}

export async function updateTerm(id: number, definition: string) {
  const user = await requireUser();
  const [row] = await db
    .update(schema.savedTerms)
    .set({ definition: String(definition).slice(0, 5_000).trim() || null, source: "you", updatedAt: new Date() })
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
