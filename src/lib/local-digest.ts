/**
 * Free, instant paper digest from the title + abstract: no AI, no network.
 *
 * - Relevant words: phrases (1–3 words) frequent in this paper but rare across all stored
 *   astro-ph papers (TF-IDF), so generic words like "results" or "model" drop out.
 * - Methods / ML / data: matched against curated lists of techniques, ML methods, and
 *   surveys/telescopes/instruments.
 * - Key sentences: the abstract's most informative sentences, in their original order.
 *
 * Pure functions; the caller supplies corpus document frequencies.
 */

export type LocalDigest = {
  keywords: string[];
  methods: { approach: string[]; machineLearning: string[]; data: string[]; software: string[] };
  keySentences: string[];
};

export type Corpus = { docs: number; df: Map<string, number> };

// ---------- curated vocabularies ----------
// display name → patterns. A pattern containing a capital letter must match exactly (so "MAGIC" the
// telescope isn't "magic", "Swift" isn't "swift"); an all-lowercase pattern matches any case.

const ML: Record<string, string[]> = {
  "Machine learning": ["machine learning", "machine-learning"],
  "Deep learning": ["deep learning", "deep-learning"],
  "Neural network": ["neural network", "neural networks", "neural net", "multilayer perceptron", "MLP"],
  CNN: ["convolutional neural network", "convolutional neural networks", "CNN", "CNNs", "U-Net", "ResNet"],
  "Recurrent network": ["recurrent neural network", "LSTM", "LSTMs", "RNN", "GRU"],
  Transformer: ["transformer", "transformers", "self-attention", "foundation model", "large language model", "LLM", "LLMs"],
  "Graph neural network": ["graph neural network", "graph neural networks", "GNN", "GNNs"],
  "Normalizing flow": ["normalizing flow", "normalizing flows", "normalising flow", "normalising flows"],
  "Diffusion model": ["diffusion model", "diffusion models", "score-based generative"],
  "Generative model": ["generative adversarial", "GAN", "GANs", "variational autoencoder", "VAE", "VAEs", "generative model"],
  Autoencoder: ["autoencoder", "autoencoders", "auto-encoder"],
  "Simulation-based inference": ["simulation-based inference", "likelihood-free inference", "neural posterior estimation", "SBI", "neural likelihood"],
  "Gaussian process": ["gaussian process", "gaussian processes"],
  "Random forest": ["random forest", "random forests", "decision tree", "decision trees"],
  "Gradient boosting": ["gradient boosting", "XGBoost", "LightGBM", "CatBoost", "boosted trees"],
  "Support vector machine": ["support vector machine", "support vector machines", "SVM"],
  "Symbolic regression": ["symbolic regression"],
  "Anomaly detection": ["anomaly detection", "isolation forest", "outlier detection"],
  Clustering: ["k-means", "DBSCAN", "HDBSCAN", "gaussian mixture model", "unsupervised clustering"],
  "Dimensionality reduction": ["principal component analysis", "PCA", "t-SNE", "UMAP"],
  "Physics-informed NN": ["physics-informed neural network", "PINN", "PINNs"],
  Emulator: ["emulator", "emulators", "surrogate model"],
};

