/**
 * Scores how relevant a paper is to you. Pure function: no DB access, easy to tune.
 *
 *   keyword in title     +3 per keyword
 *   keyword in abstract  +1 per keyword
 *   flagged author       +5 per author
 *   author you've read   +2 per author (not already flagged)
 *
 * The points are then mapped onto a 0–100 relevance score with diminishing returns:
 * one keyword in the title and abstract (4 pts) ≈ 55, a flagged author plus a keyword ≈ 85.
 */
export const WEIGHTS = {
  titleKeyword: 3,
  abstractKeyword: 1,
  flaggedAuthor: 5,
  readAuthor: 2,
} as const;

export type ScoredAuthor = { id: number; name: string; flagged: boolean; readCount: number };

export type Reason = { points: number } & (
  | { kind: "keyword"; keyword: string; inTitle: boolean }
  | { kind: "flagged"; name: string }
  | { kind: "read"; name: string; count: number }
);

/** Points → 0–100. Never 100: there's always room for a more relevant paper. */
export const relevanceFromPoints = (points: number) => Math.min(99, Math.round(100 * (1 - Math.exp(-points / 5))));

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
): { score: number; relevance: number; reasons: Reason[] } {
  let score = 0;
  const reasons: Reason[] = [];

  for (const keyword of keywords) {
    const re = keywordRegex(keyword);
    const inTitle = re.test(paper.title);
    const inAbstract = re.test(paper.abstract);
    const points = (inTitle ? WEIGHTS.titleKeyword : 0) + (inAbstract ? WEIGHTS.abstractKeyword : 0);
    score += points;
    if (points) reasons.push({ kind: "keyword", keyword, inTitle, points });
  }

  for (const a of authors) {
    if (a.flagged) {
      score += WEIGHTS.flaggedAuthor;
      reasons.push({ kind: "flagged", name: a.name, points: WEIGHTS.flaggedAuthor });
    } else if (a.readCount > 0) {
      score += WEIGHTS.readAuthor;
      reasons.push({ kind: "read", name: a.name, count: a.readCount, points: WEIGHTS.readAuthor });
    }
  }

  return { score, relevance: relevanceFromPoints(score), reasons };
}
