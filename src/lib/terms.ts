/**
 * Which list a term came from. "term" is a key term (or anything typed in the search box) and is
 * matched in the text; the method kinds are labels from the digest ("Light curve modeling") that
 * may not appear word for word, so they match the paper's detected methods.
 */
export const TERM_KINDS = ["term", "method", "ml", "data", "software"] as const;
export type TermKind = (typeof TERM_KINDS)[number];

export const KIND_LABELS: Record<TermKind, string> = {
  term: "Key term",
  method: "Method",
  ml: "Machine learning",
  data: "Data",
  software: "Software",
};

/** Link to the page listing papers about a term. */
export function termHref(term: string, kind: TermKind = "term") {
  const p = new URLSearchParams({ q: term });
  if (kind !== "term") p.set("kind", kind);
  return `/terms?${p}`;
}
