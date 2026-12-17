import { Suspense } from "react";
import { connection } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { addInterest, removeInterest } from "./actions";
import { FetchButton } from "./fetch-button";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl p-8 space-y-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Paper Organizer</h1>
        <FetchButton />
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading interests…</p>}>
        <Interests />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading papers…</p>}>
        <PaperList />
      </Suspense>
    </main>
  );
}

async function Interests() {
  await connection();
  const rows = await db.select().from(schema.interests).orderBy(asc(schema.interests.kind));

  return (
    <section className="space-y-3">
      <h2 className="font-medium">Interests</h2>
      <ul className="flex flex-wrap gap-2">
        {rows.map((i) => (
          <li key={i.id} className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
            <span className="text-zinc-500">{i.kind}:</span> {i.value}
            <form action={removeInterest.bind(null, i.id)}>
              <button className="ml-1 text-zinc-400 hover:text-red-500" aria-label={`Remove ${i.value}`}>
                ×
              </button>
            </form>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="text-sm text-zinc-500">Add an arXiv category (e.g. astro-ph.SR) to start.</li>
        )}
      </ul>
      <form action={addInterest} className="flex gap-2 text-sm">
        <select name="kind" className="rounded border px-2 py-1">
          <option value="category">category</option>
          <option value="keyword">keyword</option>
        </select>
        <input name="value" placeholder="cs.LG or 'diffusion'" className="flex-1 rounded border px-2 py-1" />
        <button className="rounded bg-zinc-900 px-3 py-1 text-white dark:bg-zinc-100 dark:text-zinc-900">Add</button>
      </form>
    </section>
  );
}

async function PaperList() {
  await connection();
  const papers = await db
    .select()
    .from(schema.papers)
    .orderBy(desc(schema.papers.publishedAt))
    .limit(100);

  const links = papers.length
    ? await db
        .select({
          paperId: schema.paperAuthors.paperId,
          position: schema.paperAuthors.position,
          name: schema.authors.name,
          flagged: schema.authors.flagged,
        })
        .from(schema.paperAuthors)
        .innerJoin(schema.authors, eq(schema.authors.id, schema.paperAuthors.authorId))
        .where(inArray(schema.paperAuthors.paperId, papers.map((p) => p.id)))
        .orderBy(asc(schema.paperAuthors.position))
    : [];

  if (papers.length === 0) {
    return <p className="text-sm text-zinc-500">No papers yet. Add a category, then fetch today&apos;s papers.</p>;
  }

  return (
    <section className="space-y-4">
      <h2 className="font-medium">Papers ({papers.length})</h2>
      <ul className="space-y-4">
        {papers.map((p) => (
          <li key={p.id} className="rounded-lg border p-4 space-y-1">
            <a href={p.absUrl} target="_blank" rel="noreferrer" className="font-medium hover:underline">
              {p.title}
            </a>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {links
                .filter((l) => l.paperId === p.id)
                .map((l, i) => (
                  <span key={i} className={l.flagged ? "font-semibold text-amber-600" : undefined}>
                    {i > 0 && ", "}
                    {l.name}
                  </span>
                ))}
            </p>
            <p className="text-xs text-zinc-500">
              {p.id} · {p.primaryCategory} · {p.publishedAt.toLocaleDateString()} · {p.status}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
