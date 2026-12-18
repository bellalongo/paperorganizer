/**
 * Find where a paper defines a term, from the paper's own text (one string per page, from the PDF).
 * Looks for defining sentences ("X is…", "we define X as…", "where X is…", "… (X)") and falls back to
 * the first sentence that mentions it. Works in the browser and on the server.
 */

export type FoundDefinition = { text: string; page: number };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Undo PDF line-break hyphenation and squeeze whitespace. */
export function tidyPdfText(s: string) {
  return s
    .replace(/(\p{Ll})-\s+(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

function sentences(page: string): string[] {
  return page
    // Not after initials ("J. Smith"), "et al.", "e.g.", "i.e.", "Fig.", "Eq.", "Sect.", "vs.".
    .split(/(?<=[.!?])(?<!(?:^|[\s(])\p{Lu}\.)(?<!\b(?:al|e\.g|i\.e|Fig|Figs|Eq|Eqs|Sect|Sec|Ref|Refs|vs|cf)\.)\s+(?=[\p{Lu}(\[])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);
}

export function findDefinition(rawTerm: string, pages: string[]): FoundDefinition | null {
  const term = rawTerm.replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");
  if (!term || term.length > 120) return null;
  const acronym = /^[A-Z0-9][A-Za-z0-9-]*[A-Z][A-Za-z0-9-]*s?$/.test(term) && term.length <= 10 && !/\s/.test(term);
  const bare = acronym ? term.replace(/s$/, "") : term;
  // Flexible whitespace, optional plural, word boundaries (letters/digits).
  const body = escape(bare).replace(/\\?\s+/g, "\\s+").replace(/(\\-)/g, "[-\\s]?");
  const t = `(?<![\\p{L}\\p{N}])${body}(?:e?s)?(?![\\p{L}\\p{N}])`;
  const flags = acronym ? "u" : "iu";
  const mention = new RegExp(t, flags);

  const patterns: [RegExp, number][] = [
    // "Active galactic nuclei (AGN)": the expansion of an acronym.
    ...(acronym ? ([[new RegExp(`[\\p{L}-]{3,}(?:\\s+[\\p{L}-]+){0,6}\\s*\\(\\s*${body}s?\\s*[;,)]`, "u"), 6]] as [RegExp, number][]) : []),
    // "X is/are/refers to/denotes …", allowing "X (Y)," in between.
    [new RegExp(`${t}\\s*(?:\\([^)]{0,60}\\)\\s*)?,?\\s+(?:is|are)\\s+(?:defined|given|the|a|an|when|that|which|usually|typically|commonly|generally)\\b`, flags), 5],
    [new RegExp(`${t}\\s*(?:\\([^)]{0,60}\\)\\s*)?,?\\s+(?:refers?\\s+to|denotes?|describes?|represents?|means|measures?|quantifies|characteri[sz]es|corresponds?\\s+to)\\b`, flags), 5],
    [new RegExp(`(?:we\\s+define|defined\\s+as|define\\s+(?:the\\s+)?)\\s*(?:the\\s+)?${t}`, flags), 5],
    [new RegExp(`${t}\\s*,?\\s+(?:is\\s+)?defined\\s+(?:as|by|in)\\b`, flags), 5],
    [new RegExp(`(?:known|referred\\s+to)\\s+as\\s+(?:the\\s+|an?\\s+)?${t}`, flags), 4],
    [new RegExp(`(?:called|termed|dubbed)\\s+(?:the\\s+|an?\\s+)?${t}`, flags), 4],
    [new RegExp(`\\bwhere\\s+(?:the\\s+)?${t}\\s+(?:is|are|denotes?|represents?)\\b`, flags), 4],
    [new RegExp(`${t}\\s*,\\s+(?:i\\.\\s?e\\.|which\\s+(?:is|are)|a\\s|an\\s|the\\s)`, flags), 3],
    [new RegExp(`${t}\\s+(?:is|are)\\s+`, flags), 2],
  ];

  // Ignore the reference list: from the "References" heading (or a numbered list "[1] A. Name") on.
  let refPage = pages.length;
  let refAt = -1;
  for (let i = Math.floor(pages.length / 2); i < pages.length && refAt < 0; i++) {
    const m = pages[i].search(/(?:^|\s)(?:References|REFERENCES|Bibliography)(?:\s|$)|\[1\]\s+\p{Lu}[\p{L}.-]*,?\s+\p{Lu}/u);
    if (m >= 0) {
      refPage = i;
      refAt = m;
    }
  }
  // Citations, captions, and equation-heavy text make poor definitions.
  const citation = /arXiv:|\bdoi\b|Phys\.\s*Rev|\bApJ\b|\bMNRAS\b|\bA&A\b|\bAJ\b\s*,\s*\d/;
  const mathy = (s: string) => {
    const tokens = s.split(/\s+/);
    return tokens.filter((w) => w.length === 1 || /[=≃≪≫∼±×∂μν]/.test(w)).length / tokens.length > 0.25;
  };

  let best: { text: string; page: number; score: number } | null = null;
  let first: FoundDefinition | null = null;
  let any: FoundDefinition | null = null;
  let seen = 0;
  for (let p = 0; p <= Math.min(refPage, pages.length - 1); p++) {
    const text = p === refPage && refAt >= 0 ? pages[p].slice(0, refAt) : pages[p];
    for (const s of sentences(text)) {
      if (!mention.test(s)) continue;
      seen++;
      const plain = !citation.test(s) && !mathy(s) && s.length <= 450;
      any ??= { text: s, page: p + 1 };
      if (plain) first ??= { text: s, page: p + 1 };
      let score = 0;
      for (const [re, w] of patterns) if (re.test(s)) score = Math.max(score, w);
      if (score === 0) continue;
      if (seen <= 3) score += 1; // definitions usually come at the first mentions
      if (!plain) score -= 3;
      if (/^\s*(?:Figure|Fig\.|Table)\s*\d/i.test(s)) score -= 2; // captions describe, rarely define
      if (!best || score > best.score) best = { text: s, page: p + 1, score };
    }
  }

  const pick = best && best.score >= 3 ? best : (first ?? best ?? any);
  if (!pick) return null;
  const text = pick.text.length > 600 ? `${pick.text.slice(0, 597).replace(/\s+\S*$/, "")}…` : pick.text;
  return { text, page: pick.page };
}
