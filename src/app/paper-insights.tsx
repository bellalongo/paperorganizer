"use client";

import { useEffect, useRef, useState } from "react";
import type { PaperInsights as Insights } from "@/db/schema";
import { pickFigures } from "@/lib/figures";

type Props = {
  paperId: string;
  initial: Insights | null;
  /** Load automatically when scrolled into view (recommended papers); otherwise show a button. */
  auto: boolean;
};

export function PaperInsights({ paperId, initial, auto }: Props) {
  const [data, setData] = useState<Insights | null>(initial);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const load = async () => {
    setState("loading");
    setError(null);
    try {
      const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/insights`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't load");
      setData(body);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
      setState("error");
    }
  };

  // Recommended papers: fetch once the card is close to the viewport, so we only pay for what you see.
  useEffect(() => {
    if (!auto || data || !ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, data]);

  if (!data) {
    return (
      <div ref={ref} className="pt-1">
        {state === "loading" ? (
          <InsightsSkeleton />
        ) : state === "error" ? (
          <p className="text-xs text-red-600">
            {error} <button onClick={load} className="underline">Retry</button>
          </p>
        ) : !auto ? (
          <button onClick={load} className="text-xs font-medium text-violet-700 hover:underline dark:text-violet-300">
            ✨ Figures &amp; summary
          </button>
        ) : (
          <InsightsSkeleton />
        )}
      </div>
    );
  }

  const picks = pickFigures(data.figures);

  return (
    <div className="space-y-3 rounded-lg border border-violet-200/70 bg-violet-50/50 p-3 dark:border-violet-900/50 dark:bg-violet-950/20">
      {picks.length > 0 && (
        <div className={`grid gap-2 ${picks.length === 1 ? "grid-cols-1" : picks.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
          {picks.map(({ role, figure }) => (
            <a
              key={figure.id}
              href={figure.imageUrl}
              target="_blank"
              rel="noreferrer"
              title={`${figure.label}: ${figure.caption}`}
              className="group block overflow-hidden rounded-md border border-zinc-200 bg-white dark:border-zinc-700"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- arXiv-hosted figures, mix of PNG and SVG */}
              <img
                src={figure.imageUrl}
                alt={`${figure.label}: ${figure.caption.slice(0, 120)}`}
                loading="lazy"
                className="h-36 w-full bg-white object-contain p-1 transition group-hover:scale-[1.02]"
              />
              <div className="border-t border-zinc-100 px-2 py-1 text-[11px] leading-tight dark:border-zinc-800">
                <span className="font-medium text-zinc-800">{role}</span>
                <span className="text-zinc-500"> · {figure.label}</span>
                {figure.refCount > 0 && <span className="text-zinc-400"> · cited {figure.refCount}×</span>}
              </div>
            </a>
          ))}
        </div>
      )}
      {!data.hasHtml && (
        <p className="text-[11px] text-zinc-500">arXiv has no HTML version of this paper, so figures aren&apos;t available{data.summary ? " and the digest is based on the abstract." : "."}</p>
      )}

      {data.summary ? (
        <>
          <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">Summary</span>
            {data.summary.join(" ")}
          </p>
          {data.keywords && data.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {data.keywords.map((k) => (
                <span key={k} className="rounded-full bg-white px-2 py-0.5 text-xs text-zinc-700 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
                  {k}
                </span>
              ))}
            </div>
          )}
          {data.methods && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <MethodRow label="Approach" items={data.methods.approach} />
              <MethodRow label="ML" items={data.methods.machineLearning} emptyText="None" />
              <MethodRow label="Data" items={data.methods.data} emptyText="Theoretical / none named" />
            </dl>
          )}
        </>
      ) : (
        <AiUnavailable error={data.aiError} onRetry={load} />
      )}
    </div>
  );
}

function MethodRow({ label, items, emptyText }: { label: string; items: string[]; emptyText?: string }) {
  if (items.length === 0 && !emptyText) return null;
  return (
    <>
      <dt className="font-medium text-zinc-500">{label}</dt>
      <dd className="text-zinc-800 dark:text-zinc-200">{items.length ? items.join(" · ") : <span className="text-zinc-400">{emptyText}</span>}</dd>
    </>
  );
}

function AiUnavailable({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const message =
    error === "no-credentials"
      ? "AI summary unavailable: no Claude API credentials on the server. See “AI summaries” in the README."
      : error === "invalid-credentials"
        ? "AI summary unavailable: the Claude API rejected the credentials. Check ANTHROPIC_API_KEY or run `ant auth login` again."
        : `AI summary unavailable${error ? `: ${error}` : "."}`;
  return (
    <p className="text-xs text-zinc-500">
      {message}{" "}
      <button onClick={onRetry} className="underline hover:text-zinc-800 dark:hover:text-zinc-200">
        Retry
      </button>
    </p>
  );
}

function InsightsSkeleton() {
  return (
    <div className="animate-pulse space-y-2 rounded-lg border border-violet-200/60 p-3 dark:border-violet-900/40">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 rounded-md bg-zinc-200/70 dark:bg-zinc-800" />
        ))}
      </div>
      <div className="h-3 w-full rounded bg-zinc-200/70 dark:bg-zinc-800" />
      <div className="h-3 w-5/6 rounded bg-zinc-200/70 dark:bg-zinc-800" />
      <p className="text-[11px] text-zinc-400">Reading the paper…</p>
    </div>
  );
}
