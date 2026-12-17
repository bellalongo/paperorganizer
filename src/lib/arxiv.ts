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

  return queryApi({
    search_query: query,
    sortBy: "submittedDate",
    sortOrder: "descending",
    start: "0",
    max_results: String(maxResults),
  });
}

/**
 * Today's listing, exactly as arXiv announced it (new submissions + cross-lists, no replacements).
 * The search API filters by submission date, which lags the daily announcement, so we take the
 * ids from the RSS feed and then look up full metadata.
 */
export async function fetchTodaysListing(categories: string[]): Promise<ArxivPaper[]> {
  // RSS accepts "astro-ph" for the whole archive, or "astro-ph.SR+astro-ph.EP" for subfields.
  const feedName = categories.map((c) => c.replace(/\.\*$/, "")).join("+");
  const res = await politeFetch(`https://rss.arxiv.org/rss/${feedName}`);

  const items: { link?: string; "arxiv:announce_type"?: string }[] =
    rssParser.parse(await res.text())?.rss?.channel?.item ?? [];
  const ids = items
    .filter((i) => ["new", "cross"].includes(String(i["arxiv:announce_type"] ?? "").trim()))
    .map((i) => String(i.link ?? "").split("/abs/")[1])
    .filter(Boolean);

  const papers: ArxivPaper[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    if (i > 0) await sleep(3000); // arXiv asks for 3 s between API calls
    const batch = ids.slice(i, i + BATCH);
    papers.push(...(await queryApi({ id_list: batch.join(","), max_results: String(batch.length) })));
  }
  return papers;
}

/** fetch that backs off when arXiv says it's busy (429/503), honoring Retry-After. */
async function politeFetch(url: string, attempts = 4): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) return res;
    const busy = res.status === 429 || res.status === 503;
    if (!busy || attempt >= attempts) {
      throw new Error(
        busy ? "arXiv is rate-limiting requests right now. Try again in a minute." : `arXiv returned ${res.status}`,
      );
    }
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 30) * 1000 : 3000 * 2 ** attempt);
  }
}

const BATCH = 200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rssParser = new XMLParser({ isArray: (name) => name === "item" });

async function queryApi(params: Record<string, string>): Promise<ArxivPaper[]> {
  const res = await politeFetch(`${ARXIV_API}?${new URLSearchParams(params)}`);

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
