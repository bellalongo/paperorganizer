import Link from "next/link";
import type { FeedPaper } from "@/lib/feed";
import type { LocalDigest } from "@/lib/local-digest";
import type { Reason } from "@/lib/relevance";
import type { PaperInsights as Insights } from "@/db/schema";
import { setPaperStatus, toggleQueue, toggleStar } from "./actions";
import { Highlight } from "./highlight";
import { PaperInsights } from "./paper-insights";
import { STATUS } from "./status";
import { MathText } from "./math-text";

const MAX_AUTHORS = 8;

export function PaperCard({
  paper,
  keywords,
  local,
  insights = null,
  autoFigures = false,
  rank,
}: {
  paper: FeedPaper;
  keywords: string[];
  local: LocalDigest;
  insights?: Insights | null;
  /** Load figures automatically when the card scrolls into view. */
  autoFigures?: boolean;
  /** Position in the Top 5, if it's one. */
  rank?: number;
}) {
  const shown = paper.authors.slice(0, MAX_AUTHORS);
  const hidden = paper.authors.slice(MAX_AUTHORS);
  const isRead = paper.status === "read";
  const href = `/papers/${encodeURIComponent(paper.id)}`;

  return (
    <article
      className={`rounded-3xl border bg-surface p-6 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.12)] transition hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgb(0_0_0/0.05),0_16px_32px_-12px_rgb(0_0_0/0.18)] ${
        rank ? "border-accent-solid/40 ring-1 ring-accent-solid/15" : "border-line"
      } ${paper.status === "skipped" ? "opacity-50" : ""}`}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-2">
            {(paper.relevance > 0 || rank) && <RelevanceRow paper={paper} rank={rank} />}

            <h3 className="text-[17px] font-semibold leading-snug">
              <Link href={href} className="hover:underline" title="Open reader">
                <MathText text={paper.title} renderText={(s) => <Highlight text={s} keywords={keywords} />} />
              </Link>
            </h3>

            <div className="text-sm leading-relaxed text-muted">
              {shown.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ", "}
                  <AuthorName author={a} />
                </span>
              ))}
              {hidden.length > 0 && <span className="text-faint"> +{hidden.length} more</span>}
            </div>
          </div>

          <PaperInsights paperId={paper.id} initial={insights} local={local} auto={autoFigures} />

          <details className="group text-sm">
            <summary className="cursor-pointer list-none text-muted hover:text-fg">
              <span className="group-open:hidden">Show abstract ▾</span>
              <span className="hidden group-open:inline">Hide abstract ▴</span>
            </summary>
            <p className="mt-2 leading-relaxed text-fg-2">
              <MathText text={paper.abstract} renderText={(s) => <Highlight text={s} keywords={keywords} />} />
            </p>
            {hidden.length > 0 && (
              <div className="mt-2 text-muted">
                Also by:{" "}
                {hidden.map((a, i) => (
                  <span key={a.id}>
                    {i > 0 && ", "}
                    <AuthorName author={a} />
                  </span>
                ))}
              </div>
            )}
          </details>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="font-mono">{paper.id}</span>
            {paper.categories.map((c) => (
              <span key={c} className={`rounded-full px-2 py-0.5 ${c === paper.primaryCategory ? "bg-line text-fg" : "bg-chip"}`}>
                {c}
              </span>
            ))}
            <span>{paper.publishedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
            <Link href={href} className="font-medium text-accent hover:underline">
              Read &amp; annotate
            </Link>
            <a href={paper.absUrl} target="_blank" rel="noreferrer" className="hover:underline">
              arXiv ↗
            </a>
            {paper.annotationCount > 0 && (
              <Link href={href} className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent hover:underline">
                {paper.annotationCount} annotation{paper.annotationCount === 1 ? "" : "s"}
              </Link>
            )}
          </div>
        </div>

        <div className="flex w-[6.5rem] shrink-0 flex-col items-stretch gap-1.5 text-center">
          <form action={toggleStar.bind(null, paper.id)} className="self-end">
            <button
              className={`text-xl leading-none ${paper.starred ? "text-amber-500" : "text-faint hover:text-amber-400"}`}
              aria-label={paper.starred ? "Unstar" : "Star"}
              title={paper.starred ? "Unstar" : "Star"}
            >
              {paper.starred ? "★" : "☆"}
            </button>
          </form>
          <form action={toggleQueue.bind(null, paper.id)}>
            <button
              className={`w-full rounded-full px-2 py-1 text-xs font-medium ${paper.queued ? STATUS.queuedOn : STATUS.queuedOff}`}
              title={paper.queued ? "Remove from your To read list" : "Add to your To read list"}
            >
              {paper.queued ? "✓ To read" : "+ To read"}
            </button>
          </form>
          <form action={setPaperStatus.bind(null, paper.id, isRead ? "new" : "read")}>
            <button
              className={`w-full rounded-full px-2 py-1 text-xs font-medium ${isRead ? STATUS.readOn : STATUS.off}`}
            >
              {isRead ? "✓ Read" : "Mark read"}
            </button>
          </form>
          <form action={setPaperStatus.bind(null, paper.id, paper.status === "skipped" ? "new" : "skipped")}>
            <button className="w-full px-2 py-1 text-xs text-faint hover:text-fg">
              {paper.status === "skipped" ? "Unskip" : "Skip"}
            </button>
          </form>
        </div>
      </div>
    </article>
  );
}

