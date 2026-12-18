"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** A note shown a few lines tall, with "Show all" when there's more. */
export function ExpandableNote({ text, label = "Notes", lines = 5 }: { text: string; label?: string; lines?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, text]);

  return (
    <div className="mt-2 rounded-2xl bg-panel p-3 text-sm">
      <span className="mb-1 block font-mono text-[11px] font-bold text-faint">{label}</span>
      <div
        ref={ref}
        className="whitespace-pre-wrap break-words"
        style={open ? undefined : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" }}
      >
        {text}
      </div>
      {(overflows || open) && (
        <button onClick={() => setOpen((o) => !o)} className="mt-1 text-xs font-medium text-accent hover:underline">
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </div>
  );
}