/** Basic method categories: what kind of work the paper does. */
const APPROACH: Record<string, string[]> = {
  Photometry: ["photometry", "photometric", "aperture photometry", "PSF photometry", "magnitudes", "color-magnitude"],
  Spectroscopy: ["spectroscopy", "spectroscopic", "spectra", "spectrograph", "spectrum"],
  "Emission line analysis": [
    "emission line", "emission lines", "emission-line", "line ratio", "line ratios", "line flux", "line fluxes",
    "equivalent width", "equivalent widths", "BPT", "Hα", "H-alpha", "Halpha", "H α", "Hβ", "[O III]", "[OIII]",
    "[N II]", "[NII]", "[S II]", "[SII]", "Lyα", "Lyman-alpha", "Ly-alpha", "recombination line", "forbidden line",
  ],
  "Absorption line analysis": ["absorption line", "absorption lines", "absorption-line", "absorber", "absorbers", "column density", "column densities"],
  "Light curve modeling": [
    "light curve", "light curves", "lightcurve", "lightcurves", "light-curve", "transit fitting", "transit model",
    "transit modelling", "transit modeling", "phase curve", "phase curves", "eclipse modelling", "eclipse modeling",
  ],
  "SED fitting": ["SED fitting", "SED modelling", "SED modeling", "spectral energy distribution", "spectral energy distributions"],
  "Spectral fitting": ["spectral fitting", "spectral modelling", "spectral modeling", "spectral analysis", "line fitting", "full-spectrum fitting"],
  "Image processing / drizzling": [
    "drizzle", "drizzled", "drizzling", "image reduction", "image subtraction", "difference imaging", "image stacking",
    "mosaic", "mosaics", "deblending", "source extraction", "PSF modelling", "PSF modeling", "PSF subtraction",
  ],
  "Data reduction / pipeline": ["data reduction", "reduction pipeline", "calibration pipeline", "pipeline", "calibration"],
  Imaging: ["imaging", "direct imaging", "high-contrast imaging", "coronagraph", "coronagraphic", "morphology", "morphologies"],
  Astrometry: ["astrometry", "astrometric", "proper motions", "parallaxes"],
  Interferometry: ["interferometry", "interferometric", "VLBI", "aperture synthesis"],
  Polarimetry: ["polarimetry", "polarimetric", "polarization", "polarisation"],
  "Timing analysis": ["timing analysis", "periodogram", "lomb-scargle", "pulsar timing", "time-series analysis", "time series analysis", "periodicity", "variability"],
  "Radial velocities": ["radial velocity", "radial velocities", "doppler spectroscopy"],
  Asteroseismology: ["asteroseismology", "asteroseismic", "helioseismology", "oscillation modes"],
  "Statistical inference": [
    "MCMC", "markov chain monte carlo", "bayesian", "posterior", "nested sampling", "maximum likelihood",
    "likelihood analysis", "monte carlo", "hierarchical model", "hierarchical bayesian",
  ],
  Simulations: [
    "simulation", "simulations", "simulated", "hydrodynamic", "hydrodynamical", "magnetohydrodynamic", "MHD",
    "n-body", "particle-in-cell", "PIC simulation", "PIC simulations", "SPH", "zoom-in",
  ],
  "Theory / analytic model": ["analytic model", "analytical model", "analytic solution", "analytical solution", "analytic expression", "theoretical model", "theoretical framework", "semi-analytic", "semi-analytical"],
  // Not bare "experiment": "CMB experiments" are telescopes.
  "Experiment / lab": ["laboratory", "lab experiment", "lab experiments", "laboratory experiment", "laboratory experiments", "experimentally", "measured in the lab", "cross-section measurements", "laboratory measurements", "laboratory spectra"],
  Instrumentation: ["instrument design", "detector development", "detector characterization", "prototype", "commissioning", "optical design", "instrument performance", "on-sky performance"],
  "Radiative transfer modeling": ["radiative transfer", "photoionization model", "photoionization models", "photoionisation"],
  "Stellar modeling": ["stellar evolution", "evolutionary tracks", "isochrones", "isochrone", "stellar models", "population synthesis"],
  "Dynamical modeling": ["dynamical modelling", "dynamical modeling", "jeans modelling", "jeans modeling", "orbit integration", "orbital integration", "kinematic modelling", "kinematic modeling"],
  "Lensing analysis": ["gravitational lensing", "strong lensing", "weak lensing", "microlensing", "lens model", "lens modelling", "lens modeling"],
  "Atmospheric retrieval": ["atmospheric retrieval", "atmospheric retrievals", "retrieval analysis", "retrievals"],
  "Clustering / cosmology statistics": ["power spectrum", "correlation function", "two-point correlation", "bispectrum", "cosmological constraints"],
  "Chemical abundances": ["abundance analysis", "chemical abundances", "elemental abundances", "metallicity", "metallicities"],
  "Catalog / population study": ["catalog", "catalogue", "census", "population study", "statistical sample", "volume-limited", "magnitude-limited"],
};

