import { Suspense } from "react";
import Link from "next/link";
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/session";
import { HIGHLIGHT_STYLES } from "../papers/[id]/highlight-colors";

export const metadata = { title: "My annotations · Paper Organizer" };

export default function AnnotationsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header className="flex items-end justify-between">
        <div>
          <Link href="/" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            ← Feed
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">My annotations</h1>
          <p className="mt-1 text-sm text-zinc-500">Every paper you&apos;ve highlighted, commented on, or taken notes on.</p>
        </div>
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <AnnotatedPapers />
      </Suspense>
    </main>
  );
}

async function AnnotatedPapers() {
  const user = await requireUser();
  const [annotations, notes] = await Promise.all([
    db
      .select()
      .from(schema.annotations)
      .where(eq(schema.annotations.userId, user.id))
      .orderBy(asc(schema.annotations.page)),
    db.select().from(schema.notes).where(eq(schema.notes.userId, user.id)),
  ]);

  const noteByPaper = new Map(notes.filter((n) => n.body.trim()).map((n) => [n.paperId, n]));
  const paperIds = [...new Set([...annotations.map((a) => a.paperId), ...noteByPaper.keys()])];
  if (paperIds.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
        Nothing yet. Open a paper from your feed and select text to highlight or comment on it.
      </p>
    );
  }

  const papers = await db.select().from(schema.papers).where(inArray(schema.papers.id, paperIds));
  // Most recently worked-on papers first.
  const lastTouched = (id: string) =>
    Math.max(
      ...annotations.filter((a) => a.paperId === id).map((a) => a.updatedAt.getTime()),
      noteByPaper.get(id)?.updatedAt.getTime() ?? 0,
    );
  papers.sort((a, b) => lastTouched(b.id) - lastTouched(a.id));

  return (
    <ul className="space-y-6">
      {papers.map((p) => {
        const items = annotations.filter((a) => a.paperId === p.id);
        const note = noteByPaper.get(p.id);
        return (
          <li key={p.id} className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <Link href={`/papers/${encodeURIComponent(p.id)}`} className="font-semibold leading-snug hover:underline">
              {p.title}
            </Link>
            <p className="mt-0.5 text-xs text-zinc-500">
              {p.id} · {items.length} highlight{items.length === 1 ? "" : "s"}
              {items.some((i) => i.comment) && ` · ${items.filter((i) => i.comment).length} with comments`}
            </p>

            {note && (
              <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm whitespace-pre-wrap dark:bg-zinc-800/60">
                <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-400">Notes</span>
                {note.body}
              </div>
            )}

            {items.length > 0 && (
              <ul className="mt-3 space-y-2">
                {items.map((a) => (
                  <li key={a.id} className={`border-l-4 pl-3 text-sm ${HIGHLIGHT_STYLES[a.color].bar}`}>
                    <Link href={`/papers/${encodeURIComponent(p.id)}?a=${a.id}`} className="block hover:opacity-80">
                      <span className="italic text-zinc-700 dark:text-zinc-300">“{a.quote}”</span>
                      <span className="ml-2 text-xs text-zinc-400">p. {a.page}</span>
                    </Link>
                    {a.comment && <p className="mt-1 whitespace-pre-wrap text-zinc-900 dark:text-zinc-100">💬 {a.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
