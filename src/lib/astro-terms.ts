/**
 * Astronomy concepts from the Unified Astronomy Thesaurus (UAT, https://astrothesaurus.org, CC BY-SA 3.0),
 * found in a piece of text. Used to pick key terms that are real astrophysics concepts rather than
 * whatever word pairs happen to be rare.
 *
 * Data: src/lib/data/uat-terms.json, built from UAT_list.json as [name, depth, patterns]. Patterns are
 * the concept's name and alternate names with singular/plural forms (and "X stars" → "X").
 */
import UAT from "./data/uat-terms.json";

type Entry = [name: string, depth: number, patterns: string[]];
export type ConceptHit = { id: number; name: string; depth: number; count: number; form: string };

const MAX_WORDS = 6;

// Concepts too broad to be useful as a paper's key term.
const TOO_BROAD = new Set([
  "Astronomy", "Astrophysics", "Galaxies", "Stars", "Planets", "Exoplanets", "Universe", "Cosmology",
  "Observational astronomy", "Astronomical methods", "Astronomical techniques", "Astronomical models",
  "Astronomical simulations", "Spectroscopy", "Photometry", "Astrometry", "Light curves", "Surveys",
  "Telescopes", "Astronomical instrumentation", "Celestial objects", "Interdisciplinary astronomy",
  "Sky surveys", "Catalogs", "Astronomy data analysis", "Time domain astronomy", "Emission", "Absorption",
  "Radiation", "Gravitation", "Magnetic fields", "Temperature", "Luminosity", "Mass", "Distance",
  "Classification", "Astronomical object identification", "Stellar astronomy", "Galactic and extragalactic astronomy",
  "Solar system astronomy", "Space vehicles", "Ground-based astronomy", "Space astronomy",
]);
// Pattern words that are ordinary English when alone (a concept alias of one of these is skipped).
const AMBIGUOUS = new Set(["planet", "planets", "star", "stars", "galaxy", "galaxies", "sun", "light", "dust", "jets", "jet", "winds", "wind", "mass", "masses", "age", "ages", "time", "field", "fields", "disk", "disks", "halo", "halos", "core", "cores", "flux", "line", "lines", "model", "models", "survey", "surveys", "cluster", "clusters", "dwarf", "dwarfs", "giant", "giants"]);

const FUNCTION_WORDS = new Set(["of", "is", "the", "a", "an", "in", "on", "and", "or", "to", "with", "for", "by", "at", "from", "as"]);
// Single words that are concept aliases in the thesaurus but too vague on their own.
const VAGUE = new Set([
  "standard", "cool", "hot", "cold", "warm", "runaway", "unstable", "stable", "detection", "detections", "magnitude",
  "magnitudes", "orbit", "orbits", "intermediate", "merging", "merger", "mergers", "binary", "binaries", "magnetic",
  "debris", "lenses", "lens", "shock", "shocks", "outburst", "outbursts", "coma", "cluster", "ionization", "variability",
  "evolution", "formation", "population", "populations", "abundance", "abundances", "rotation", "pulsation", "pulsations",
  "transit", "transits", "flare", "flares", "eclipse", "eclipses", "spectrum", "spectra", "redshift", "redshifts",
  "background", "foreground", "noise", "calibration", "observations", "observation", "instability", "instabilities",
  "turbulence", "convection", "heating", "cooling", "collisions", "collision", "structure", "structures", "density",
  "densities", "metallicity", "kinematics", "dynamics", "morphology", "polarization", "brightness", "colors", "colour",
  "colours", "color", "tides", "tidal", "atmosphere", "atmospheres", "surface", "interior", "interiors", "explosion",
  "explosions", "outflow", "outflows", "inflow", "inflows", "feedback", "quenching", "zenith", "nadir", "horizon",
  "first", "probe", "probes", "compact", "tide", "cloud", "clouds", "dust", "gas", "plasma", "theory", "simulation", "simulations",
]);
// Multi-word aliases that are still too generic to be a paper's topic.
const VAGUE_PHRASES = new Set(["theoretical models", "theoretical model", "cosmological models", "cosmological model", "astronomical models", "early type", "late type"]);

/** Skip aliases that are vague English on their own ("standard", "of star", "the sun", "g type"). */
function usablePattern(key: string) {
  if (VAGUE_PHRASES.has(key)) return false;
  const words = key.split(" ");
  if (words.some((w) => FUNCTION_WORDS.has(w) || w.length === 1 || /^(?:ii|iii|iv)s?$/.test(w))) return false;
  if (words.length === 1) {
    const w = words[0];
    if (AMBIGUOUS.has(w) || VAGUE.has(w)) return false;
    // Lone adjectives/participles ("theoretical", "merging", "unstable") aren't topics.
    if (/(?:able|ible|ical|ive|ous|ing|ed|ary|ate)$/.test(w)) return false;
  }
  return true;
}

