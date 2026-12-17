import { Suspense } from "react";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getFeed, getViewCounts, VIEWS, type View } from "@/lib/feed";
import { addKeyword, removeInterest, toggleCategory } from "./actions";
import { ASTRO_CATEGORIES } from "@/lib/astro";
import { requireUser } from "@/lib/session";
import { getCachedInsights } from "@/lib/insights";
import { getLocalDigests } from "@/lib/digests";
import { getSettings } from "@/lib/settings";
import { AppearanceSync } from "./appearance";
import { signOut } from "./login/actions";
import { FetchButton } from "./fetch-button";
import { PaperCard } from "./paper-card";

const VIEW_LABELS: Record<View, string> = { new: "Inbox", queue: "To read", starred: "Starred", read: "Read", all: "All" };
const VIEW_HINTS: Record<View, string> = {
  new: "Everything you haven't read or skipped yet, in your subfields",
  queue: "Papers you've added with “+ To read”",
  starred: "Papers you starred",
  read: "Papers you've marked read",
  all: "Every fetched paper in your subfields",
};
const TOP_N = 5;

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-5 py-10">
      <Suspense fallback={<div className="h-5" />}>
        <UserBar />
      </Suspense>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Paper Organizer</h1>
          <p className="mt-1 text-sm text-muted">Today&apos;s astro-ph, ranked by what you care about.</p>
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

async function UserBar() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return (
    <div className="-mt-4 flex items-center justify-end gap-3 text-xs text-muted">
      <AppearanceSync settings={settings} />
      <Link href="/annotations" className="hover:text-fg hover:underline">
        My annotations
      </Link>
      <Link href="/settings" className="hover:text-fg hover:underline">
        Settings
      </Link>
      <span className="text-faint">|</span>
      <span>{user.name || user.email}</span>
      <form action={signOut}>
        <button className="hover:text-fg hover:underline">Sign out</button>
      </form>
    </div>
  );
}