/** Named software packages and codes. */
const SOFTWARE: Record<string, string[]> = {
  MOSFiT: ["MOSFiT", "MOSFIT"],
  Bagpipes: ["Bagpipes", "BAGPIPES"],
  Prospector: ["Prospector"],
  Scarlet: ["Scarlet", "scarlet2", "SCARLET"],
  CIGALE: ["CIGALE"],
  FSPS: ["FSPS"],
  BEAGLE: ["BEAGLE"],
  "EAZY": ["EAZY", "eazy-py"],
  pPXF: ["pPXF", "ppxf"],
  STARLIGHT: ["STARLIGHT"],
  Cloudy: ["Cloudy", "CLOUDY"],
  MAPPINGS: ["MAPPINGS"],
  BPASS: ["BPASS"],
  Starburst99: ["Starburst99"],
  MESA: ["MESA"],
  "MIST / PARSEC": ["MIST", "PARSEC"],
  emcee: ["emcee"],
  dynesty: ["dynesty"],
  "MultiNest / UltraNest": ["MultiNest", "PyMultiNest", "UltraNest"],
  Astropy: ["astropy", "Astropy"],
  photutils: ["photutils"],
  "Source Extractor": ["SExtractor", "Source Extractor", "SourceExtractor"],
  GALFIT: ["GALFIT"],
  "The Tractor": ["Tractor"],
  DrizzlePac: ["DrizzlePac", "AstroDrizzle", "astrodrizzle"],
  "JWST pipeline": ["JWST pipeline", "jwst pipeline", "JWST Science Calibration Pipeline"],
  PypeIt: ["PypeIt"],
  IRAF: ["IRAF"],
  CASA: ["CASA"],
  lightkurve: ["lightkurve", "Lightkurve"],
  "batman": ["batman"],
  juliet: ["juliet"],
  allesfitter: ["allesfitter"],
  "exoplanet (code)": ["exoplanet code", "exoplanet package"],
  "petitRADTRANS": ["petitRADTRANS", "pRT"],
  TauREx: ["TauREx"],
  PICASO: ["PICASO"],
  POSEIDON: ["POSEIDON"],
  "RADMC-3D": ["RADMC-3D", "RADMC3D"],
  XSPEC: ["XSPEC", "Xspec"],
  Sherpa: ["Sherpa"],
  "HEASoft / CIAO": ["HEASoft", "HEASOFT", "CIAO"],
  Fermipy: ["Fermipy", "fermipy"],
  Gammapy: ["Gammapy", "gammapy"],
  Bilby: ["Bilby", "bilby"],
  PyCBC: ["PyCBC"],
  LALSuite: ["LALSuite", "LALInference"],
  "SALT2 / SALT3": ["SALT2", "SALT3"],
  SNANA: ["SNANA"],
  Redback: ["Redback", "redback"],
  CAMB: ["CAMB"],
  "CLASS (Boltzmann code)": ["CLASS Boltzmann", "class code"],
  Cobaya: ["Cobaya"],
  CosmoSIS: ["CosmoSIS"],
  healpy: ["healpy", "HEALPix"],
  GADGET: ["GADGET", "GADGET-4", "Gadget"],
  AREPO: ["AREPO", "Arepo"],
  RAMSES: ["RAMSES"],
  Enzo: ["Enzo", "ENZO"],
  FLASH: ["FLASH code"],
  "Athena++": ["Athena++", "Athena"],
  PLUTO: ["PLUTO code", "PLUTO"],
  REBOUND: ["REBOUND"],
  galpy: ["galpy"],
  AGAMA: ["AGAMA"],
  "PyTorch": ["PyTorch"],
  TensorFlow: ["TensorFlow"],
  JAX: ["JAX"],
  "scikit-learn": ["scikit-learn", "sklearn"],
};