let index: { lower: Map<string, number>; exact: Map<string, number>; entries: Entry[] } | null = null;

const normalize = (s: string) => s.replace(/[-‐–]/g, " ").replace(/\s+/g, " ").trim();
const isAcronym = (p: string) => /^[A-Z0-9][A-Za-z0-9 ]*$/.test(p) && (p.match(/[A-Z]/g)?.length ?? 0) >= 2 && !p.includes(" ");

function getIndex() {
  if (index) return index;
  const entries = UAT as Entry[];
  const lower = new Map<string, number>();
  const exact = new Map<string, number>();
  entries.forEach(([name, , patterns], id) => {
    if (TOO_BROAD.has(name)) return;
    for (const p of patterns) {
      if (isAcronym(p)) {
        if (!exact.has(p)) exact.set(p, id);
      } else {
        const key = normalize(p.toLowerCase());
        if (!usablePattern(key)) continue;
        // Prefer the more specific concept when two share an alias.
        const prev = lower.get(key);
        if (prev === undefined || entries[prev][1] < entries[id][1]) lower.set(key, id);
      }
    }
  });
  index = { lower, exact, entries };
  return index;
}

/**
 * Concepts mentioned in `text`, with how often and the first form used. At each position the longest
 * matching phrase wins, so "white dwarf stars" counts once (not also as "stars").
 */
export function findConcepts(text: string): Map<number, ConceptHit> {
  const { lower, exact, entries } = getIndex();
  const hits = new Map<number, ConceptHit>();
  // Sentence punctuation breaks phrases; hyphens are treated as spaces ("X-ray" = "X ray").
  for (const chunk of text.split(/[.,;:()[\]!?"“”\u2013\u2014/]+/)) {
    const words = normalize(chunk).split(" ").filter(Boolean);
    for (let i = 0; i < words.length; ) {
      let matched = 0;
      for (let n = Math.min(MAX_WORDS, words.length - i); n >= 1; n--) {
        const phrase = words.slice(i, i + n).join(" ");
        const id = lower.get(phrase.toLowerCase()) ?? (n === 1 ? exact.get(phrase) : undefined);
        if (id === undefined) continue;
        const hit = hits.get(id);
        if (hit) hit.count++;
        else hits.set(id, { id, name: entries[id][0], depth: entries[id][1], count: 1, form: phrase });
        matched = n;
        break;
      }
      i += matched || 1;
    }
  }
  return hits;
}

/** Every word used in any concept name: a cheap test for "sounds like astrophysics". */
let vocabWords: Set<string> | null = null;
export function isAstroWord(word: string) {
  if (!vocabWords) {
    vocabWords = new Set();
    for (const [, , patterns] of UAT as Entry[]) for (const p of patterns) for (const w of normalize(p.toLowerCase()).split(" ")) if (w.length > 3) vocabWords.add(w);
  }
  return vocabWords.has(word.toLowerCase());
}

/**
 * Named objects: catalog designations such as "NGC 628", "GJ 3470 b", "SN 1987A", "GRB 221009A",
 * "TOI-700 d", "Kepler-62f", "2MASS J0523-1403", "Swift J1727.8-1613".
 */
const OBJECT_RE =
  /(?<![\p{L}\p{N}])(?:NGC|IC|UGC|PGC|HD|HR|HIP|GJ|Gliese|TOI|TIC|KOI|Kepler|K2|WASP|HAT-P|HATS|XO|TrES|CoRoT|KELT|NGTS|LHS|LTT|TRAPPIST|PSR|FRB|GRB|SN|AT|SGR|Swift|MAXI|4U|Abell|PKS|3C|Mrk|EPIC|2MASS|WISEA?|SDSS|ZTF|ASASSN)[ -]?(?:[JB]?\d[\dA-Za-z.+\-−]*)(?: ?[b-h](?![\p{L}\p{N}]))?/gu;

export function findObjects(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of text.matchAll(OBJECT_RE)) {
    const name = m[0].replace(/−/g, "-").replace(/[.\-]+$/, "").trim();
    // "SN 2" / "AT 5" are not objects; supernovae and transients carry a 4-digit year.
    if (/^(?:SN|AT)[ -]?\d{1,3}$/.test(name)) continue;
    out.set(name, (out.get(name) ?? 0) + 1);
  }
  return out;
}
