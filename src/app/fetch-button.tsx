"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RANGES, isRange, type Range } from "@/lib/ranges";
import { fetchPapers } from "./actions";
import { Dropdown } from "./dropdown";

const OPTIONS = (Object.keys(RANGES) as Range[]).map((value) => ({ value, label: RANGES[value].label }));

/**
 * Pick a day range, then "Fetch papers" pulls it from arXiv and switches the Inbox to it (?range= in the URL).
 * Changing the dropdown alone does nothing until you click Fetch.
 */
export function FetchButton() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlRange = params.get("range");
  const applied: Range = isRange(urlRange) ? urlRange : "today";
  const [range, setRange] = useState<Range>(applied);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  // The result shows as a small pop-up in the corner and fades after a few seconds.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(t);
  }, [message]);

  const showInInbox = (r: Range) => {
    const next = new URLSearchParams(params);
    if (r === "today") next.delete("range");
    else next.set("range", r);
    next.delete("show");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  return (
    <div className="text-sm">
      <div className="flex items-center gap-2">
        <Dropdown
          label="Time range"
          value={range}
          options={OPTIONS}
          onChange={(r) => {
            setRange(r);
            setMessage(null);
          }}
          disabled={pending}
          className="w-36"
        />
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
                if (range !== applied) showInInbox(range);
                else router.refresh();
              } catch (e) {
                setMessage(e instanceof Error ? e.message : "Fetch failed");
              }
            })
          }
          className="btn-primary rounded-md px-4 py-1.5 font-bold disabled:opacity-50"
        >
          {pending ? "Fetching…" : "Fetch papers"}
        </button>
      </div>
      {(pending || message) &&
        createPortal(
          <div
            role="status"
            className="toast-in bubble fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-xl border bg-surface px-4 py-3 font-mono text-xs text-fg-2"
          >
            <span className="text-accent" aria-hidden>
              {pending ? "⋯" : "✦"}
            </span>
            <span className="flex-1">{pending ? "Asking arXiv…" : message}</span>
            {!pending && (
              <button onClick={() => setMessage(null)} className="text-faint hover:text-fg" aria-label="Dismiss">
                ×
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