function AuthorName({ author }: { author: FeedPaper["authors"][number] }) {
  const style = author.flagged
    ? "font-semibold text-amber-700 dark:text-amber-400"
    : author.readCount > 0
      ? "font-medium text-fg underline decoration-dotted underline-offset-2"
      : "";
  const title = author.flagged
    ? "Flagged: someone you should recognize. Click for their author page."
    : author.readCount > 0
      ? `You've read ${author.readCount} paper${author.readCount > 1 ? "s" : ""} by them. Click for their author page.`
      : "Their papers, your notes on them, institution, and research areas";

  return (
    <Link href={`/authors/${author.id}`} className={`hover:text-accent hover:underline ${style}`} title={title}>
      {author.flagged && "★ "}
      {author.name}
    </Link>
  );
}

function reasonText(r: Reason) {
  if (r.kind === "keyword") return `${r.keyword}${r.inTitle ? " (in title)" : ""}`;
  if (r.kind === "flagged") return `★ ${r.name}`;
  return `read before: ${r.name}${r.count > 1 ? ` ×${r.count}` : ""}`;
}

function RelevanceRow({ paper, rank }: { paper: FeedPaper; rank?: number }) {
  const breakdown = [
    `Relevance ${paper.relevance}/100 (${paper.score} pts)`,
    ...paper.reasons.map((r) => `+${r.points}  ${reasonText(r)}`),
    "",
    "Keyword in title +3, in abstract +1, flagged author +5, author you've read +2.",
  ].join("\n");

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {rank && <span className="rounded-full bg-accent-solid px-2 py-0.5 font-semibold text-on-accent">#{rank}</span>}
      <span className="flex items-center gap-1.5 rounded-full bg-chip py-0.5 pl-2 pr-2.5 ring-1 ring-line" title={breakdown}>
        <span className="font-semibold text-fg">Relevance {paper.relevance}</span>
        <span className="h-1.5 w-12 overflow-hidden rounded-full bg-line" aria-hidden>
          <span
            className="block h-full rounded-full"
            // The theme's colormap, revealed up to the score, so higher relevance reaches further along it.
            style={{ width: `${paper.relevance}%`, background: "var(--ramp)", backgroundSize: `${(100 / Math.max(paper.relevance, 1)) * 100}% 100%` }}
          />
        </span>
      </span>
      {paper.reasons.map((r, i) => (
        <span
          key={i}
          className={`rounded-full px-2 py-0.5 ${
            r.kind === "keyword"
              ? "bg-yellow-100 text-yellow-900 dark:bg-yellow-500/20 dark:text-yellow-200"
              : r.kind === "flagged"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                : "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200"
          }`}
        >
          {reasonText(r)}
        </span>
      ))}
    </div>
  );
}
