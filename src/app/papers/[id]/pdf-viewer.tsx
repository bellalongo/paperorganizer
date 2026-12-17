"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import type { AnnotationRect, HighlightColor } from "@/db/schema";
import { HIGHLIGHT_STYLES } from "./highlight-colors";

// Must be set in the same module that renders <Document>/<Page> (see react-pdf docs).
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export type ViewerAnnotation = { id: number; rects: AnnotationRect[]; color: HighlightColor; comment: string | null };

export type NewSelection = { rects: AnnotationRect[]; quote: string };

type Props = {
  url: string;
  annotations: ViewerAnnotation[];
  activeId: number | null;
  /** Bumped to scroll to the active annotation even if it's already active. */
  jumpKey: number;
  onCreate: (sel: NewSelection, color: HighlightColor, withComment: boolean) => void;
  onActivate: (id: number | null) => void;
};

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;

export default function PdfViewer({ url, annotations, activeId, jumpKey, onCreate, onActivate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [containerWidth, setContainerWidth] = useState(800);
  const [scale, setScale] = useState(1);
  const [pending, setPending] = useState<(NewSelection & { top: number; left: number }) | null>(null);

  // Fit pages to the pane width.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pageWidth = Math.max(300, (containerWidth - 48) * scale);

  // Scroll to the active annotation when asked (from the sidebar or a ?a= link).
  useEffect(() => {
    if (activeId == null || !numPages) return;
    const el = scrollRef.current?.querySelector(`[data-highlight-id="${activeId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeId, jumpKey, numPages]);

  const handleMouseUp = useCallback(() => {
    const scroller = scrollRef.current;
    const sel = window.getSelection();
    if (!scroller || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!scroller.contains(range.commonAncestorContainer)) return;
    const quote = sel.toString().replace(/\s+/g, " ").trim();
    if (!quote) return;

    const pages = [...scroller.querySelectorAll<HTMLElement>("[data-page]")].map((el) => ({
      page: Number(el.dataset.page),
      box: el.getBoundingClientRect(),
    }));
    const rects: AnnotationRect[] = [];
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const p = pages.find(({ box }) => cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom);
      if (!p) continue;
      rects.push({
        page: p.page,
        x: (r.left - p.box.left) / p.box.width,
        y: (r.top - p.box.top) / p.box.height,
        w: r.width / p.box.width,
        h: r.height / p.box.height,
      });
    }
    const merged = mergeRects(rects);
    if (merged.length === 0) return;

    const last = range.getClientRects()[range.getClientRects().length - 1] ?? range.getBoundingClientRect();
    const host = scroller.getBoundingClientRect();
    setPending({
      rects: merged,
      quote,
      top: last.bottom - host.top + scroller.scrollTop + 6,
      left: Math.min(Math.max(last.left - host.left + scroller.scrollLeft, 8), host.width - 260),
    });
  }, []);

  // Clicking (not selecting) on a highlight opens it in the sidebar.
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!window.getSelection()?.isCollapsed) return;
      const pageEl = (e.target as HTMLElement).closest<HTMLElement>("[data-page]");
      if (!pageEl) return;
      const box = pageEl.getBoundingClientRect();
      const page = Number(pageEl.dataset.page);
      const x = (e.clientX - box.left) / box.width;
      const y = (e.clientY - box.top) / box.height;
      const hit = annotations.find((a) =>
        a.rects.some((r) => r.page === page && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h),
      );
      onActivate(hit?.id ?? null);
    },
    [annotations, onActivate],
  );

  const choose = (color: HighlightColor, withComment: boolean) => {
    if (!pending) return;
    onCreate({ rects: pending.rects, quote: pending.quote }, color, withComment);
    window.getSelection()?.removeAllRanges();
    setPending(null);
  };

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-white/80 px-4 py-2 text-xs backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
        <span className="text-zinc-500">
          {numPages ? `${numPages} pages` : "Loading…"} · select text to highlight or comment
        </span>
        <div className="flex items-center gap-1">
          <ZoomButton onClick={() => setScale((s) => Math.max(MIN_SCALE, +(s - 0.1).toFixed(2)))} label="Zoom out">
            −
          </ZoomButton>
          <button onClick={() => setScale(1)} className="w-12 rounded px-1 py-0.5 tabular-nums hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Fit width">
            {Math.round(scale * 100)}%
          </button>
          <ZoomButton onClick={() => setScale((s) => Math.min(MAX_SCALE, +(s + 0.1).toFixed(2)))} label="Zoom in">
            +
          </ZoomButton>
        </div>
      </div>

      <div
        ref={scrollRef}
        onMouseUp={handleMouseUp}
        onMouseDown={() => setPending(null)}
        onClick={handleClick}
        className="relative flex-1 overflow-auto bg-zinc-100 px-6 py-6 dark:bg-zinc-900"
      >
        <Document
          file={url}
          onLoadSuccess={({ numPages }) => setNumPages(numPages)}
          suspense={false}
          loading={<p className="p-8 text-center text-sm text-zinc-500">Loading PDF from arXiv…</p>}
          error={<p className="p-8 text-center text-sm text-red-600">Couldn&apos;t load the PDF. Try the arXiv link instead.</p>}
          className="flex flex-col items-center gap-4"
        >
          {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
            <div key={n} data-page={n} className="relative bg-white shadow-md" style={{ width: pageWidth }}>
              <Page pageNumber={n} width={pageWidth} suspense={false} loading={<div style={{ height: pageWidth * 1.3 }} />} />
              {/* Highlights sit above the canvas but don't block text selection. */}
              <div className="pointer-events-none absolute inset-0 z-[3]">
                {annotations.flatMap((a) =>
                  a.rects
                    .filter((r) => r.page === n)
                    .map((r, i) => (
                      <div
                        key={`${a.id}-${i}`}
                        data-highlight-id={i === 0 ? a.id : undefined}
                        className={`absolute rounded-[2px] mix-blend-multiply ${HIGHLIGHT_STYLES[a.color].fill} ${
                          a.id === activeId ? "ring-2 ring-offset-0 " + HIGHLIGHT_STYLES[a.color].ring : ""
                        }`}
                        style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
                      />
                    )),
                )}
                {annotations
                  .filter((a) => a.comment && a.rects[0]?.page === n)
                  .map((a) => (
                    <span
                      key={`c-${a.id}`}
                      className="absolute -translate-x-full pr-1 text-sm"
                      style={{ left: `${a.rects[0].x * 100}%`, top: `${a.rects[0].y * 100}%` }}
                      aria-hidden
                    >
                      💬
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </Document>

        {pending && (
          <div
            className="absolute z-20 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
            style={{ top: pending.top, left: pending.left }}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {(Object.keys(HIGHLIGHT_STYLES) as HighlightColor[]).map((c) => (
              <button
                key={c}
                onClick={() => choose(c, false)}
                className={`h-6 w-6 rounded-full border border-black/10 ${HIGHLIGHT_STYLES[c].swatch}`}
                title={`Highlight ${c}`}
                aria-label={`Highlight ${c}`}
              />
            ))}
            <span className="mx-1 h-5 w-px bg-zinc-200 dark:bg-zinc-600" />
            <button onClick={() => choose("yellow", true)} className="rounded px-2 py-1 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-700">
              💬 Comment
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ZoomButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="h-6 w-6 rounded text-base leading-none hover:bg-zinc-100 dark:hover:bg-zinc-800">
      {children}
    </button>
  );
}

/** pdf.js text spans overlap and split words; merge rects on the same line that touch. */
function mergeRects(rects: AnnotationRect[]): AnnotationRect[] {
  const sorted = [...rects].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const out: AnnotationRect[] = [];
  for (const r of sorted) {
    const prev = out[out.length - 1];
    const sameLine =
      prev && prev.page === r.page && Math.abs(prev.y + prev.h / 2 - (r.y + r.h / 2)) < Math.min(prev.h, r.h) * 0.6;
    if (sameLine && r.x <= prev.x + prev.w + 0.01) {
      const right = Math.max(prev.x + prev.w, r.x + r.w);
      const top = Math.min(prev.y, r.y);
      const bottom = Math.max(prev.y + prev.h, r.y + r.h);
      prev.w = right - prev.x;
      prev.y = top;
      prev.h = bottom - top;
    } else {
      out.push({ ...r });
    }
  }
  return out;
}
