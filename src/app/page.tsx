import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { getFeed, getViewCounts, VIEWS, type View } from "@/lib/feed";
import { addInterest, removeInterest } from "./actions";
import { FetchButton } from "./fetch-button";
import { PaperCard } from "./paper-card";

const VIEW_LABELS: Record<View, string> = { new: "To read", starred: "Starred", read: "Read", all: "All" };

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Paper Organizer</h1>
          <p className="mt-1 text-sm text-zinc-500">Today&apos;s arXiv, ranked by what you care about.</p>
        </div>
        <FetchButton />
      </header>

      <Suspense fallback={<div className="h-10" />}>
        <Interests />
      </Suspense>

      <Suspense fallback={<p className="text-sm text-zinc-500">Loading papers…</p>}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Interests() {
  await connection();
  const rows = await db.select().from(schema.interests).orderBy(asc(schema.interests.kind), asc(schema.interests.value));
  const categories = rows.filter((r) => r.kind === "category");
  const keywords = rows.filter((r) => r.kind === "keyword");

  return (
    <details
      className="group rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/50"
      open={categories.length === 0}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
        <span>
          <span className="font-medium">Your interests</span>
          <span className="ml-2 text-zinc-500">
            {categories.length} categor{categories.length === 1 ? "y" : "ies"} · {keywords.length} keyword
            {keywords.length === 1 ? "" : "s"}
          </span>
        </span>
        <span className="text-zinc-400 group-open:rotate-180">▾</span>
      </summary>

      <div className="mt-4 space-y-4 text-sm">
        <InterestGroup
          title="Categories"
          hint="Which arXiv listings to pull from, e.g. astro-ph.SR, cs.LG"
          items={categories}
        />
        <InterestGroup
          title="Keywords"
          hint="Papers mentioning these are ranked higher and highlighted"
          items={keywords}
        />
        <form action={addInterest} className="flex gap-2">
          <select name="kind" className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900">
            <option value="keyword">keyword</option>
            <option value="category">category</option>
          </select>
          <input
            name="value"
            required
            placeholder="e.g. stellar flares, or astro-ph.SR"
            className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
            Add
          </button>
        </form>
      </div>
    </details>
  );
}

function InterestGroup({ title, hint, items }: { title: string; hint: string; items: schema.Interest[] }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((i) => (
          <li key={i.id} className="flex items-center rounded-full border border-zinc-300 bg-white py-0.5 pl-3 pr-1 dark:border-zinc-700 dark:bg-zinc-900">
            {i.value}
            <form action={removeInterest.bind(null, i.id)}>
              <button className="ml-1 rounded-full px-1.5 text-zinc-400 hover:text-red-500" aria-label={`Remove ${i.value}`}>
                ×
              </button>
            </form>
          </li>
        ))}
        {items.length === 0 && <li className="text-zinc-400">{hint}</li>}
      </ul>
    </div>
  );
}

async function Feed({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const raw = (await searchParams).view;
  const view: View = VIEWS.includes(raw as View) ? (raw as View) : "new";
  const [{ papers, keywords }, counts] = await Promise.all([getFeed(view), getViewCounts()]);

  const recommended = view === "new" ? papers.filter((p) => p.score > 0) : [];
  const rest = view === "new" ? papers.filter((p) => p.score === 0) : papers;

  return (
    <div className="space-y-6">
      <nav className="flex gap-1 border-b border-zinc-200 text-sm dark:border-zinc-800">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={v === "new" ? "/" : `/?view=${v}`}
            className={`-mb-px border-b-2 px-3 py-2 ${
              v === view
                ? "border-zinc-900 font-medium text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            {VIEW_LABELS[v]} <span className="text-zinc-400">{counts[v]}</span>
          </Link>
        ))}
      </nav>

      {papers.length === 0 && <EmptyState view={view} total={counts.all} />}

      {recommended.length > 0 && (
        <Section title="Recommended for you" subtitle="Matched your keywords or authors you know">
          {recommended.map((p) => (
            <PaperCard key={p.id} paper={p} keywords={keywords} />
          ))}
        </Section>
      )}

      {rest.length > 0 && (
        <Section
          title={view === "new" ? (recommended.length ? "Everything else in your categories" : "New in your categories") : VIEW_LABELS[view]}
          subtitle={view === "new" && keywords.length === 0 ? "Add keywords to get recommendations" : undefined}
        >
          {rest.map((p) => (
            <PaperCard key={p.id} paper={p} keywords={keywords} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        {subtitle && <p className="text-xs text-zinc-500">{subtitle}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function EmptyState({ view, total }: { view: View; total: number }) {
  const message =
    total === 0
      ? "No papers yet. Add an arXiv category above, then click “Fetch today’s papers”."
      : view === "new"
        ? "You're all caught up. 🎉"
        : view === "starred"
          ? "No starred papers yet. Click ☆ on a paper to save it here."
          : "Nothing here yet.";
  return <p className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">{message}</p>;
}
