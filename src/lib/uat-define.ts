import "server-only";
import definitions from "./data/uat-definitions.json";
import { findConcepts } from "./astro-terms";

const defs = definitions as Record<string, string>;
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(?<=\w{3})(?:es|s)$/, "");

/** The Unified Astronomy Thesaurus definition of a term, if it names a UAT concept that has one. */
export function uatDefinition(term: string): string | null {
  const want = norm(term);
  for (const hit of findConcepts(term).values()) {
    if (norm(hit.form) !== want && norm(hit.name) !== want) continue; // the whole term, not a word inside it
    const d = defs[hit.name];
    if (d) return d;
  }
  return null;
}
