import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/session";
import { setPaperStatus, toggleStar } from "../../actions";
import { Reader } from "./reader";

export default function PaperPage(props: PageProps<"/papers/[id]">) {
  return (
    <main className="flex h-screen flex-col">
      <Suspense fallback={<p className="p-8 text-sm text-zinc-500">Loading paper…</p>}>
        <PaperReader {...props} />
      </Suspense>
    </main>
  );
}

async function PaperReader({ params, searchParams }: PageProps<"/papers/[id]">) {
  const user = await requireUser();
  const id = decodeURIComponent((await params).id);
  const a = Number((await searchParams).a);

  const [paper] = await db.select().from(schema.papers).where(eq(schema.papers.id, id));
  if (!paper) notFound();

  const mine = and(eq(schema.annotations.userId, user.id), eq(schema.annotations.paperId, id));
  const [authorRows, annotationRows, [note], [state]] = await Promise.all([
    db
      .select({ name: schema.authors.name })
      .from(schema.paperAuthors)
      .innerJoin(schema.authors, eq(schema.authors.id, schema.paperAuthors.authorId))
      .where(eq(schema.paperAuthors.paperId, id))
      .orderBy(asc(schema.paperAuthors.position)),
    db.select().from(schema.annotations).where(mine),
    db
      .select({ body: schema.notes.body })
      .from(schema.notes)
      .where(and(eq(schema.notes.userId, user.id), eq(schema.notes.paperId, id)))
      .limit(1),
    db
      .select()
      .from(schema.userPapers)
      .where(and(eq(schema.userPapers.userId, user.id), eq(schema.userPapers.paperId, id))),
  ]);

  const isRead = state?.status === "read";
  const authorNames = authorRows.map((r) => r.name);

  return (
    <>
      <header className="flex items-start gap-4 border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
        <Link href="/" className="mt-0.5 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          ← Feed
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold" title={paper.title}>
            {paper.title}
          </h1>
          <p className="truncate text-xs text-zinc-500">
            {authorNames.slice(0, 6).join(", ")}
            {authorNames.length > 6 && ` +${authorNames.length - 6} more`} · {paper.id} · {paper.primaryCategory}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs">
          <a href={paper.absUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline dark:text-blue-400">
            arXiv
          </a>
          <form action={toggleStar.bind(null, paper.id)}>
            <button className={`text-lg leading-none ${state?.starred ? "text-amber-500" : "text-zinc-300 hover:text-amber-400 dark:text-zinc-600"}`} aria-label={state?.starred ? "Unstar" : "Star"}>
              {state?.starred ? "★" : "☆"}
            </button>
          </form>
          <form action={setPaperStatus.bind(null, paper.id, isRead ? "new" : "read")}>
            <button
              className={`rounded-md px-2.5 py-1 font-medium ${
                isRead
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                  : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              }`}
            >
              {isRead ? "✓ Read" : "Mark read"}
            </button>
          </form>
        </div>
      </header>

      <Reader
        paperId={paper.id}
        pdfUrl={`/api/papers/${encodeURIComponent(paper.id)}/pdf`}
        initialAnnotations={annotationRows}
        initialNote={note?.body ?? ""}
        initialActiveId={Number.isInteger(a) && annotationRows.some((r) => r.id === a) ? a : null}
      />
    </>
  );
}
