import "server-only";
import { count } from "drizzle-orm";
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

/** Free local digests (relevant words, methods, key sentences) for the given papers. */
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
  return out;
}
