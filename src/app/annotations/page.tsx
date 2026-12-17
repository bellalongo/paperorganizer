import { Suspense } from "react";
import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { hl } from "@/lib/palettes";
import { AppearanceSync } from "../appearance";
import { CommentIcon, StickyIcon } from "../icons";
import { MathText } from "../math-text";

export const metadata = { title: "My annotations · Paper Organizer" };

const SORTS = {
  recent: "Recently annotated",
  title: "Paper title (A–Z)",
  published: "Newest paper",
  count: "Most annotations",
} as const;
type Sort = keyof typeof SORTS;

export default function AnnotationsPage({ searchParams }: PageProps<"/annotations">) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header>
        <Link href="/" className="text-sm text-muted hover:text-fg">
          ← Feed
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">My annotations</h1>
        <p className="mt-1 text-sm text-muted">Your highlights, comments, sticky notes, and notes, grouped by paper.</p>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <AnnotatedPapers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AnnotatedPapers({ searchParams }: { searchParams: PageProps<"/annotations">["searchParams"] }) {
  const raw = (await searchParams).sort;
  const sort: Sort = typeof raw === "string" && raw in SORTS ? (raw as Sort) : "recent";
  const user = await requireUser();
  const [annotations, notes, settings] = await Promise.all([
    db.select().from(schema.annotations).where(eq(schema.annotations.userId, user.id)),
    db.select().from(schema.notes).where(eq(schema.notes.userId, user.id)),
    getSettings(user.id),
  ]);

  const noteByPaper = new Map(notes.filter((n) => n.body.trim()).map((n) => [n.paperId, n]));
  const paperIds = [...new Set([...annotations.map((a) => a.paperId), ...noteByPaper.keys()])];
  if (paperIds.length === 0) {
    return (
      <>
        <AppearanceSync settings={settings} />
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Nothing yet. Open a paper from your feed and select text to highlight or comment on it.
        </p>
      </>
    );
  }

  const papers = await db.select().from(schema.papers).where(inArray(schema.papers.id, paperIds));
  const byPaper = new Map<string, typeof annotations>();
  for (const a of annotations) byPaper.set(a.paperId, [...(byPaper.get(a.paperId) ?? []), a]);
  // Within a paper: reading order (page, then position on the page).
  for (const list of byPaper.values()) list.sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0));

  const lastTouched = (id: string) =>
    Math.max(...(byPaper.get(id) ?? []).map((a) => a.updatedAt.getTime()), noteByPaper.get(id)?.updatedAt.getTime() ?? 0);
  const count = (id: string) => byPaper.get(id)?.length ?? 0;
  const compare: Record<Sort, (a: schema.Paper, b: schema.Paper) => number> = {
    recent: (a, b) => lastTouched(b.id) - lastTouched(a.id),
    title: (a, b) => a.title.localeCompare(b.title),
    published: (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
    count: (a, b) => count(b.id) - count(a.id) || lastTouched(b.id) - lastTouched(a.id),
  };
  papers.sort(compare[sort]);

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted">
          {papers.length} paper{papers.length === 1 ? "" : "s"} · {annotations.length} annotation{annotations.length === 1 ? "" : "s"}
        </p>
        <nav className="flex flex-wrap items-center gap-1 text-xs">
          <span className="mr-1 text-muted">Sort by</span>
          {(Object.keys(SORTS) as Sort[]).map((s) => (
            <Link
              key={s}
              href={s === "recent" ? "/annotations" : `/annotations?sort=${s}`}
              className={`rounded-full px-2.5 py-1 ${s === sort ? "bg-accent-solid text-on-accent" : "bg-chip text-fg-2 hover:bg-line"}`}
            >
              {SORTS[s]}
            </Link>
          ))}
        </nav>
      </div>

      {/* Index: jump to a paper */}
      <ol className="space-y-1 rounded-xl border border-line bg-panel p-4 text-sm">
        {papers.map((p, i) => (
          <li key={p.id} className="flex gap-2">
            <span className="w-5 shrink-0 text-right tabular-nums text-faint">{i + 1}.</span>
            <a href={`#paper-${p.id}`} className="line-clamp-1 flex-1 hover:underline">
              <MathText text={p.title} />
            </a>
            <span className="shrink-0 text-xs text-muted">
              {count(p.id) > 0 ? count(p.id) : ""}
              {noteByPaper.has(p.id) ? (count(p.id) ? " + notes" : "notes") : ""}
            </span>
          </li>
        ))}
      </ol>

      <ul className="space-y-6">
        {papers.map((p) => {
          const items = byPaper.get(p.id) ?? [];
          const note = noteByPaper.get(p.id);
          const highlights = items.filter((i) => i.kind === "highlight");
          const stickies = items.length - highlights.length;
          const comments = highlights.filter((i) => i.comment).length;
          return (
            <li key={p.id} id={`paper-${p.id}`} className="scroll-mt-6 rounded-xl border border-line bg-surface p-5 shadow-sm">
              <Link href={`/papers/${encodeURIComponent(p.id)}`} className="font-semibold leading-snug hover:underline">
                <MathText text={p.title} />
              </Link>
              <p className="mt-0.5 text-xs text-muted">
                {p.id} · {highlights.length} highlight{highlights.length === 1 ? "" : "s"}
                {comments > 0 && ` · ${comments} comment${comments === 1 ? "" : "s"}`}
                {stickies > 0 && ` · ${stickies} sticky note${stickies === 1 ? "" : "s"}`}
              </p>

              {note && (
                <div className="mt-3 whitespace-pre-wrap rounded-lg bg-panel p-3 text-sm">
                  <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-faint">Notes</span>
                  {note.body}
                </div>
              )}

              {items.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {items.map((a) => (
                    <li key={a.id} className="border-l-4 pl-3 text-sm" style={{ borderLeftColor: hl(a.color) }}>
                      <Link href={`/papers/${encodeURIComponent(p.id)}?a=${a.id}`} className="block hover:opacity-80">
                        {a.kind === "sticky" ? (
                          <span className="flex items-center gap-1.5 text-xs text-muted">
                            <StickyIcon className="h-3.5 w-3.5" fill={hl(a.color)} /> Sticky note
                          </span>
                        ) : (
                          <span className="italic text-fg-2">“{a.quote}”</span>
                        )}
                        <span className="ml-2 text-xs text-faint">p. {a.page}</span>
                      </Link>
                      {a.comment && (
                        <p className="mt-1 flex gap-1.5 whitespace-pre-wrap text-fg">
                          {a.kind === "highlight" && <CommentIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" fill={hl(a.color, 0.6)} />}
                          <span>{a.comment}</span>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
