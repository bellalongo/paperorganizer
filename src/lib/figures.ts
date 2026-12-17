import type { PaperFigure } from "@/db/schema";

export type PickedFigure = { role: string; figure: PaperFigure };

/** First, most-cited, and last figure (deduplicated, in that order). */
export function pickFigures(figures: PaperFigure[]): PickedFigure[] {
  if (figures.length === 0) return [];
  const first = figures[0];
  const last = figures[figures.length - 1];
  const mostCited = figures.reduce((best, f) => (f.refCount > best.refCount ? f : best), first);
  const picks = [
    { role: "First figure", figure: first },
    { role: "Most cited", figure: mostCited },
    { role: "Last figure", figure: last },
  ];
  // Merge roles when the same figure fills several.
  const out: { role: string; figure: PaperFigure }[] = [];
  for (const p of picks) {
    const existing = out.find((o) => o.figure.id === p.figure.id);
    if (existing) existing.role += ` · ${p.role.toLowerCase()}`;
    else out.push({ ...p });
  }
  return out;
}
