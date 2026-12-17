import "server-only";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAstroCategory } from "./astro";
import { scorePaper, type Reason, type ScoredAuthor } from "./relevance";

export const VIEWS = ["new", "starred", "read", "all"] as const;
export type View = (typeof VIEWS)[number];

export type FeedPaper = schema.Paper & {
  authors: ScoredAuthor[];
  score: number;
  reasons: Reason[];
};

const filters: Record<View, SQL | undefined> = {
  new: eq(schema.papers.status, "new"),
  starred: eq(schema.papers.starred, true),
  read: eq(schema.papers.status, "read"),
  all: undefined,
};

/** Only papers in your selected astro-ph subfields (primary or cross-listed). No selection = everything. */
async function subfieldFilter(): Promise<SQL | undefined> {
  const rows = await db
    .select({ value: schema.interests.value })
    .from(schema.interests)
    .where(eq(schema.interests.kind, "category"));
  const selected = rows.map((r) => r.value).filter(isAstroCategory);
  if (selected.length === 0) return undefined;
  return sql`exists (select 1 from json_each(${schema.papers.categories}) where json_each.value in ${selected})`;
}

/** Papers for a view, with authors attached and ranked by relevance (then newest first). */
export async function getFeed(view: View, limit = 2000): Promise<{ papers: FeedPaper[]; keywords: string[] }> {
  const scope = await subfieldFilter();
  const [papers, keywordRows] = await Promise.all([
    db
      .select()
      .from(schema.papers)
      .where(and(filters[view], scope))
      .orderBy(desc(schema.papers.publishedAt))
      .limit(limit),
    db
      .select({ value: schema.interests.value })
      .from(schema.interests)
      .where(eq(schema.interests.kind, "keyword")),
  ]);
  const keywords = keywordRows.map((k) => k.value);
  if (papers.length === 0) return { papers: [], keywords };

  const ids = papers.map((p) => p.id);
  const authorRows = await db
    .select({
      paperId: schema.paperAuthors.paperId,
      id: schema.authors.id,
      name: schema.authors.name,
      flagged: schema.authors.flagged,
    })
    .from(schema.paperAuthors)
    .innerJoin(schema.authors, eq(schema.authors.id, schema.paperAuthors.authorId))
    .where(inArray(schema.paperAuthors.paperId, ids))
    .orderBy(asc(schema.paperAuthors.position));

  // How many papers you've marked read, per author (only for authors on screen).
  const authorIds = [...new Set(authorRows.map((a) => a.id))];
  const readCounts = new Map<number, number>();
  for (const chunk of chunks(authorIds, 500)) {
    const rows = await db
      .select({ authorId: schema.paperAuthors.authorId, n: count() })
      .from(schema.paperAuthors)
      .innerJoin(schema.papers, eq(schema.papers.id, schema.paperAuthors.paperId))
      .where(and(inArray(schema.paperAuthors.authorId, chunk), eq(schema.papers.status, "read")))
      .groupBy(schema.paperAuthors.authorId);
    for (const r of rows) readCounts.set(r.authorId, r.n);
  }

  const byPaper = new Map<string, typeof authorRows>();
  for (const a of authorRows) byPaper.set(a.paperId, [...(byPaper.get(a.paperId) ?? []), a]);

  const feed = papers.map((p) => {
    const isRead = p.status === "read";
    const authors = (byPaper.get(p.id) ?? []).map(({ id, name, flagged }) => ({
      id,
      name,
      flagged,
      // Don't count this paper itself toward "you've read this author".
      readCount: (readCounts.get(id) ?? 0) - (isRead ? 1 : 0),
    }));
    return { ...p, authors, ...scorePaper(p, authors, keywords) };
  });

  feed.sort((a, b) => b.score - a.score || b.publishedAt.getTime() - a.publishedAt.getTime());
  return { papers: feed, keywords };
}

export async function getViewCounts(): Promise<Record<View, number>> {
  const scope = await subfieldFilter();
  const [[n], [s], [r], [a]] = await Promise.all(
    VIEWS.map((v) => db.select({ n: count() }).from(schema.papers).where(and(filters[v], scope))),
  );
  return { new: n.n, starred: s.n, read: r.n, all: a.n };
}

function chunks<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
