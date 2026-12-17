import "server-only";
import { count, inArray, isNotNull, and } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildCorpus, localDigest, type Corpus, type LocalDigest } from "./local-digest";

// Word statistics across every stored paper; rebuilt when the number of papers changes by >5%.
let corpus: { at: number; size: number; value: Corpus } | null = null;
// Digest per paper, computed once (they only depend on the paper text and the corpus).
const cache = new Map<string, LocalDigest>();

async function getCorpus(): Promise<Corpus> {
  const [{ n }] = await db.select({ n: count() }).from(schema.papers);
  if (!corpus || Math.abs(n - corpus.size) > corpus.size * 0.05) {
    const rows = await db.select({ title: schema.papers.title, abstract: schema.papers.abstract }).from(schema.papers);
    corpus = { at: Date.now(), size: n, value: buildCorpus(rows) };
    cache.clear();
  }
  return corpus.value;
}

/**
 * Free local digests (key terms, methods, key sentences) for the given papers. Where we've already
 * downloaded a paper's full text, its key terms and methods come from the whole paper.
 */
export async function getLocalDigests(papers: { id: string; title: string; abstract: string }[]) {
  const c = await getCorpus();
  const out = new Map<string, LocalDigest>();
  for (const p of papers) {
    let d = cache.get(p.id);
    if (!d) {
      d = localDigest(p, c);
      if (cache.size > 20_000) cache.clear();
      cache.set(p.id, d);
    }
    out.set(p.id, d);
  }

  const ids = papers.map((p) => p.id);
  for (let i = 0; i < ids.length; i += 500) {
    const rows = await db
      .select({ id: schema.paperInsights.paperId, keywords: schema.paperInsights.textKeywords, methods: schema.paperInsights.textMethods })
      .from(schema.paperInsights)
      .where(and(inArray(schema.paperInsights.paperId, ids.slice(i, i + 500)), isNotNull(schema.paperInsights.textKeywords)));
    for (const r of rows) {
      const d = out.get(r.id)!;
      out.set(r.id, {
        ...d,
        keywords: r.keywords?.length ? r.keywords : d.keywords,
        methods: r.methods ? { ...r.methods, software: r.methods.software ?? [] } : d.methods,
      });
    }
  }
  return out;
}

/** Key terms and methods from a paper's full text (plus its title and abstract). */
export async function fullTextDigest(paper: { title: string; abstract: string }, body: string) {
  const d = localDigest({ ...paper, body }, await getCorpus());
  return { keywords: d.keywords, methods: d.methods };
}
