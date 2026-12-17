"use client";

import { useState, useTransition } from "react";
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

  const showInInbox = (r: Range) => {
    const next = new URLSearchParams(params);
    if (r === "today") next.delete("range");
    else next.set("range", r);
    next.delete("show");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  return (
    <div className="flex flex-col items-end gap-1 text-sm">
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
      {pending && <span className="text-xs text-muted">Asking arXiv…</span>}
      {message && !pending && <span className="max-w-xs text-right text-xs text-muted">{message}</span>}
    </div>
  );
}
