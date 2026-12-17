import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalizeName } from "./sync";

/**
 * Author profiles from OpenAlex (free, open scholarly database; no key needed). arXiv doesn't publish
 * affiliations reliably, so this is where the institution and research topics come from.
 * Only the author's name is sent.
 */

const API = "https://api.openalex.org/authors";
const MAX_AGE_MS = 30 * 24 * 3600_000;
const inFlight = new Map<number, Promise<schema.AuthorProfile>>();

type OpenAlexAuthor = {
  id: string;
  display_name: string;
  display_name_alternatives?: string[];
  works_count?: number;
  cited_by_count?: number;
  summary_stats?: { h_index?: number };
  last_known_institutions?: { display_name: string }[];
  topics?: { display_name: string; count?: number; field?: { display_name: string } }[];
};

export async function getAuthorProfile(author: { id: number; name: string }): Promise<schema.AuthorProfile> {
  const [cached] = await db.select().from(schema.authorProfiles).where(eq(schema.authorProfiles.authorId, author.id));
  if (cached && Date.now() - cached.fetchedAt.getTime() < MAX_AGE_MS) return cached;

  const pending = inFlight.get(author.id);
  if (pending) return pending;
  const job = lookup(author)
    .catch(() => cached ?? null) // network trouble: keep the old profile if we have one
    .then(async (profile) => {
      if (!profile) throw new Error("OpenAlex unavailable");
      if (profile !== cached) {
        await db
          .insert(schema.authorProfiles)
          .values(profile)
          .onConflictDoUpdate({ target: schema.authorProfiles.authorId, set: profile });
      }
      return profile;
    })
    .finally(() => inFlight.delete(author.id));
  inFlight.set(author.id, job);
  return job;
}

async function lookup(author: { id: number; name: string }): Promise<schema.AuthorProfile> {
  const params = new URLSearchParams({
    search: author.name,
    per_page: "10",
    select: "id,display_name,display_name_alternatives,works_count,cited_by_count,summary_stats,last_known_institutions,topics",
  });
  const res = await fetch(`${API}?${params}`, {
    headers: { "User-Agent": "paper-organizer (local research app)" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
  const candidates: OpenAlexAuthor[] = (await res.json()).results ?? [];

  const best = candidates
    .map((c) => ({ c, ...score(author.name, c) }))
    .filter((x) => x.nameScore > 0)
    .sort((a, b) => b.total - a.total)[0];

  const empty = {
    authorId: author.id,
    externalId: null,
    displayName: null,
    institutions: [],
    topics: [],
    worksCount: null,
    citedBy: null,
    hIndex: null,
    url: null,
    confidence: null,
    fetchedAt: new Date(),
  } satisfies schema.AuthorProfile;
  if (!best) return empty;

  const c = best.c;
  return {
    ...empty,
    externalId: c.id,
    displayName: c.display_name,
    institutions: (c.last_known_institutions ?? []).map((i) => i.display_name).slice(0, 3),
    topics: (c.topics ?? []).map((t) => t.display_name).slice(0, 5),
    worksCount: c.works_count ?? null,
    citedBy: c.cited_by_count ?? null,
    hIndex: c.summary_stats?.h_index ?? null,
    url: c.id, // e.g. https://openalex.org/A5023888391 (opens the profile)
    confidence: best.nameScore === 2 && best.astro ? "likely" : "possible",
  };
}

/** How well a candidate matches: exact name (2) or same surname + first initial (1), astronomy profile, size. */
function score(name: string, c: OpenAlexAuthor) {
  const target = normalizeName(name);
  const names = [c.display_name, ...(c.display_name_alternatives ?? [])].map(normalizeName);
  const key = (n: string) => {
    const parts = n.split(" ").filter(Boolean);
    return `${parts.at(-1)} ${parts[0]?.[0] ?? ""}`;
  };
  const nameScore = names.includes(target) ? 2 : names.some((n) => key(n) === key(target)) ? 1 : 0;
  const astro = (c.topics ?? []).some(
    (t) => t.field?.display_name === "Physics and Astronomy" && /astro|galax|stellar|star|planet|cosmo|solar|black hole|pulsar|gamma|radio|supernova/i.test(t.display_name),
  );
  return { nameScore, astro, total: nameScore * 10 + (astro ? 8 : 0) + Math.log10((c.works_count ?? 0) + 1) };
}
