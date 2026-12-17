import "server-only";
import { parse, type HTMLElement } from "node-html-parser";
import type { PaperFigure } from "@/db/schema";

export type ParsedPaperHtml = { figures: PaperFigure[]; text: string };

/**
 * Fetch arXiv's HTML rendering of a paper (LaTeXML) and pull out figures and plain text.
 * Returns null when the paper has no HTML version (some LaTeX sources don't convert).
 */
export async function fetchPaperHtml(paperId: string): Promise<ParsedPaperHtml | null> {
  const res = await fetch(`https://arxiv.org/html/${paperId}`, { cache: "no-store", redirect: "follow" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`arXiv HTML returned ${res.status}`);
  const html = await res.text();
  const root = parse(html);
  const article = root.querySelector("article.ltx_document") ?? root.querySelector("article");
  if (!article) return null; // arXiv serves a "no HTML available" page with 200 sometimes
  return { figures: extractFigures(article, res.url), text: extractText(article) };
}

/** Top-level figures (not sub-panels), in document order, with how often the text cites each. */
export function extractFigures(article: HTMLElement, pageUrl: string): PaperFigure[] {
  const refCounts = new Map<string, number>();
  for (const a of article.querySelectorAll('a.ltx_ref[href^="#"]')) {
    // "#S3.F2" or a sub-panel "#S3.F2.sf1" both count toward figure S3.F2.
    const target = (a.getAttribute("href") ?? "").slice(1).replace(/\.sf\d+$/, "");
    refCounts.set(target, (refCounts.get(target) ?? 0) + 1);
  }

  const figures: PaperFigure[] = [];
  for (const fig of article.querySelectorAll("figure.ltx_figure")) {
    const id = fig.getAttribute("id") ?? "";
    if (!/F\d+$/.test(id) || isNestedFigure(fig)) continue;
    // Raster figures are <img src>; vector ones are <object type="image/svg+xml" data>.
    const src =
      fig.querySelector("img.ltx_graphics, img")?.getAttribute("src") ??
      fig.querySelector('object[type="image/svg+xml"]')?.getAttribute("data");
    if (!src) continue;

    const captionEl = fig.querySelector(":scope > figcaption") ?? fig.querySelector("figcaption");
    const tag = captionEl?.querySelector(".ltx_tag")?.text.replace(/[:.\s]+$/, "").trim();
    const caption = captionEl ? cleanText(withMathAsTex(captionEl.clone() as HTMLElement).text) : "";

    figures.push({
      id,
      label: tag || `Figure ${figures.length + 1}`,
      caption: tag ? caption.replace(new RegExp(`^${escape(tag)}[:.]?\\s*`), "") : caption,
      imageUrl: new URL(src, pageUrl).href,
      refCount: refCounts.get(id) ?? 0,
    });
  }
  return figures;
}

/** Readable paper text for the model: math as LaTeX, no bibliography, images, or nav. */
export function extractText(article: HTMLElement): string {
  const doc = article.clone() as HTMLElement;
  for (const sel of [".ltx_bibliography", "nav", "header", "footer", ".ltx_page_footer", "script", "style", "img", "svg", "object", ".ltx_authors"]) {
    for (const el of doc.querySelectorAll(sel)) el.remove();
  }
  withMathAsTex(doc);
  return doc.structuredText.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function withMathAsTex(el: HTMLElement): HTMLElement {
  for (const m of el.querySelectorAll("math")) {
    const tex = m.getAttribute("alttext");
    m.replaceWith(tex ? ` $${tex}$ ` : m.text);
  }
  return el;
}

function isNestedFigure(fig: HTMLElement) {
  for (let p = fig.parentNode; p; p = p.parentNode) {
    if (p.tagName === "FIGURE") return true;
  }
  return false;
}

const cleanText = (s: string) => s.replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
