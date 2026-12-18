/**
 * Define a term from a paper's own text (one string per page, from the PDF).
 *
 * Finds the sentence where the paper defines it ("X is…", "we define X as…", "where X is…",
 * "Y, known as X", "Y (X)") and pulls out just the defining phrase, e.g.
 *   "…the forming proto-neutron star (PNS) exceeds…"  →  PNS: "Proto-neutron star"
 *   "The Toomre parameter Q is a measure of disk stability, which…"  →  "A measure of disk stability"
 * The sentence itself is kept as context. Works in the browser and on the server.
 */

export type FoundDefinition = {
  /** A short definition pulled from the paper, or null if the paper never really defines it. */
  definition: string | null;
  /** What an acronym stands for, if the paper spells it out. */
  expansion: string | null;
  /** The sentence it came from (or the first one that mentions the term). */
  context: string;
  page: number;
};

/** Where a saved term's definition came from. */
export const SOURCE_LABEL = {
  paper: "from this paper",
  uat: "from the Unified Astronomy Thesaurus",
  wikipedia: "from Wikipedia",
  you: "your definition",
} as const;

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

/** Trim a defining phrase at the end of its clause and tidy it into a definition. */
function clause(raw: string): string | null {
  let s = raw
    .replace(/^\s*(?:defined\s+(?:as|by)|given\s+by|simply|just|essentially|basically|usually|typically|often|commonly|generally)\s+/i, "")
    .replace(/\s*\[[\d,\s–-]+\]/g, "") // [12-21] citations
    .replace(/\s*\((?:e\.g\.|see|cf\.|[\p{Lu}][\p{L}-]+(?: et al\.)?,? \d{4})[^)]*\)/gu, ""); // (see …), (Smith 2020)
  // End of the clause: sentence end, semicolon, a new clause, or a parenthetical aside.
  const stop = s.search(/[.;:](?:\s|$)|\s(?:which|whereas|while|but|although|so that|and thus|and therefore|and we|and is|and are|as shown|see)\s|,\s(?:and|which|where|while|but|as|so|with|we)\s|\s\(|\s—|\s–\s/);
  if (stop > 0) s = s.slice(0, stop);
  s = s.replace(/[\s,]+$/, "").trim();
  const words = s.split(/\s+/);
  if (words.length < 2 || s.length < 8) return null;
  if (words.length > 30) s = `${words.slice(0, 30).join(" ")}…`;
  // Mostly symbols/numbers isn't a definition.
  const real = s.match(/\p{L}{3,}/gu)?.length ?? 0;
  if (real < 3 || real / words.length < 0.6) return null;
  return s[0].toUpperCase() + s.slice(1);
}

/** "…the forming proto-neutron star (PNS)" → "proto-neutron star": the words whose initials spell the acronym. */
function expandAcronym(before: string, acronym: string): string | null {
  const letters = acronym.replace(/s$/, "").replace(/[^A-Za-z]/g, "").toLowerCase();
  const words = before.trim().split(/\s+/).slice(-12);
  // Walk back word by word; hyphenated words can contribute one initial per part.
  for (let n = 1; n <= words.length; n++) {
    const phrase = words.slice(-n);
    // Small words ("difference of lepton number" = DLN) usually don't count.
    const content = (ws: string[]) => ws.filter((w) => /\p{L}/u.test(w) && !/^(?:of|the|and|in|for|to|on|a|an)$/i.test(w));
    const first = (ws: string[]) => ws.map((w) => w.replace(/^[^\p{L}]+/u, "")[0]?.toLowerCase() ?? "").join("");
    const initials = first(content(phrase.flatMap((w) => w.split("-"))));
    const wordInitials = first(content(phrase));
    if (initials === letters || wordInitials === letters) {
      const out = phrase.join(" ").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
      if (/^(?:the|a|an|of|and|in|for|to|our|this|these|their|its)$/i.test(out.split(" ")[0])) continue;
      return out;
    }
    if (phrase.length > letters.length + 3) break;
  }
  return null;
}

type Candidate = { context: string; page: number; score: number; definition: string | null; expansion: string | null };

