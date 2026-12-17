"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PaperInsights as Insights } from "@/db/schema";
import { pickFigures } from "@/lib/figures";
import type { LocalDigest } from "@/lib/local-digest";
import { termHref, type TermKind } from "@/lib/terms";

type Props = {
  paperId: string;
  initial: Insights | null;
  /** Free digest computed from the abstract; shown until (or instead of) the AI digest. */
  local: LocalDigest;
  /** Load figures automatically when scrolled into view; otherwise show a button. */
  auto: boolean;
};

export function PaperInsights({ paperId, initial, local, auto }: Props) {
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

  // Fetch figures once the card is near the viewport, so we only download what you look at.
  useEffect(() => {
    if (!auto || data || !ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, data]);

  // The AI digest, when there is one, replaces the free one.
  const ai = data?.summary ? data : null;
  const keywords = ai?.keywords?.length ? ai.keywords : local.keywords;
  const methods = ai?.methods ?? local.methods;
  const software = ai?.methods?.software?.length ? ai.methods.software : local.methods.software;
  const picks = data ? pickFigures(data.figures) : [];

  return (
    <div ref={ref} className="space-y-3">
      {/* Methods and most relevant words, above the figures */}
      <div className="space-y-1.5">
        {keywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-accent">Key terms</span>
            {keywords.map((k) => (
              <Link
                key={k}
                href={termHref(k)}
                title={`Papers in your library about “${k}”`}
                className="rounded-full bg-chip px-2.5 py-0.5 text-xs text-fg-2 ring-1 ring-line hover:bg-accent-soft hover:text-accent hover:ring-accent-solid/40"
              >
                {k}
              </Link>
            ))}
          </div>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          <MethodRow label="Methods" kind="method" items={methods.approach} emptyText="Not detected" />
          <MethodRow label="ML" kind="ml" items={methods.machineLearning} emptyText="None" />
          <MethodRow label="Data" kind="data" items={methods.data} emptyText={ai ? "Theoretical / none named" : "No named survey or telescope"} />
          <MethodRow label="Software" kind="software" items={software} emptyText="None named" />
        </dl>
      </div>

      {/* Figures: first, most referenced, last */}
      {picks.length > 0 ? (
        <div className={`grid gap-2 ${picks.length === 1 ? "grid-cols-1" : picks.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
          {picks.map(({ role, figure }) => (
            <a
              key={figure.id}
              href={figure.imageUrl}
              target="_blank"
              rel="noreferrer"
              title={`${role} · ${figure.label}${figure.refCount ? ` · referenced ${figure.refCount}× in the text` : ""}\n\n${figure.caption}`}
              className="group block overflow-hidden rounded-lg border border-line bg-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- arXiv-hosted figures, mix of PNG and SVG */}
              <img
                src={figure.imageUrl}
                alt={`${figure.label}: ${figure.caption.slice(0, 120)}`}
                loading="lazy"
                className="h-60 w-full bg-white object-contain p-1.5 transition group-hover:scale-[1.03]"
              />
              <div className="border-t border-zinc-100 bg-white px-2 py-1 text-center text-xs font-medium text-zinc-700">
                {figure.label}
              </div>
            </a>
          ))}
        </div>
      ) : state === "loading" || (auto && !data && state !== "error") ? (
        <FigureSkeleton />
      ) : state === "error" ? (
        <p className="text-xs text-red-600">
          Couldn&apos;t load figures: {error}{" "}
          <button onClick={load} className="underline">
            Retry
          </button>
        </p>
      ) : !data ? (
        <button onClick={load} className="text-xs font-medium text-accent hover:underline">
          Show figures
        </button>
      ) : !data.hasHtml ? (
        <p className="text-[11px] text-muted">No figures: arXiv has no HTML version of this paper.</p>
      ) : null}

      {/* Summary: AI if available, otherwise the abstract's key sentences */}
      {ai?.summary ? (
        <p className="text-sm leading-relaxed text-fg-2">
          <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent">Summary</span>
          {ai.summary.join(" ")}
        </p>
      ) : (
        local.keySentences.length > 0 && (
          <p className="text-sm leading-relaxed text-fg-2">
            <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent">Key points</span>
            {local.keySentences.join(" ")}
            <span
              className="ml-1 text-[11px] text-muted"
              title="Picked from the abstract, no AI. Add Claude API credentials for a 5-sentence summary of the full paper (see README)."
            >
              (from the abstract)
            </span>
          </p>
        )
      )}
    </div>
  );
}

function MethodRow({ label, kind, items, emptyText }: { label: string; kind: TermKind; items: string[]; emptyText: string }) {
  return (
    <>
      <dt className="font-medium text-muted">{label}</dt>
      <dd className="text-fg-2">
        {items.length ? (
          items.map((item, i) => (
            <span key={item}>
              {i > 0 && <span className="text-faint"> · </span>}
              <Link href={termHref(item, kind)} className="hover:text-accent hover:underline" title={`Papers in your library using ${item}`}>
                {item}
              </Link>
            </span>
          ))
        ) : (
          <span className="text-faint">{emptyText}</span>
        )}
      </dd>
    </>
  );
}

function FigureSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-3 gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[17rem] rounded-lg bg-chip" />
      ))}
    </div>
  );
}
