import "server-only";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAstroCategory } from "./astro";
import { scorePaper, type Reason, type ScoredAuthor } from "./relevance";

/** new = Inbox (everything unread), queue = your "To read" list. */
export const VIEWS = ["new", "queue", "starred", "read", "all"] as const;
export type View = (typeof VIEWS)[number];

export type FeedPaper = schema.Paper & {
  status: "new" | "read" | "skipped";
  starred: boolean;
  queued: boolean;
  annotationCount: number;
  authors: ScoredAuthor[];
  score: number;
  /** 0–100 */
  relevance: number;
  reasons: Reason[];
};

const { papers, userPapers, userAuthors, paperAuthors, authors, interests, annotations } = schema;

// A paper with no user_papers row counts as "new" and unstarred.
const status = sql<"new" | "read" | "skipped">`coalesce(${userPapers.status}, 'new')`;
const starred = sql<boolean>`coalesce(${userPapers.starred}, 0)`.mapWith(Boolean);
const queuedAt = sql<number | null>`${userPapers.queuedAt}`;

const filters: Record<View, SQL | undefined> = {
  new: sql`${status} = 'new'`,
  queue: sql`${userPapers.queuedAt} is not null`,
  starred: sql`${starred} = 1`,
  read: sql`${status} = 'read'`,
  all: undefined,
};

/** Left join that attaches this user's state to each paper. */
const withUserState = (userId: string) =>
  and(eq(userPapers.paperId, papers.id), eq(userPapers.userId, userId));

export async function getInterests(userId: string) {
  const rows = await db
    .select({ kind: interests.kind, value: interests.value })
    .from(interests)
    .where(eq(interests.userId, userId));
  return {
    keywords: rows.filter((r) => r.kind === "keyword").map((r) => r.value),
    categories: rows.filter((r) => r.kind === "category").map((r) => r.value).filter(isAstroCategory),
  };
}

/** Only papers in the selected astro-ph subfields (primary or cross-listed). No selection = everything. */
function subfieldFilter(categories: string[]): SQL | undefined {
  if (categories.length === 0) return undefined;
  return sql`exists (select 1 from json_each(${papers.categories}) where json_each.value in ${categories})`;
}

/** Inbox and All follow your subfields; lists you built yourself (To read, Starred, Read) show everything in them. */
const scoped = (view: View, categories: string[]) =>
  view === "new" || view === "all" ? subfieldFilter(categories) : undefined;

/** Papers for a view, with authors attached and ranked by relevance (then newest first). */
export async function getFeed(
  userId: string,
  view: View,
  limit = 2000,
): Promise<{ papers: FeedPaper[]; keywords: string[] }> {
  const { keywords, categories } = await getInterests(userId);

  const rows = await db
    .select({ paper: papers, status, starred, queuedAt })
    .from(papers)
    .leftJoin(userPapers, withUserState(userId))
    .where(and(filters[view], scoped(view, categories)))
    .orderBy(desc(papers.publishedAt))
    .limit(limit);
  if (rows.length === 0) return { papers: [], keywords };

  const authorRows = await db
    .select({
      paperId: paperAuthors.paperId,
      id: authors.id,
      name: authors.name,
      flagged: sql<boolean>`coalesce(${userAuthors.flagged}, 0)`.mapWith(Boolean),
    })
    .from(paperAuthors)
    .innerJoin(authors, eq(authors.id, paperAuthors.authorId))
    .leftJoin(userAuthors, and(eq(userAuthors.authorId, authors.id), eq(userAuthors.userId, userId)))
    .where(inArray(paperAuthors.paperId, rows.map((r) => r.paper.id)))
    .orderBy(asc(paperAuthors.position));

  // How many papers this user has marked read, per author (only for authors on screen).
  const authorIds = [...new Set(authorRows.map((a) => a.id))];
  const readCounts = new Map<number, number>();
  for (const chunk of chunks(authorIds, 500)) {
    const counts = await db
      .select({ authorId: paperAuthors.authorId, n: count() })
      .from(paperAuthors)
      .innerJoin(userPapers, eq(userPapers.paperId, paperAuthors.paperId))
      .where(and(inArray(paperAuthors.authorId, chunk), eq(userPapers.userId, userId), eq(userPapers.status, "read")))
      .groupBy(paperAuthors.authorId);
    for (const c of counts) readCounts.set(c.authorId, c.n);
  }

  const annotationCounts = new Map(
    (
      await db
        .select({ paperId: annotations.paperId, n: count() })
        .from(annotations)
        .where(eq(annotations.userId, userId))
        .groupBy(annotations.paperId)
    ).map((r) => [r.paperId, r.n]),
  );

  const byPaper = new Map<string, typeof authorRows>();
  for (const a of authorRows) byPaper.set(a.paperId, [...(byPaper.get(a.paperId) ?? []), a]);

  const feed = rows.map(({ paper, status, starred, queuedAt }) => {
    const isRead = status === "read";
    const list = (byPaper.get(paper.id) ?? []).map(({ id, name, flagged }) => ({
      id,
      name,
      flagged,
      // Don't count this paper itself toward "you've read this author".
      readCount: (readCounts.get(id) ?? 0) - (isRead ? 1 : 0),
    }));
    return {
      ...paper,
      status,
      starred,
      queued: queuedAt != null,
      queuedAt: queuedAt ?? 0,
      annotationCount: annotationCounts.get(paper.id) ?? 0,
      authors: list,
      ...scorePaper(paper, list, keywords),
    };
  });

  if (view === "queue") feed.sort((a, b) => b.queuedAt - a.queuedAt); // most recently added first
  else feed.sort((a, b) => b.score - a.score || b.publishedAt.getTime() - a.publishedAt.getTime());
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- queuedAt was only needed for sorting
  return { papers: feed.map(({ queuedAt, ...p }) => p), keywords };
}

export async function getViewCounts(userId: string): Promise<Record<View, number>> {
  const { categories } = await getInterests(userId);
  const [[n], [q], [s], [r], [a]] = await Promise.all(
    VIEWS.map((v) =>
      db
        .select({ n: count() })
        .from(papers)
        .leftJoin(userPapers, withUserState(userId))
        .where(and(filters[v], scoped(v, categories))),
    ),
  );
  return { new: n.n, queue: q.n, starred: s.n, read: r.n, all: a.n };
}

function chunks<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
