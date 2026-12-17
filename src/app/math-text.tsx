import katex from "katex";
import type { ReactNode } from "react";

/**
 * Renders arXiv text with its LaTeX: $...$ and \(...\) become typeset math (KaTeX), and common
 * text commands (\textit, \emph, \textbf, \it, escaped symbols) are cleaned up. Works in server and
 * client components. `renderText` handles the plain parts, e.g. keyword highlighting.
 */
export function MathText({ text, renderText = (s) => s }: { text: string; renderText?: (s: string) => ReactNode }) {
  return (
    <>
      {splitMath(text).map((part, i) =>
        part.math === null ? (
          <TextPart key={i} text={part.text} renderText={renderText} />
        ) : (
          <span key={i} className="math" dangerouslySetInnerHTML={{ __html: renderMath(part.math) }} />
        ),
      )}
    </>
  );
}

type Part = { text: string; math: string | null };

/** Splits on unescaped $...$, $$...$$, \(...\) and \[...\]. An unmatched $ stays as text. */
export function splitMath(text: string): Part[] {
  const parts: Part[] = [];
  const re = /\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$]+?)(?<!\\)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), math: null });
    parts.push({ text: m[0], math: (m[1] ?? m[2] ?? m[3] ?? m[4]).trim() });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), math: null });
  return parts;
}

const cache = new Map<string, string>();

function renderMath(tex: string) {
  let html = cache.get(tex);
  if (html === undefined) {
    try {
      // trust: false (the default) keeps \href, \includegraphics etc. from doing anything.
      html = katex.renderToString(tex, { throwOnError: false, strict: "ignore", output: "html" });
    } catch {
      html = escapeHtml(tex);
    }
    if (cache.size > 5000) cache.clear();
    cache.set(tex, html);
  }
  return html;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Text outside math: italic/bold commands become <em>/<strong>, the rest of the markup is dropped. */
function TextPart({ text, renderText }: { text: string; renderText: (s: string) => ReactNode }) {
  const re = /\\(textit|emph|textsl|it|textbf|bf|textrm|textsc|texttt|mathrm)\s*\{([^{}]*)\}/g;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(renderText(cleanText(text.slice(last, m.index))));
    const inner = renderText(cleanText(m[2]));
    out.push(
      ["textbf", "bf"].includes(m[1]) ? (
        <strong key={m.index}>{inner}</strong>
      ) : ["textit", "emph", "textsl", "it"].includes(m[1]) ? (
        <em key={m.index}>{inner}</em>
      ) : (
        <span key={m.index}>{inner}</span>
      ),
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(renderText(cleanText(text.slice(last))));
  return <>{out.map((n, i) => (typeof n === "string" ? n : <span key={i}>{n}</span>))}</>;
}

function cleanText(s: string) {
  return s
    .replace(/\\([%&#_$])/g, "$1")
    .replace(/---/g, "\u2014")
    .replace(/--/g, "\u2013")
    .replace(/``/g, "\u201c")
    .replace(/''/g, "\u201d")
    .replace(/\\ /g, " ");
}

/** Plain-text version for tooltips, <title>, and search: math stays as its TeX source minus the $. */
export function plainTitle(text: string) {
  return splitMath(text)
    .map((p) => (p.math === null ? cleanText(p.text.replace(/\\(?:textit|emph|textbf|textrm)\s*\{([^{}]*)\}/g, "$1")) : p.math))
    .join("");
}
