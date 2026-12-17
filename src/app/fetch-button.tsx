"use client";

import { useState, useTransition } from "react";
import { fetchTodaysPapers } from "./actions";

export function FetchButton() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-3 text-sm">
      {message && <span className="text-zinc-500">{message}</span>}
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              const r = await fetchTodaysPapers();
              setMessage(
                r.categories === 0 ? "Add a category first" : `Fetched ${r.fetched}, ${r.added} new`,
              );
            } catch (e) {
              setMessage(e instanceof Error ? e.message : "Fetch failed");
            }
          })
        }
        className="rounded bg-zinc-900 px-3 py-1.5 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Fetching…" : "Fetch today's papers"}
      </button>
    </div>
  );
}
