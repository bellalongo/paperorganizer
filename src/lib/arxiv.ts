import "server-only";
import { XMLParser } from "fast-xml-parser";

const ARXIV_API = "https://export.arxiv.org/api/query";

export type ArxivPaper = {
  id: string; // without version, e.g. "2412.01234"
  version: string | null; // e.g. "v1"
  title: string;
  abstract: string;
  authors: string[];
  primaryCategory: string | null;
  categories: string[];
  absUrl: string;
  pdfUrl: string | null;
  publishedAt: Date;
  updatedAt: Date | null;
};

type FetchOptions = {
  categories: string[];
  /** Only papers submitted in the last N days. Omit to just take the newest. */
  days?: number;
  maxResults?: number;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => ["entry", "author", "link", "category"].includes(name),
});

type Attr = Record<string, string>;
type AtomEntry = {
  id: string;
  title: string;
  summary: string;
  published: string;
  updated?: string;
  author?: { name: string }[];
  link?: Attr[];
  category?: Attr[];
  "arxiv:primary_category"?: Attr;
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** YYYYMMDDHHMM in UTC, the format arXiv's submittedDate filter expects. */
function arxivDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

export async function fetchArxivPapers({
  categories,
  days,
  maxResults = 2000,
}: FetchOptions): Promise<ArxivPaper[]> {
  if (categories.length === 0) return [];

  let query = categories.map((c) => `cat:${c}`).join(" OR ");
  if (days) {
    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    query = `(${query}) AND submittedDate:[${arxivDate(from)} TO ${arxivDate(now)}]`;
  }

  const params = new URLSearchParams({
    search_query: query,
    sortBy: "submittedDate",
    sortOrder: "descending",
    start: "0",
    max_results: String(maxResults),
  });

  const res = await fetch(`${ARXIV_API}?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`arXiv API returned ${res.status}`);

  const feed = parser.parse(await res.text())?.feed;
  const entries: AtomEntry[] = feed?.entry ?? [];

  return entries.map((e) => {
    const rawId = String(e.id).split("/abs/")[1] ?? String(e.id);
    const match = rawId.match(/^(.*?)(v\d+)?$/);
    const links = e.link ?? [];
    return {
      id: match?.[1] ?? rawId,
      version: match?.[2] ?? null,
      title: clean(String(e.title)),
      abstract: clean(String(e.summary)),
      authors: (e.author ?? []).map((a) => clean(String(a.name))),
      primaryCategory: e["arxiv:primary_category"]?.["@_term"] ?? null,
      categories: (e.category ?? []).map((c) => c["@_term"]),
      absUrl: links.find((l) => l["@_rel"] === "alternate")?.["@_href"] ?? `https://arxiv.org/abs/${rawId}`,
      pdfUrl: links.find((l) => l["@_title"] === "pdf")?.["@_href"] ?? null,
      publishedAt: new Date(e.published),
      updatedAt: e.updated ? new Date(e.updated) : null,
    };
  });
}
