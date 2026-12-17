import { Suspense } from "react";
import Link from "next/link";
import { getInterests } from "@/lib/feed";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { searchTerm } from "@/lib/term-search";
import { KIND_LABELS, TERM_KINDS, termHref, type TermKind } from "@/lib/terms";
import { addKeyword } from "../actions";
import { AppearanceSync } from "../appearance";
import { Highlight } from "../highlight";
import { MathText } from "../math-text";
import { BADGE_TONES, type BadgeTone } from "../status";

export const metadata = { title: "Papers by term · Paper Organizer" };

const SHOW = 60;

export default function TermsPage(props: PageProps<"/terms">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-5 py-10">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Feed
      </Link>
      <Suspense fallback={<p className="text-sm text-muted">Finding papers…</p>}>
        <Results {...props} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: PageProps<"/terms">) {
  const params = await searchParams;
  const q = String(params.q ?? "").trim();
  const kind: TermKind = TERM_KINDS.includes(params.kind as TermKind) ? (params.kind as TermKind) : "term";
  const all = params.show === "all";
  const user = await requireUser();
  const [settings, { hits, related }, { keywords }] = await Promise.all([
    getSettings(user.id),
    searchTerm(user.id, q, kind),
    getInterests(user.id),
  ]);
  const isKeyword = keywords.some((k) => k.toLowerCase() === q.toLowerCase());
  const shown = all ? hits : hits.slice(0, SHOW);
  const read = hits.filter((h) => h.status === "read").length;

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />

      <header className="space-y-4 rounded-3xl border border-line bg-surface p-6">
        <form action="/terms" className="flex gap-2">
          <input
            name="q"
            defaultValue={kind === "term" ? q : ""}
            placeholder="Search a term in your library, e.g. tidal disruption"
            className="flex-1 rounded-full border border-line bg-bg px-4 py-1.5 text-sm"
          />
          <button className="rounded-full bg-accent-solid px-4 py-1.5 text-sm font-medium text-on-accent hover:opacity-90">Search</button>
        </form>

        {q && (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">{KIND_LABELS[kind]}</p>
              <h1 className="text-3xl font-semibold tracking-tight">{q}</h1>
              <p className="mt-1 text-sm text-muted">
                {hits.length} paper{hits.length === 1 ? "" : "s"} in your library
                {hits.length > 0 && ` · ${read} read by you`}
                {kind !== "term" && " · detected from titles and abstracts"}
              </p>
            </div>
            {kind === "term" &&
              (isKeyword ? (
                <span className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent">✓ One of your keywords</span>
              ) : (
                <form action={addKeyword}>
                  <input type="hidden" name="value" value={q} />
                  <button
                    className="rounded-full border border-line px-4 py-1.5 text-sm hover:bg-chip"
                    title="Papers mentioning it will rank higher in your feed"
                  >
                    + Add to my keywords
                  </button>
                </form>
              ))}
          </div>
        )}

        {related.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-muted">Often appears with</span>
            {related.map((r) => (
              <Link
                key={r.term}
                href={termHref(r.term)}
                className="rounded-full bg-chip px-2.5 py-0.5 text-xs text-fg-2 ring-1 ring-line hover:bg-accent-soft hover:text-accent"
              >
                {r.term} <span className="text-faint">{r.count}</span>
              </Link>
            ))}
          </div>
        )}
      </header>

      {!q ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Type a term above, or click a key term, method, or software name on any paper.
        </p>
      ) : hits.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No papers in your library mention “{q}” yet. Fetch a wider date range to search more papers.
        </p>
      ) : (
        <ol className="space-y-3">
          {shown.map((h) => {
            const href = `/papers/${encodeURIComponent(h.id)}`;
            return (
              <li key={h.id} className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {h.why.map((w) => (
                    <span key={w} className="rounded-full bg-yellow-100 px-2 py-0.5 text-yellow-900 dark:bg-yellow-500/20 dark:text-yellow-200">
                      {w}
                    </span>
                  ))}
                  {h.status === "read" && <Badge tone="read">Read</Badge>}
                  {h.queued && <Badge tone="queued">To read</Badge>}
                  {h.starred && <Badge>★ Starred</Badge>}
                  <span className="text-faint">{h.publishedAt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}</span>
                </div>
                <h2 className="mt-2 font-semibold leading-snug">
                  <Link href={href} className="hover:underline">
                    <MathText text={h.title} renderText={(s) => (kind === "term" ? <Highlight text={s} keywords={[q]} /> : s)} />
                  </Link>
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {h.authors.map((a, i) => (
                    <span key={a.id}>
                      {i > 0 && ", "}
                      <Link href={`/authors/${a.id}`} className="hover:text-accent hover:underline">
                        {a.name}
                      </Link>
                    </span>
                  ))}
                  {h.authorCount > h.authors.length && <span className="text-faint"> +{h.authorCount - h.authors.length} more</span>}
                </p>
                {h.snippet && (
                  <p className="mt-2 text-sm leading-relaxed text-fg-2">
                    <MathText text={h.snippet} renderText={(s) => <Highlight text={s} keywords={[q]} />} />
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1">
                  {h.digest.keywords.map((k) => (
                    <Link
                      key={k}
                      href={termHref(k)}
                      className={`rounded-full px-2.5 py-0.5 text-xs ring-1 ${
                        k.toLowerCase() === q.toLowerCase()
                          ? "bg-accent-soft text-accent ring-accent-solid/40"
                          : "bg-chip text-fg-2 ring-line hover:bg-accent-soft hover:text-accent"
                      }`}
                    >
                      {k}
                    </Link>
                  ))}
                </div>
              </li>
            );
          })}
          {shown.length < hits.length && (
            <li>
              <Link
                href={`/terms?${new URLSearchParams({ q, ...(kind !== "term" && { kind }), show: "all" })}`}
                className="block rounded-3xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg"
              >
                Show all {hits.length} papers
              </Link>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return <span className={`rounded-full px-2 py-0.5 font-medium ${BADGE_TONES[tone]}`}>{children}</span>;
}
