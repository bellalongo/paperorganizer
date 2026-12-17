/**
 * Scores how relevant a paper is to you. Pure function: no DB access, easy to tune.
 *
 *   keyword in title     +3 per keyword
 *   keyword in abstract  +1 per keyword
 *   flagged author       +5 per author
 *   author you've read   +2 per author (not already flagged)
 */
export const WEIGHTS = {
  titleKeyword: 3,
  abstractKeyword: 1,
  flaggedAuthor: 5,
  readAuthor: 2,
} as const;

export type ScoredAuthor = { id: number; name: string; flagged: boolean; readCount: number };

export type Reason =
  | { kind: "keyword"; keyword: string; inTitle: boolean }
  | { kind: "flagged"; name: string }
  | { kind: "read"; name: string; count: number };

export function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word, case-insensitive match. "GAN" matches "GANs" but not "organ". */
export function keywordRegex(keyword: string, flags = "i") {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(keyword)}`, `${flags}u`);
}

export function scorePaper(
  paper: { title: string; abstract: string },
  authors: ScoredAuthor[],
  keywords: string[],
): { score: number; reasons: Reason[] } {
  let score = 0;
  const reasons: Reason[] = [];

  for (const keyword of keywords) {
    const re = keywordRegex(keyword);
    const inTitle = re.test(paper.title);
    const inAbstract = re.test(paper.abstract);
    if (inTitle) score += WEIGHTS.titleKeyword;
    if (inAbstract) score += WEIGHTS.abstractKeyword;
    if (inTitle || inAbstract) reasons.push({ kind: "keyword", keyword, inTitle });
  }

  for (const a of authors) {
    if (a.flagged) {
      score += WEIGHTS.flaggedAuthor;
      reasons.push({ kind: "flagged", name: a.name });
    } else if (a.readCount > 0) {
      score += WEIGHTS.readAuthor;
      reasons.push({ kind: "read", name: a.name, count: a.readCount });
    }
  }

  return { score, reasons };
}
