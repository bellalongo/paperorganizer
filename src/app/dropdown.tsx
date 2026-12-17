"use client";

import { useEffect, useId, useRef, useState } from "react";

export type DropdownOption<T extends string> = { value: T; label: string; hint?: string };

/** A select that matches the site (instead of the system menu): ink outline, hard shadow, keyboard friendly. */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
  className = "",
}: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Accessible name. */
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (o: DropdownOption<T>) => {
    onChange(o.value);
    setOpen(false);
  };
  const toggle = () => {
    setActive(Math.max(0, options.indexOf(current)));
    setOpen((o) => !o);
  };

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return toggle();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
          } else if ((e.key === "Enter" || e.key === " ") && open) {
            e.preventDefault();
            pick(options[active]);
          }
        }}
        className="flex w-full items-center justify-between gap-3 rounded-md border-[1.5px] border-[var(--ink)] bg-surface py-1.5 pl-3.5 pr-2.5 text-fg shadow-[2px_2px_0_0_var(--ink)] hover:bg-panel disabled:opacity-50"
      >
        <span>{current.label}</span>
        <span className={`text-[10px] text-accent transition ${open ? "rotate-180" : ""}`} aria-hidden>
          ▼
        </span>
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-40 mt-2 min-w-full overflow-hidden rounded-md border-[1.5px] border-[var(--ink)] bg-surface py-1 shadow-[3px_3px_0_0_var(--ink)]"
        >
          {options.map((o, i) => {
            const selected = o.value === value;
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o)}
                className={`flex cursor-pointer items-center gap-2 whitespace-nowrap px-3 py-1.5 ${
                  i === active ? "bg-accent-soft text-accent" : "text-fg-2"
                }`}
              >
                <span className="w-3 text-accent" aria-hidden>
                  {selected ? "▸" : ""}
                </span>
                <span className={selected ? "font-bold" : ""}>{o.label}</span>
                {o.hint && <span className="ml-auto pl-3 text-[11px] text-faint">{o.hint}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
