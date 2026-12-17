"use client";

import { useState, useTransition } from "react";
import { RANGES, type Range } from "@/lib/ranges";
import { fetchPapers } from "./actions";

/** `onBanner`: sits on the solid accent banner, so it uses light controls and text in the banner colour. */
export function FetchButton({ onBanner = false }: { onBanner?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useState<Range>("today");
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1 text-sm">
      <div className="flex items-center gap-2">
        <select
          value={range}
          onChange={(e) => setRange(e.target.value as Range)}
          disabled={pending}
          aria-label="Time range"
          className={`rounded-full border py-1.5 pl-4 pr-8 ${onBanner ? "border-transparent bg-surface text-fg" : "border-line bg-surface"}`}
        >
          {Object.entries(RANGES).map(([key, r]) => (
            <option key={key} value={key}>
              {r.label}
            </option>
          ))}
        </select>
        <button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setMessage(null);
              try {
                const r = await fetchPapers(range);
                setMessage(
                  r.note ??
                    (r.cached
                      ? "Already up to date (fetched in the last few minutes)."
                      : `Fetched ${r.fetched} papers, ${r.added} new.`),
                );
              } catch (e) {
                setMessage(e instanceof Error ? e.message : "Fetch failed");
              }
            })
          }
          className={`rounded-full px-4 py-1.5 font-bold disabled:opacity-50 ${onBanner ? "bg-surface text-accent hover:bg-panel" : "btn-primary"}`}
        >
          {pending ? "Fetching…" : "Fetch papers"}
        </button>
      </div>
      {pending && <span className={`text-xs ${onBanner ? "opacity-85" : "text-muted"}`}>Asking arXiv…</span>}
      {message && !pending && <span className={`max-w-xs text-right text-xs ${onBanner ? "opacity-85" : "text-muted"}`}>{message}</span>}
    </div>
  );
}