const DATA: Record<string, string[]> = {
  Gaia: ["Gaia"],
  TESS: ["TESS", "Transiting Exoplanet Survey Satellite"],
  Kepler: ["Kepler"],
  K2: ["K2"],
  CHEOPS: ["CHEOPS"],
  PLATO: ["PLATO"],
  JWST: ["JWST", "James Webb Space Telescope", "NIRSpec", "NIRCam", "MIRI", "NIRISS"],
  HST: ["HST", "Hubble Space Telescope"],
  Spitzer: ["Spitzer"],
  WISE: ["WISE", "NEOWISE", "AllWISE"],
  "2MASS": ["2MASS"],
  Euclid: ["Euclid"],
  Roman: ["Roman Space Telescope", "Nancy Grace Roman"],
  "Rubin/LSST": ["LSST", "Rubin Observatory", "Vera C. Rubin", "Vera Rubin"],
  SDSS: ["SDSS", "Sloan Digital Sky Survey", "BOSS", "eBOSS", "MaNGA"],
  APOGEE: ["APOGEE"],
  DESI: ["DESI"],
  LAMOST: ["LAMOST"],
  GALAH: ["GALAH"],
  "Pan-STARRS": ["Pan-STARRS", "PanSTARRS"],
  ZTF: ["ZTF", "Zwicky Transient Facility"],
  ATLAS: ["ATLAS"],
  "ASAS-SN": ["ASAS-SN"],
  DES: ["Dark Energy Survey", "DES Y3", "DES Y6"],
  KiDS: ["KiDS", "Kilo-Degree Survey"],
  HSC: ["Hyper Suprime-Cam", "HSC", "HSC-SSP"],
  Planck: ["Planck satellite", "Planck 2018", "Planck data", "Planck collaboration", "Planck CMB", "Planck PR4", "Planck legacy", "Planck measurements"],
  ACT: ["Atacama Cosmology Telescope", "ACT DR6"],
  SPT: ["South Pole Telescope", "SPT-3G"],
  ALMA: ["ALMA", "Atacama Large Millimeter"],
  VLA: ["VLA", "Karl G. Jansky", "Very Large Array"],
  VLT: ["VLT", "Very Large Telescope", "MUSE", "ESPRESSO", "SPHERE", "X-shooter", "GRAVITY"],
  Keck: ["Keck", "HIRES", "KPF"],
  Subaru: ["Subaru"],
  Gemini: ["Gemini North", "Gemini South", "Gemini Observatory", "GMOS"],
  HARPS: ["HARPS", "HARPS-N"],
  CARMENES: ["CARMENES"],
  NEID: ["NEID"],
  LOFAR: ["LOFAR"],
  MeerKAT: ["MeerKAT"],
  ASKAP: ["ASKAP", "Australian Square Kilometre Array Pathfinder"],
  MWA: ["Murchison Widefield Array", "MWA"],
  SKA: ["SKA", "Square Kilometre Array"],
  FAST: ["FAST", "Five-hundred-meter Aperture Spherical"],
  CHIME: ["CHIME"],
  "Event Horizon Telescope": ["Event Horizon Telescope", "EHT"],
  Chandra: ["Chandra"],
  "XMM-Newton": ["XMM-Newton", "XMM"],
  eROSITA: ["eROSITA"],
  NuSTAR: ["NuSTAR"],
  Swift: ["Swift"],
  NICER: ["NICER"],
  IXPE: ["IXPE"],
  XRISM: ["XRISM"],
  "Einstein Probe": ["Einstein Probe"],
  Fermi: ["Fermi-LAT", "Fermi/LAT", "Fermi LAT", "Fermi-GBM", "Fermi/GBM", "Fermi GBM", "Fermi Gamma-ray Space Telescope", "Fermi telescope", "Fermi satellite"],
  INTEGRAL: ["INTEGRAL"],
  "H.E.S.S.": ["H.E.S.S.", "HESS"],
  MAGIC: ["MAGIC"],
  VERITAS: ["VERITAS"],
  CTA: ["CTA", "CTAO", "Cherenkov Telescope Array"],
  LHAASO: ["LHAASO"],
  HAWC: ["HAWC"],
  IceCube: ["IceCube"],
  "LIGO/Virgo/KAGRA": ["LIGO", "KAGRA", "LVK", "GWTC"],
  LISA: ["LISA"],
  "Pulsar timing arrays": ["NANOGrav", "EPTA", "IPTA", "PPTA", "Parkes Pulsar Timing Array"],
  SDO: ["SDO", "Solar Dynamics Observatory", "SDO/AIA", "SDO/HMI"],
  "Solar Orbiter": ["Solar Orbiter"],
  "Parker Solar Probe": ["Parker Solar Probe"],
  GOES: ["GOES"],
  Hinode: ["Hinode"],
  IRIS: ["IRIS"],
  DKIST: ["DKIST", "Inouye Solar Telescope"],
  SOHO: ["SOHO", "LASCO"],
  "Aditya-L1": ["Aditya-L1"],
  Rosetta: ["Rosetta"],
  Juno: ["Juno"],
  Cassini: ["Cassini"],
};

