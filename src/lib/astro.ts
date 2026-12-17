/** The app is astro-only: these are the arXiv astro-ph subcategories you can narrow to. */
export const ASTRO_CATEGORIES = [
  { code: "astro-ph.SR", label: "Solar & Stellar" },
  { code: "astro-ph.EP", label: "Earth & Planetary" },
  { code: "astro-ph.GA", label: "Galaxies" },
  { code: "astro-ph.CO", label: "Cosmology" },
  { code: "astro-ph.HE", label: "High Energy" },
  { code: "astro-ph.IM", label: "Instrumentation & Methods" },
] as const;

export type AstroCategory = (typeof ASTRO_CATEGORIES)[number]["code"];

/** arXiv query term matching every astro-ph subcategory. */
export const ALL_ASTRO = "astro-ph.*";

export const isAstroCategory = (c: string): c is AstroCategory =>
  ASTRO_CATEGORIES.some((a) => a.code === c);
