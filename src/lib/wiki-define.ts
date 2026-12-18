import "server-only";

/** Words that show a Wikipedia article is about astronomy/physics, not another field's use of the term. */
const ASTRO =
  /\b(?:astro\w*|stars?|stellar|galax\w*|planet\w*|solar|sun|universe|cosm\w*|orbit\w*|telescope|supernova\w*|nebula\w*|black hole|neutron|white dwarf|dwarfs?|interstellar|intergalactic|redshift|spectr\w*|luminos\w*|gravit\w*|accretion|plasma|magnetic|radiation|photons?|neutrinos?|particle|physics|quantum|relativ\w*|dark matter|dark energy|exoplanet\w*|comet\w*|asteroid\w*|moons?|light curve|wavelength|emission|absorption|magnitude|observator\w*|survey|interferomet\w*)\b/i;

type Result = { text: string } | "missing" | "off-topic";

async function summary(title: string): Promise<Result> {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, "_"))}`;
  const get = () =>
    fetch(url, { headers: { "User-Agent": "winnow (local research app)" }, signal: AbortSignal.timeout(4_000), cache: "no-store" }).catch(
      () => null,
    );
  let res = await get();
  if (res?.status === 429) {
    await new Promise((r) => setTimeout(r, 1_200)); // rate limited: one polite retry
    res = await get();
  }
  if (!res?.ok) return "missing";
  const d = (await res.json().catch(() => null)) as { type?: string; extract?: string; description?: string } | null;
  if (!d?.extract) return "missing";
  if (d.type !== "standard" || !ASTRO.test(`${d.description ?? ""} ${d.extract}`)) return "off-topic";
  // The first sentence (two if the first is very short).
  const sentences = d.extract.split(/(?<=[.!?])\s+(?=[A-Z])/);
  let out = sentences[0];
  if (out.length < 80 && sentences[1]) out += ` ${sentences[1]}`;
  return { text: out.length > 400 ? `${out.slice(0, 397).replace(/\s+\S*$/, "")}…` : out };
}

/** A short definition from Wikipedia, only if the article is about astronomy or physics. */
export async function wikiDefinition(...names: (string | null)[]): Promise<string | null> {
  const tried = new Set<string>();
  for (const name of names) {
    if (!name || name.length > 80) continue;
    // As written, then singular ("electron fractions" → "electron fraction").
    for (const n of [name, name.replace(/(?<=\w{3})s$/, "")]) {
      if (tried.has(n.toLowerCase())) continue;
      tried.add(n.toLowerCase());
      const r = await summary(n);
      if (typeof r === "object") return r.text;
      // An article about something else with the same name: try the astronomy one.
      if (r === "off-topic") {
        const a = await summary(`${n} (astronomy)`);
        if (typeof a === "object") return a.text;
      }
    }
  }
  return null;
}
