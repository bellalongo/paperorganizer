import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fetchArxivPapers, fetchTodaysListing } from "./arxiv";
import { ALL_ASTRO, isAstroCategory } from "./astro";
import { RANGES, type Range } from "./ranges";

export const normalizeName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Pull recent astro-ph papers from arXiv and store them. Existing papers keep your status/notes.
 * Uses your selected astro-ph subcategories, or all of astro-ph if none are selected.
 */
export async function syncFromArxiv({ range = "today" }: { range?: Range } = {}) {
  const cats = await db
    .select({ value: schema.interests.value })
    .from(schema.interests)
    .where(eq(schema.interests.kind, "category"));

  const selected = cats.map((c) => c.value).filter(isAstroCategory);
  const categories = selected.length > 0 ? selected : [ALL_ASTRO];

  const days = RANGES[range].days;
  const fetched = days ? await fetchArxivPapers({ categories, days }) : await fetchTodaysListing(categories);

  let added = 0;
  for (const p of fetched) {
    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: schema.papers.id })
        .from(schema.papers)
        .where(eq(schema.papers.id, p.id));
      if (existing.length === 0) added++;

      await tx
        .insert(schema.papers)
        .values({
          id: p.id,
          version: p.version,
          title: p.title,
          abstract: p.abstract,
          primaryCategory: p.primaryCategory,
          categories: p.categories,
          absUrl: p.absUrl,
          pdfUrl: p.pdfUrl,
          publishedAt: p.publishedAt,
          arxivUpdatedAt: p.updatedAt,
        })
        .onConflictDoUpdate({
          target: schema.papers.id,
          // Refresh arXiv metadata only; never touch status, notes, stars.
          set: {
            version: p.version,
            title: p.title,
            abstract: p.abstract,
            pdfUrl: p.pdfUrl,
            arxivUpdatedAt: p.updatedAt,
            updatedAt: new Date(),
          },
        });

      for (const [position, name] of p.authors.entries()) {
        const [author] = await tx
          .insert(schema.authors)
          .values({ name, normalizedName: normalizeName(name) })
          .onConflictDoUpdate({
            target: schema.authors.normalizedName,
            set: { normalizedName: sql`excluded.normalized_name` },
          })
          .returning({ id: schema.authors.id });
        await tx
          .insert(schema.paperAuthors)
          .values({ paperId: p.id, authorId: author.id, position })
          .onConflictDoNothing();
      }
    });
  }

  return { fetched: fetched.length, added, categories, range };
}