const STOPWORDS = new Set(
  `a about above after again against all also although am among an and any are as at be because been before being below between both
  but by can could did do does doing down during each either few for from further had has have having here how however i if in into
  is it its itself just may might more most much must my no nor not now of off on once only or other our out over own per same
  should so some such than that the their them then there these they this those through thus to too under until up upon us very
  via was we were what when where whether which while who whom why will with within without would yet
  paper work study studies present presents presented show shows shown find finds found use uses used using based new
  result results obtain obtained provide provides provided suggest suggests suggesting indicate indicates indicating
  propose proposed investigate investigated discuss discussed report reported derive derived consider considered
  analysis approach method methods model models data observations observation observed sample samples case cases
  first second two three one four five several many various different large small high low higher lower well
  significant significantly respectively order context recent recently previous previously current currently
  however here thereby therefore furthermore moreover addition additionally including include includes
  et al e.g i.e fig figure figures section table tables approximately around likely possible potentially strong weak
  find best total level levels range ranges value values number numbers type types time times main key
  probing probe probes associated implications insights evidence towards toward revisiting revisited exploring
  understanding constraining constraints characterizing characterization measuring measurement measurements
  search searching investigating role impact effects effect origin nature hosts possible unveiling revealing
  detected detect detecting determine determined estimate estimated estimates allows allow enable enables
  across along beyond around near onto toward throughout whose another every even often less least`
    .split(/\s+/)
    .filter(Boolean),
);

// ---------- helpers ----------

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip LaTeX so "$\gamma$-ray" reads as "gamma-ray". */
const LATEX_SYMBOLS: Record<string, string> = {
  times: "×", sim: "~", approx: "≈", simeq: "≃", propto: "∝", pm: "±", mp: "∓", odot: "⊙", sun: "⊙", oplus: "⊕",
  AA: "Å", angstrom: "Å", lesssim: "≲", gtrsim: "≳", la: "≲", ga: "≳", le: "≤", leq: "≤", ge: "≥", geq: "≥",
  ll: "≪", gg: "≫", neq: "≠", infty: "∞", prime: "′", circ: "°", deg: "°", cdot: "·", rightarrow: "→", to: "→",
  mu: "μ", alpha: "α", beta: "β", gamma: "γ", Gamma: "Γ", delta: "δ", Delta: "Δ", epsilon: "ε", varepsilon: "ε",
  eta: "η", theta: "θ", kappa: "κ", lambda: "λ", Lambda: "Λ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  Sigma: "Σ", tau: "τ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Omega: "Ω", ell: "ℓ", star: "⋆",
};
const SUPERSCRIPTS: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺" };

/** LaTeX from arXiv titles/abstracts → readable plain text ("$\\simeq 157$~arcmin$^2$" → "≃ 157 arcmin²"). */
export function plainText(s: string) {
  return s
    .replace(/\\(?:it|bf|em|rm|sl|sc|tt)\s+/g, "") // {\it JWST} → {JWST}
    .replace(/\\(?:textit|emph|textbf|textrm|textsc|texttt|mathrm|mathit|mathbf|rm|text|mbox|operatorname)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\([a-zA-Z]+)/g, (m, name: string) => LATEX_SYMBOLS[name] ?? m)
    .replace(/\$([^$]*)\$/g, (_, m: string) =>
      m
        .replace(/\^\{?([-+]?\d+)\}?/g, (_x, d: string) => [...d].map((c) => SUPERSCRIPTS[c] ?? c).join(""))
        .replace(/\\[a-zA-Z]+/g, "") // other commands inside math: drop
        .replace(/\\[,;:! ]/g, " ")
        .replace(/[{}^_\\]/g, ""),
    )
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
    .replace(/\\([%&#_$])/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/(\d)~(?=\p{L})/gu, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string) {
  return text.toLowerCase().match(/\p{L}[\p{L}\p{N}]*(?:[-'][\p{L}\p{N}]+)*/gu) ?? [];
}

// Content words: not stopwords, not numbers or number-laden tokens like "10^{30}" remnants.
const isContent = (w: string) => w.length > 2 && !STOPWORDS.has(w) && (w.match(/\d/g)?.length ?? 0) < 3;

/** Candidate phrases: runs of up to 3 content words not broken by stopwords or punctuation. */
function candidatePhrases(text: string): string[] {
  const out: string[] = [];
  // Dashes between words ("white dwarf -- black hole") break phrases too.
  for (const chunk of text.toLowerCase().split(/[.,;:()[\]!?"\u2013\u2014]+|\s-{1,3}\s|-{2,3}/)) {
    const words = tokenize(chunk);
    let run: string[] = [];
    const flush = () => {
      for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= run.length; i++) out.push(run.slice(i, i + n).join(" "));
      run = [];
    };
    for (const w of words) {
      if (isContent(w)) run.push(w);
      else flush();
    }
    flush();
  }
  return out;
}

/** Terms to count per document for the corpus (unique within a doc). */
export function documentTerms(title: string, abstract: string): Set<string> {
  return new Set(candidatePhrases(plainText(`${title}. ${abstract}`)));
}

export function buildCorpus(docs: { title: string; abstract: string }[]): Corpus {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of documentTerms(d.title, d.abstract)) df.set(t, (df.get(t) ?? 0) + 1);
  return { docs: docs.length, df };
}

const compiled = new WeakMap<Record<string, string[]>, [string, RegExp[]][]>();

function matchVocabulary(text: string, vocab: Record<string, string[]>): string[] {
  let entries = compiled.get(vocab);
  if (!entries) {
    entries = Object.entries(vocab).map(([name, patterns]) => [
      name,
      patterns.map(
        (p) => new RegExp(`(?<![\\p{L}\\p{N}-])${escapeRegex(p)}(?![\\p{L}\\p{N}])`, /[A-Z]/.test(p) ? "u" : "iu"),
      ),
    ]);
    compiled.set(vocab, entries);
  }
  const t = text.replace(/Australian Square Kilometre Array Pathfinder/g, "ASKAP");
  return entries.filter(([, res]) => res.some((re) => re.test(t))).map(([name]) => name);
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\b(e\.g|i\.e|et al|cf|vs|approx|Fig|Eq|Sect)\./gi, (m) => m.replace(/\./g, "\u0000")) // every dot, so "i.e." doesn't end a sentence
    .split(/(?<=[.!?])\s+(?=[A-Z0-9(])/)
    .map((s) => s.replace(/\u0000/g, ".").trim())
    .filter((s) => s.length > 20);
}

// ---------- main ----------

export function localDigest(paper: { title: string; abstract: string }, corpus: Corpus): LocalDigest {
  const title = plainText(paper.title);
  const abstract = plainText(paper.abstract);
  const text = `${title}. ${abstract}`;

  // TF-IDF over candidate phrases; title words count double; multi-word phrases get a bonus.
  const tf = new Map<string, number>();
  for (const p of candidatePhrases(abstract)) tf.set(p, (tf.get(p) ?? 0) + 1);
  for (const p of candidatePhrases(title)) tf.set(p, (tf.get(p) ?? 0) + 2);
  const N = Math.max(corpus.docs, 1);
  const scored = [...tf]
    .map(([term, f]) => {
      const df = corpus.df.get(term) ?? 0;
      const n = term.split(" ").length;
      // Terms seen in only this paper are often typos/numbers; still allowed but not boosted by idf alone.
      const idf = Math.log((N + 1) / (df + 1));
      return { term, score: f * idf * (n === 1 ? 1 : n === 2 ? 1.8 : 2.2) };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score);

  const keywords: string[] = [];
  for (const { term } of scored) {
    // Skip terms contained in (or containing) one already chosen: "flare" vs "stellar flare".
    if (keywords.some((k) => k.includes(term) || term.includes(k))) continue;
    keywords.push(term);
    if (keywords.length === 6) break;
  }
  // Show each keyword as written in the paper ("SDO", not "sdo").
  const display = keywords.map((k) => {
    // Words may be separated by anything non-alphanumeric in the paper ("JWST/NIRCam").
    const m = text.match(new RegExp(k.split(" ").map(escapeRegex).join("[^\\p{L}\\p{N}]+"), "iu"));
    return m ? m[0] : k;
  });

  // Key sentences: score by the top terms they contain, keep the best 3 in reading order.
  const top = new Map(scored.slice(0, 25).map((t) => [t.term, t.score]));
  const sentences = splitSentences(abstract);
  const ranked = sentences
    .map((s, i) => {
      const phrases = new Set(candidatePhrases(s));
      let score = 0;
      for (const p of phrases) score += top.get(p) ?? 0;
      return { s, i, score: score / Math.sqrt(Math.max(phrases.size, 1)) + (i === 0 ? 0.5 : 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(3, sentences.length))
    .sort((a, b) => a.i - b.i)
    .map((r) => r.s);

  const machineLearning = matchVocabulary(text, ML);
  const approach = matchVocabulary(text, APPROACH);
  // "Spectroscopy" is implied by the more specific spectral categories.
  const specific = ["Emission line analysis", "Absorption line analysis", "Spectral fitting", "Radial velocities"];
  const methods = approach.includes("Spectroscopy") && approach.some((a) => specific.includes(a)) ? approach.filter((a) => a !== "Spectroscopy") : approach;

  return {
    keywords: display,
    methods: {
      approach: methods.slice(0, 5),
      machineLearning,
      data: matchVocabulary(text, DATA),
      software: matchVocabulary(text, SOFTWARE),
    },
    keySentences: ranked,
  };
}