async function Interests() {
  const user = await requireUser();
  const rows = await db
    .select()
    .from(schema.interests)
    .where(eq(schema.interests.userId, user.id))
    .orderBy(asc(schema.interests.value));
  const selected = new Set(rows.filter((r) => r.kind === "category").map((r) => r.value));
  const keywords = rows.filter((r) => r.kind === "keyword");
  const scope =
    selected.size === 0
      ? "all of astro-ph"
      : ASTRO_CATEGORIES.filter((c) => selected.has(c.code)).map((c) => c.code.replace("astro-ph.", "")).join(", ");

  return (
    <details
      className="group rounded-xl border border-line bg-panel px-4 py-3"
      open={keywords.length === 0}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
        <span>
          <span className="font-medium">Your interests</span>
          <span className="ml-2 text-muted">
            {scope} ·{" "}
            {keywords.length === 0 ? (
              "no keywords yet"
            ) : (
              <>
                {keywords.length === 1 ? "keyword" : "keywords"}:{" "}
                <span className="text-fg-2">{keywords.map((k) => k.value).join(", ")}</span>
              </>
            )}
          </span>
        </span>
        <span className="text-zinc-400 group-open:rotate-180">▾</span>
      </summary>

      <div className="mt-4 space-y-4 text-sm">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            astro-ph subfields{" "}
            <span className="font-normal normal-case tracking-normal text-zinc-400">
              {selected.size === 0 ? "· none selected, so fetching all of astro-ph" : "· fetching only these"}
            </span>
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {ASTRO_CATEGORIES.map((c) => {
              const on = selected.has(c.code);
              return (
                <li key={c.code}>
                  <form action={toggleCategory.bind(null, c.code)}>
                    <button
                      aria-pressed={on}
                      className={`rounded-full border px-3 py-0.5 ${
                        on
                          ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                          : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      }`}
                      title={c.code}
                    >
                      <span className="font-mono text-xs opacity-60">{c.code.replace("astro-ph.", "")}</span> {c.label}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Keywords{" "}
            <span className="font-normal normal-case tracking-normal text-zinc-400">
              · papers mentioning these are ranked higher and highlighted
            </span>
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {keywords.map((i) => (
              <li key={i.id} className="flex items-center rounded-full border border-zinc-300 bg-white py-0.5 pl-3 pr-1 dark:border-zinc-700 dark:bg-zinc-900">
                {i.value}
                <form action={removeInterest.bind(null, i.id)}>
                  <button className="ml-1 rounded-full px-1.5 text-zinc-400 hover:text-red-500" aria-label={`Remove ${i.value}`}>
                    ×
                  </button>
                </form>
              </li>
            ))}
            {keywords.length === 0 && <li className="text-zinc-400">None yet. Add a few below to get recommendations.</li>}
          </ul>
          <form action={addKeyword} className="mt-2 flex gap-2">
            <input
              name="value"
              required
              placeholder="e.g. stellar flares, M dwarfs, JWST"
              className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <button className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
              Add
            </button>
          </form>
        </div>
      </div>
    </details>
  );
}

async function Feed({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  const raw = params.view;
  const showAll = params.show === "all";
  const view: View = VIEWS.includes(raw as View) ? (raw as View) : "new";
  const user = await requireUser();
  const [{ papers, keywords }, counts] = await Promise.all([getFeed(user.id, view), getViewCounts(user.id)]);

  const isInbox = view === "new";
  const matches = isInbox ? papers.filter((p) => p.score > 0) : [];
  const top = matches.slice(0, TOP_N);
  const moreMatches = matches.slice(TOP_N);
  const rest = isInbox ? papers.filter((p) => p.score === 0) : papers;
  const REST_LIMIT = 100;
  const visibleRest = showAll ? rest : rest.slice(0, REST_LIMIT);
  const onScreen = [...matches, ...visibleRest];
  // Already-generated figures/digests render immediately; the rest load as you scroll.
  const [insights, digests] = await Promise.all([getCachedInsights(onScreen.map((p) => p.id)), getLocalDigests(onScreen)]);
  // Figures load automatically for matches and for lists you built; on demand for the rest of the inbox.
  const card = (p: (typeof papers)[number], opts: { rank?: number; autoFigures?: boolean } = {}) => (
    <PaperCard key={p.id} paper={p} keywords={keywords} insights={insights.get(p.id)} local={digests.get(p.id)!} {...opts} />
  );

  return (
    <div className="space-y-6">
      <nav className="flex gap-1 border-b border-line text-sm">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={v === "new" ? "/" : `/?view=${v}`}
            title={VIEW_HINTS[v]}
            className={`-mb-px border-b-2 px-3 py-2 ${
              v === view ? "border-accent-solid font-medium text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {VIEW_LABELS[v]} <span className="text-faint">{counts[v]}</span>
          </Link>
        ))}
      </nav>
      <p className="-mt-3 text-xs text-muted">{VIEW_HINTS[view]}.</p>

      {papers.length === 0 && <EmptyState view={view} total={counts.all} />}

      {top.length > 0 && (
        <Section title={`Top ${top.length} for you`} subtitle="Highest relevance to your keywords and the authors you know">
          {top.map((p, i) => card(p, { rank: i + 1, autoFigures: true }))}
        </Section>
      )}

      {moreMatches.length > 0 && (
        <Section title="More matches" subtitle={`${moreMatches.length} more papers matched your interests`}>
          {moreMatches.map((p) => card(p, { autoFigures: true }))}
        </Section>
      )}

      {rest.length > 0 && (
        <Section
          title={isInbox ? (matches.length ? "Everything else" : "New in astro-ph") : VIEW_LABELS[view]}
          subtitle={isInbox && keywords.length === 0 ? "Add keywords to get a Top 5" : undefined}
        >
          {visibleRest.map((p) => card(p, { autoFigures: !isInbox }))}
          {visibleRest.length < rest.length && (
            <Link
              href={`/?${new URLSearchParams({ ...(view !== "new" && { view }), show: "all" })}`}
              className="block rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg"
            >
              Show all {rest.length} papers
            </Link>
          )}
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
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function EmptyState({ view, total }: { view: View; total: number }) {
  const message =
    total === 0
      ? "No papers yet. Click “Fetch papers” to pull the latest astro-ph listings."
      : view === "new"
        ? "You're all caught up."
        : view === "queue"
          ? "Your To read list is empty. Click “+ To read” on any paper to save it here."
          : view === "starred"
          ? "No starred papers yet. Click ☆ on a paper to save it here."
          : "Nothing here yet.";
  return <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">{message}</p>;
}
