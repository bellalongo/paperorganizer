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

/**
 * Headings that end up glued to the next sentence in PDF text: "…Kyoto, Japan ABSTRACT Prior to…",
 * "…(1668) 1. INTRODUCTION Some…", "I. INTRODUCTION The…", "1 Introduction Dark photons…".
 */
const HEADING = new RegExp(
  [
    String.raw`\b(?:ABSTRACT|Abstract)\s*[:.—-]?\s+`,
    // Numbered all-caps section headings ("3. METHODS: TRANSIT IDENTIFICATION, FITS, AND SIGNIFICANCE").
    String.raw`(?:^|\s)(?:\d+(?:\.\d+)*\.?|[IVX]+\.)\s+[A-Z][A-Z0-9&:,'’ -]*[A-Z]\s+(?=\p{Lu}\p{Ll})`,
    // A heading left at the start of a sentence once its number was split off ("INTRODUCTION Some…").
    String.raw`^(?:[A-Z&:,'’-]+\s+){0,5}(?:INTRODUCTION|OBSERVATIONS?|DATA|METHODS?|RESULTS|DISCUSSION|CONCLUSIONS?|SUMMARY|ANALYSIS|MODELS?|BACKGROUND|APPENDIX|ACKNOWLEDGMENTS?)(?:\s+[A-Z&:,'’-]+){0,5}\s+(?=\p{Lu}\p{Ll})`,
    // Lettered appendix headings at a sentence start ("E. Comparison to previous works Some…").
    String.raw`^[A-H]\.\s+\p{Lu}\p{Ll}+(?:\s+\p{Ll}+){1,6}\s+(?=\p{Lu}\p{Ll})`,
    // Numbered mixed-case headings with a standard name ("1 Introduction", "4.2 Results").
    String.raw`(?:^|\s)\d+(?:\.\d+)*\.?\s+(?:Introduction|Methods?|Methodology|Observations?|Data|Results|Discussion|Conclusions?|Summary)\s+(?=\p{Lu})`,
  ].join("|"),
  "gu",
);

/** Drop everything up to the last heading in a sentence. */
function stripHeadings(s: string) {
  let end = -1;
  for (const m of s.matchAll(HEADING)) end = m.index! + m[0].length;
  return end > 0 ? s.slice(end) : s;
}

/** A sentence as it should be shown: without headings glued to its start. Also cleans sentences saved earlier. */
export function cleanContext(s: string) {
  return stripHeadings(s).trim();
}

/**
 * Only the body of the paper: on page 1, skip the title, authors, and affiliations (everything before
 * the abstract); on every page, skip running headers ("Draft version…", "Typeset using…", "2 Inoue et al.").
 */
function bodyText(pages: string[]): string[] {
  return pages.map((text, i) => {
    let t = text
      .replace(/Draft version [A-Z][a-z]+ \d{1,2}, \d{4}/g, " ")
      .replace(/Typeset using .{0,40}?(?:AASTeX\d*|style)/g, " ")
      .replace(/Preprint typeset using .{0,40}?(?:style|v\d[\d.]*)/g, " ");
    // The keyword list under the abstract ("Keywords: Wolf-Rayet stars (1806), …") up to the first section.
    t = t.replace(/\b(?:Keywords|Key words|Unified Astronomy Thesaurus concepts)\s*:[\s\S]*?(?=(?:\b\d+\.?|\b[IVX]+\.)\s+(?:INTRODUCTION|Introduction)\b)/, " ");
    if (i === 0) {
      const abstract = t.search(/\b(?:ABSTRACT|Abstract)\b/);
      if (abstract >= 0 && abstract < 4000) t = t.slice(abstract);
    } else {
      // Page number and running head at the top of the page.
      t = t.replace(/^\s*\d{1,3}\s+(?:(?:\p{Lu}[\p{L}'’-]+\s+){1,3}(?:et al\.|&\s+\p{Lu}[\p{L}'’-]+)\s+)?/u, "");
    }
    return t.replace(/\s+/g, " ").trim();
  });
}

function sentences(page: string): string[] {
  return page
    // Not after initials ("J. Smith"), "et al.", "e.g.", "i.e.", "Fig.", "Eq.", "Sect.", "vs.".
    .split(/(?<=[.!?])(?<!(?:^|[\s(])\p{Lu}\.)(?<!\b(?:al|e\.g|i\.e|Fig|Figs|Eq|Eqs|Sect|Sec|Ref|Refs|vs|cf)\.)\s+(?=[\p{Lu}(\[])/u)
    .map((s) => stripHeadings(s).trim())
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

/**
 * "…helium-rich circumstellar material (CSM)" → "circumstellar material": the shortest run of words
 * before the parenthesis that spells the acronym (Schwartz & Hearst 2003: match letters right to
 * left, the first one at the start of a word; one word may give several letters).
 */
function expandAcronym(before: string, acronym: string): string | null {
  const letters = acronym.replace(/s$/, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (letters.length < 2) return null;
  const words = before.trim().split(/\s+/).slice(-Math.min(letters.length + 5, letters.length * 2));
  for (let n = 1; n <= words.length; n++) {
    const phrase = words.slice(-n).join(" ").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
    const text = phrase.toLowerCase();
    let li = letters.length - 1;
    let ti = text.length - 1;
    while (li >= 0 && ti >= 0) {
      const c = letters[li];
      // The acronym's first letter must start a word; others can be anywhere.
      if (text[ti] === c && (li > 0 || ti === 0 || !/[a-z0-9]/.test(text[ti - 1]))) li--;
      ti--;
    }
    if (li >= 0) continue;
    // The phrase must start where the first letter matched (no leading extra words).
    if (ti >= 0 && /[a-z0-9]/.test(text.slice(0, ti + 1).replace(/[\s-]+$/, "").slice(-1))) continue;
    if (/^(?:the|a|an|of|and|in|for|to|our|this|these|their|its)\b/i.test(phrase)) continue;
    return phrase;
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
  const body = escape(bare).replace(/\\?\s+/g, "\\s+").replace(/[-–—]/g, "[-–—\\s]?");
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

  pages = bodyText(pages);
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
  const citation = /arXiv:|\bdoi\b|Phys\.\s*Rev|\bApJ\b|\bMNRAS\b|\bA&A\b|\bAJ\b\s*,\s*\d|Typeset using|Draft version|Preprint typeset|Corresponding author|@\w+\./;
  const mathy = (s: string) => {
    const tokens = s.split(/\s+/);
    return tokens.filter((w) => w.length === 1 || /[=≃≪≫∼±×∂μν]/.test(w)).length / tokens.length > 0.25;
  };

  let best: Candidate | null = null;
  /** For an acronym: the sentence that spells it out. */
  let expansionContext: { context: string; page: number } | null = null;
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
        if (got.expansion) {
          expansion ??= got.expansion;
          if (plain) expansionContext ??= { context: s, page: p + 1 };
        }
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
  // The sentence to show: where an acronym is spelled out, else a clearly defining sentence, else the first use.
  const pick = expansionContext ?? (best && best.score >= 5 ? best : null) ?? first ?? any;
  if (!pick) return null;
  const context = pick.context.length > 600 ? `${pick.context.slice(0, 597).replace(/\s+\S*$/, "")}…` : pick.context;
  return { definition: best?.definition ?? null, expansion, context, page: pick.page };
}