export function findDefinition(rawTerm: string, pages: string[], depth = 0): FoundDefinition | null {
  const term = rawTerm.replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");
  if (!term || term.length > 120) return null;
  const acronym = /^[A-Z0-9][A-Za-z0-9-]*[A-Z][A-Za-z0-9-]*s?$/.test(term) && term.length <= 10 && !/\s/.test(term);
  const bare = acronym ? term.replace(/s$/, "") : term;
  // Flexible whitespace and hyphens, optional plural, word boundaries (letters/digits).
  const body = escape(bare).replace(/\\?\s+/g, "\\s+").replace(/(\\-)/g, "[-\\s]?");
  const t = `(?<![\\p{L}\\p{N}])${body}(?:e?s)?(?![\\p{L}\\p{N}])`;
  const flags = acronym ? "u" : "iu";
  const mention = new RegExp(t, flags);
  const paren = `\\s*(?:\\([^)]{0,60}\\)\\s*)?,?`;

  /** Each pattern: how strongly it signals a definition, and how to pull the definition out of the match. */
  const patterns: { re: RegExp; score: number; take: (m: RegExpMatchArray, s: string) => Partial<Candidate> }[] = [
    // "Active galactic nuclei (AGN)": what an acronym stands for.
    ...(acronym
      ? [
          {
            re: new RegExp(`([^()]{0,120})\\(\\s*${body}s?\\s*[;,)]`, "u"),
            score: 6,
            take: (m: RegExpMatchArray) => ({ expansion: expandAcronym(m[1], term) }),
          },
        ]
      : []),
    { re: new RegExp(`(?:we\\s+define|define)\\s+(?:the\\s+)?${t}${paren}\\s+(?:as|to\\s+be)\\s+(.+)`, flags), score: 6, take: (m) => ({ definition: clause(m[1]) }) },
    { re: new RegExp(`${t}${paren}\\s+(?:is|are)\\s+defined\\s+(?:as|by)\\s+(.+)`, flags), score: 6, take: (m) => ({ definition: clause(m[1]) }) },
    {
      re: new RegExp(`${t}${paren}\\s+(?:refers?\\s+to|denotes?|describes?|represents?|means|measures|quantifies|characteri[sz]es|corresponds?\\s+to|is\\s+a\\s+measure\\s+of)\\s+(.+)`, flags),
      score: 5,
      take: (m) => ({ definition: clause(m[1]) }),
    },
    // "a ring of debris, known as the X" → the phrase before "known as".
    {
      re: new RegExp(`((?:\\S+\\s+){2,12}?)\\s*,?\\s*(?:known|referred\\s+to)\\s+as\\s+(?:the\\s+|an?\\s+)?${t}`, flags),
      score: 4,
      take: (m) => ({ definition: clause(m[1].replace(/^.*?(?:,|\b(?:of|is|are|was|were|by|with|from)\b)\s+/i, "")) }),
    },
    {
      re: new RegExp(`((?:\\S+\\s+){2,10}?)\\s*,?\\s*(?:called|termed|dubbed)\\s+(?:the\\s+|an?\\s+)?${t}`, flags),
      score: 4,
      take: (m) => ({ definition: clause(m[1].replace(/^.*?(?:,|\b(?:of|is|are|was|were|by|with|from)\b)\s+/i, "")) }),
    },
    // Apposition: "X, a population of …," / "X (i.e., …)"
    { re: new RegExp(`${t}\\s*,\\s+((?:i\\.\\s?e\\.,?\\s+)?(?:a|an)\\s+[^,]{8,160}),`, flags), score: 3, take: (m) => ({ definition: clause(m[1].replace(/^i\.\s?e\.,?\s+/, "")) }) },
    { re: new RegExp(`${t}\\s*\\(\\s*i\\.\\s?e\\.,?\\s+([^)]{6,160})\\)`, flags), score: 3, take: (m) => ({ definition: clause(m[1]) }) },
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
  // Citations, captions, and equation-heavy text make poor context.
  const citation = /arXiv:|\bdoi\b|Phys\.\s*Rev|\bApJ\b|\bMNRAS\b|\bA&A\b|\bAJ\b\s*,\s*\d/;
  const mathy = (s: string) => {
    const tokens = s.split(/\s+/);
    return tokens.filter((w) => w.length === 1 || /[=≃≪≫∼±×∂μν]/.test(w)).length / tokens.length > 0.25;
  };

  let best: Candidate | null = null;
  let expansion: string | null = null;
  let first: Candidate | null = null;
  let any: Candidate | null = null;
  let seen = 0;
  for (let p = 0; p <= Math.min(refPage, pages.length - 1); p++) {
    const text = p === refPage && refAt >= 0 ? pages[p].slice(0, refAt) : pages[p];
    for (const s of sentences(text)) {
      if (!mention.test(s)) continue;
      seen++;
      const plain = !citation.test(s) && !mathy(s) && s.length <= 450;
      any ??= { context: s, page: p + 1, score: 0, definition: null, expansion: null };
      if (plain) first ??= { context: s, page: p + 1, score: 0, definition: null, expansion: null };
      for (const { re, score: base, take } of patterns) {
        const m = s.match(re);
        if (!m) continue;
        const got = take(m, s);
        if (got.expansion) expansion ??= got.expansion;
        if (!got.definition || !plain) continue; // definitions from equations or citations are rarely right
        let score = base + (seen <= 3 ? 1 : 0) - (plain ? 0 : 2);
        if (/^\s*(?:Figure|Fig\.|Table)\s*\d/i.test(s)) score -= 2; // captions describe, rarely define
        if (!best || score > best.score) best = { context: s, page: p + 1, score, definition: got.definition, expansion: null };
      }
    }
  }

  // An acronym: define what it stands for, if the paper defines that.
  if (acronym && expansion && !best && depth === 0) {
    const inner = findDefinition(expansion, pages, depth + 1);
    if (inner?.definition) return { ...inner, expansion };
  }
  const pick = best ?? first ?? any;
  if (!pick) return null;
  const context = pick.context.length > 600 ? `${pick.context.slice(0, 597).replace(/\s+\S*$/, "")}…` : pick.context;
  return { definition: best?.definition ?? null, expansion, context, page: pick.page };
}
