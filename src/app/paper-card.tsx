import Link from "next/link";
import type { FeedPaper } from "@/lib/feed";
import type { Reason } from "@/lib/relevance";
import { setPaperStatus, toggleAuthorFlag, toggleStar } from "./actions";
import type { PaperInsights as Insights } from "@/db/schema";
import { Highlight } from "./highlight";
import { PaperInsights } from "./paper-insights";

const MAX_AUTHORS = 8;

export function PaperCard({
  paper,
  keywords,
  insights = null,
  recommended = false,
}: {
  paper: FeedPaper;
  keywords: string[];
  insights?: Insights | null;
  /** Recommended papers load figures + AI digest automatically. */
  recommended?: boolean;
}) {
  const shown = paper.authors.slice(0, MAX_AUTHORS);
  const hidden = paper.authors.slice(MAX_AUTHORS);
  const isRead = paper.status === "read";

  return (
    <article
      className={`rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition dark:border-zinc-800 dark:bg-zinc-900 ${
        paper.status === "skipped" ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          {paper.reasons.length > 0 && <Reasons reasons={paper.reasons} score={paper.score} />}

          <h3 className="text-[17px] font-semibold leading-snug">
            <Link href={`/papers/${encodeURIComponent(paper.id)}`} className="hover:underline" title="Open reader">
              <Highlight text={paper.title} keywords={keywords} />
            </Link>
          </h3>

          <div className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {shown.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ", "}
                <AuthorName author={a} />
              </span>
            ))}
            {hidden.length > 0 && <span className="text-zinc-400"> +{hidden.length} more</span>}
          </div>

          <PaperInsights paperId={paper.id} initial={insights} auto={recommended} />

          <details className="group text-sm">
            <summary className="cursor-pointer list-none text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
              <span className="group-open:hidden">Show abstract ▾</span>
              <span className="hidden group-open:inline">Hide abstract ▴</span>
            </summary>
            <p className="mt-2 leading-relaxed text-zinc-700 dark:text-zinc-300">
              <Highlight text={paper.abstract} keywords={keywords} />
            </p>
            {hidden.length > 0 && (
              <div className="mt-2 text-zinc-500">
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

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-zinc-500">
            <span className="font-mono">{paper.id}</span>
            {paper.categories.map((c) => (
              <span
                key={c}
                className={`rounded px-1.5 py-0.5 ${
                  c === paper.primaryCategory
                    ? "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100"
                    : "bg-zinc-100 dark:bg-zinc-800"
                }`}
              >
                {c}
              </span>
            ))}
            <span>{paper.publishedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
            <Link href={`/papers/${encodeURIComponent(paper.id)}`} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
              Read &amp; annotate
            </Link>
            <a href={paper.absUrl} target="_blank" rel="noreferrer" className="hover:underline">
              arXiv ↗
            </a>
            {paper.annotationCount > 0 && (
              <Link href={`/papers/${encodeURIComponent(paper.id)}`} className="rounded bg-yellow-100 px-1.5 py-0.5 text-yellow-900 dark:bg-yellow-500/20 dark:text-yellow-200">
                🖍 {paper.annotationCount}
              </Link>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <form action={toggleStar.bind(null, paper.id)}>
            <button
              className={`text-xl leading-none ${paper.starred ? "text-amber-500" : "text-zinc-300 hover:text-amber-400 dark:text-zinc-600"}`}
              aria-label={paper.starred ? "Unstar" : "Star"}
              title={paper.starred ? "Unstar" : "Star"}
            >
              {paper.starred ? "★" : "☆"}
            </button>
          </form>
          <form action={setPaperStatus.bind(null, paper.id, isRead ? "new" : "read")}>
            <button
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                isRead
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                  : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              }`}
            >
              {isRead ? "✓ Read" : "Mark read"}
            </button>
          </form>
          <form action={setPaperStatus.bind(null, paper.id, paper.status === "skipped" ? "new" : "skipped")}>
            <button className="px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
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
      ? "font-medium text-zinc-900 underline decoration-dotted underline-offset-2 dark:text-zinc-100"
      : "";
  const title = author.flagged
    ? "Flagged: someone you should recognize. Click to unflag."
    : author.readCount > 0
      ? `You've read ${author.readCount} paper${author.readCount > 1 ? "s" : ""} by them. Click to flag.`
      : "Click to flag as someone you should recognize";

  return (
    <form action={toggleAuthorFlag.bind(null, author.id)} className="inline">
      <button className={`inline text-left hover:text-amber-600 ${style}`} title={title}>
        {author.flagged && "★ "}
        {author.name}
      </button>
    </form>
  );
}

function Reasons({ reasons, score }: { reasons: Reason[]; score: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="rounded-full bg-zinc-900 px-2 py-0.5 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900" title="Relevance score">
        {score}
      </span>
      {reasons.map((r, i) => (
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
          {r.kind === "keyword" && <>{r.keyword}{r.inTitle && " · title"}</>}
          {r.kind === "flagged" && <>★ {r.name}</>}
          {r.kind === "read" && <>read before: {r.name}{r.count > 1 && ` ×${r.count}`}</>}
        </span>
      ))}
    </div>
  );
}
