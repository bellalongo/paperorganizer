"use client";

import { useState, useTransition } from "react";
import { RANGES, type Range } from "@/lib/ranges";
import { fetchPapers } from "./actions";

export function FetchButton() {
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useState<Range>("today");
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1 text-sm">
      <div className="flex overflow-hidden rounded-md border border-zinc-300 dark:border-zinc-700">
        <select
          value={range}
          onChange={(e) => setRange(e.target.value as Range)}
          disabled={pending}
          aria-label="Time range"
          className="border-r border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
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
          className="bg-zinc-900 px-3 py-1.5 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Fetching…" : "Fetch papers"}
        </button>
      </div>
      {pending && <span className="text-xs text-zinc-500">Asking arXiv…</span>}
      {message && !pending && <span className="max-w-xs text-right text-xs text-zinc-500">{message}</span>}
    </div>
  );
}
