"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { Annotation, HighlightColor } from "@/db/schema";
import { createAnnotation, deleteAnnotation, savePaperNote, updateAnnotation } from "./actions";
import { HIGHLIGHT_STYLES } from "./highlight-colors";
import type { NewSelection } from "./pdf-viewer";

// pdf.js needs the browser, so skip server rendering for the viewer.
const PdfViewer = dynamic(() => import("./pdf-viewer"), {
  ssr: false,
  loading: () => <p className="p-8 text-center text-sm text-zinc-500">Loading viewer…</p>,
});

type Props = {
  paperId: string;
  pdfUrl: string;
  initialAnnotations: Annotation[];
  initialNote: string;
  initialActiveId: number | null;
};

export function Reader({ paperId, pdfUrl, initialAnnotations, initialNote, initialActiveId }: Props) {
  const [annotations, setAnnotations] = useState(initialAnnotations);
  const [activeId, setActiveId] = useState<number | null>(initialActiveId);
  const [jumpKey, setJumpKey] = useState(0);
  const [focusCommentId, setFocusCommentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...annotations].sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)),
    [annotations],
  );

  const handleCreate = useCallback(
    async (sel: NewSelection, color: HighlightColor, withComment: boolean) => {
      setError(null);
      try {
        const row = await createAnnotation({ paperId, rects: sel.rects, quote: sel.quote, color });
        setAnnotations((prev) => [...prev, row]);
        setActiveId(row.id);
        if (withComment) setFocusCommentId(row.id);
      } catch {
        setError("Couldn't save that highlight. Are you still signed in?");
      }
    },
    [paperId],
  );

  const patch = useCallback(async (id: number, changes: { comment?: string | null; color?: HighlightColor }) => {
    setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...changes } : a)));
    const row = await updateAnnotation(id, changes);
    if (!row) setError("Couldn't save that change.");
  }, []);

  const remove = useCallback(async (id: number) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    await deleteAnnotation(id);
  }, []);

  const jumpTo = (id: number) => {
    setActiveId(id);
    setJumpKey((k) => k + 1);
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-h-[70vh] lg:min-h-0">
        <PdfViewer
          url={pdfUrl}
          annotations={annotations}
          activeId={activeId}
          jumpKey={jumpKey}
          onCreate={handleCreate}
          onActivate={setActiveId}
        />
      </div>

      <aside className="flex min-h-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <NotesBox paperId={paperId} initial={initialNote} />

        <div className="flex items-baseline justify-between border-t border-zinc-200 px-4 pb-2 pt-4 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">Highlights & comments</h2>
          <span className="text-xs text-zinc-500">{annotations.length}</span>
        </div>
        {error && <p className="px-4 pb-2 text-xs text-red-600">{error}</p>}

        <ul className="min-h-0 flex-1 space-y-2 overflow-auto px-4 pb-6">
          {sorted.length === 0 && (
            <li className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
              Select text in the PDF to highlight it or add a comment. Everything is saved to your account.
            </li>
          )}
          {sorted.map((a) => (
            <AnnotationItem
              key={a.id}
              annotation={a}
              active={a.id === activeId}
              autoFocus={a.id === focusCommentId}
              onJump={() => jumpTo(a.id)}
              onPatch={(c) => patch(a.id, c)}
              onDelete={() => remove(a.id)}
            />
          ))}
        </ul>
      </aside>
    </div>
  );
}

function AnnotationItem({
  annotation: a,
  active,
  autoFocus,
  onJump,
  onPatch,
  onDelete,
}: {
  annotation: Annotation;
  active: boolean;
  autoFocus: boolean;
  onJump: () => void;
  onPatch: (c: { comment?: string | null; color?: HighlightColor }) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(a.comment ?? "");
  const [editing, setEditing] = useState(autoFocus);
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  const commit = () => {
    setEditing(false);
    if ((a.comment ?? "") !== draft.trim()) onPatch({ comment: draft.trim() || null });
  };

  return (
    <li
      ref={ref}
      className={`group rounded-lg border-l-4 bg-zinc-50 p-3 text-sm dark:bg-zinc-900 ${HIGHLIGHT_STYLES[a.color].bar} ${
        active ? "ring-1 ring-zinc-400 dark:ring-zinc-600" : ""
      }`}
    >
      <button onClick={onJump} className="block w-full text-left">
        <span className="mb-1 block text-[11px] uppercase tracking-wide text-zinc-400">Page {a.page}</span>
        <span className="line-clamp-4 italic text-zinc-700 dark:text-zinc-300">“{a.quote}”</span>
      </button>

      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
            if (e.key === "Escape") {
              setDraft(a.comment ?? "");
              setEditing(false);
            }
          }}
          rows={3}
          placeholder="Your comment… (⌘↵ to save)"
          className="mt-2 w-full rounded-md border border-zinc-300 bg-white p-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        />
      ) : a.comment ? (
        <p onClick={() => setEditing(true)} className="mt-2 cursor-text whitespace-pre-wrap text-zinc-900 dark:text-zinc-100">
          {a.comment}
        </p>
      ) : null}

      <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500 opacity-70 group-hover:opacity-100">
        {!editing && !a.comment && (
          <button onClick={() => setEditing(true)} className="hover:text-zinc-900 dark:hover:text-zinc-100">
            + Comment
          </button>
        )}
        <span className="flex gap-1">
          {(Object.keys(HIGHLIGHT_STYLES) as HighlightColor[]).map((c) => (
            <button
              key={c}
              onClick={() => onPatch({ color: c })}
              className={`h-3.5 w-3.5 rounded-full ${HIGHLIGHT_STYLES[c].swatch} ${c === a.color ? "ring-1 ring-zinc-500" : ""}`}
              aria-label={`Change color to ${c}`}
            />
          ))}
        </span>
        <button onClick={onDelete} className="ml-auto hover:text-red-600">
          Delete
        </button>
      </div>
    </li>
  );
}

function NotesBox({ paperId, initial }: { paperId: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(text);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    setStatus("saving");
    startTransition(async () => {
      await savePaperNote(paperId, latest.current);
      setStatus("saved");
    });
  }, [paperId]);

  // Save on leave if there are unsaved edits.
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="p-4">
      <div className="mb-1.5 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Notes</h2>
        <span className="text-xs text-zinc-400">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}
        </span>
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          latest.current = e.target.value;
          setStatus("idle");
          clearTimeout(timer.current);
          timer.current = setTimeout(save, 800);
        }}
        onBlur={() => status === "idle" && text !== initial && save()}
        rows={6}
        placeholder="Your thoughts on this paper: key results, questions, how it relates to your work…"
        className="w-full resize-y rounded-md border border-zinc-300 bg-white p-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      />
    </div>
  );
}
