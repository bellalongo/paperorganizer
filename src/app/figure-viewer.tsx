"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PaperFigure } from "@/db/schema";
import { MathText } from "./math-text";

const MIN = 0.5;
const MAX = 8;
const clamp = (s: number) => Math.min(MAX, Math.max(MIN, s));

/**
 * Full-screen figure viewer with zoom: click to zoom in 2× where you click (⌥/Shift-click zooms out),
 * scroll to zoom at the cursor, drag to pan, buttons for −/+/fit. Esc or the backdrop closes it.
 */
export function FigureViewer({
  figure,
  role,
  caption,
  onClose,
}: {
  figure: PaperFigure;
  role: string;
  caption: string;
  onClose: () => void;
}) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  };

  /** Zoom to `next`, keeping the point under (cx, cy) (relative to the stage centre) still. */
  const zoomAt = useCallback(
    (next: number, cx = 0, cy = 0) => {
      const s = clamp(next);
      setPos((p) => (s <= 1 ? { x: 0, y: 0 } : { x: cx - ((cx - p.x) * s) / scale, y: cy - ((cy - p.y) * s) / scale }));
      setScale(s);
    },
    [scale],
  );

  // Esc closes; +/-/0 zoom. Lock page scrolling while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "+" || e.key === "=") zoomAt(scale * 1.25);
      else if (e.key === "-") zoomAt(scale / 1.25);
      else if (e.key === "0") reset();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, scale, zoomAt]);

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(scale * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scale, zoomAt]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/70 p-4 backdrop-blur-[2px] sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="figure-pop bubble mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl border bg-surface" role="dialog" aria-label={figure.label}>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-[1.5px] border-[var(--ink)] bg-accent-solid px-3 py-1.5 font-mono text-[11px] text-on-accent">
          <span>
            ✦ {figure.label} · {role}
          </span>
          <span className="flex items-center gap-1">
            <ToolButton onClick={() => zoomAt(scale / 1.25)} label="Zoom out (−)">
              −
            </ToolButton>
            <button onClick={reset} className="w-14 rounded px-1 py-0.5 text-center tabular-nums hover:bg-black/10" title="Fit (0)">
              {Math.round(scale * 100)}%
            </button>
            <ToolButton onClick={() => zoomAt(scale * 1.25)} label="Zoom in (+)">
              +
            </ToolButton>
            <a href={figure.imageUrl} target="_blank" rel="noreferrer" className="ml-2 rounded px-1.5 py-0.5 hover:bg-black/10" title="Open the original image">
              original ↗
            </a>
            <ToolButton onClick={onClose} label="Close (Esc)">
              ×
            </ToolButton>
          </span>
        </div>

        <div
          ref={stage}
          className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-white ${dragging ? "cursor-grabbing" : scale >= MAX ? "cursor-zoom-out" : "cursor-zoom-in"}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y, moved: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 4) return; // still a click
            if (scale <= 1) return; // nothing to pan at fit size
            d.moved = true;
            setDragging(true);
            setPos({ x: d.px + dx, y: d.py + dy });
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            setDragging(false);
            if (!d || d.moved) return;
            // A click: zoom in 2× at that spot (Alt/Shift-click zooms out; at max zoom, back to fit).
            const r = e.currentTarget.getBoundingClientRect();
            const cx = e.clientX - r.left - r.width / 2;
            const cy = e.clientY - r.top - r.height / 2;
            if (e.altKey || e.shiftKey) zoomAt(scale / 2, cx, cy);
            else if (scale >= MAX) reset();
            else zoomAt(scale * 2, cx, cy);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- arXiv-hosted figures */}
          <img
            src={figure.imageUrl}
            alt={`${figure.label}: ${caption.slice(0, 120)}`}
            draggable={false}
            className="absolute inset-0 m-auto h-full w-full object-contain p-6"
            style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, transition: dragging ? "none" : "transform 120ms ease-out" }}
          />
          <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/55 px-2 py-0.5 font-mono text-[10px] text-white/90">
            click to zoom in · ⌥-click to zoom out · drag to move · scroll to zoom
          </p>
        </div>

        {caption && (
          <div className="max-h-[22vh] shrink-0 overflow-y-auto overscroll-contain border-t-[1.5px] border-[var(--ink)] px-4 py-3 text-xs leading-relaxed text-fg-2">
            <span className="font-bold text-accent">{figure.label}.</span> <MathText text={caption} />
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function ToolButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="h-6 w-6 rounded text-sm leading-none hover:bg-black/10">
      {children}
    </button>
  );
}
