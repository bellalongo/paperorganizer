import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fetchPaperHtml } from "./arxiv-html";
import { fullTextDigest } from "./digests";

const MODEL = "claude-opus-5-5";

const InsightsSchema = z.object({
  summary: z
    .array(z.string())
    .describe("Exactly five sentences, in order: problem/motivation, approach, data, main result, implication."),
  keywords: z.array(z.string()).describe("5 to 8 specific scientific keywords or phrases, most important first."),
  methods: z.object({
    approach: z
      .array(z.string())
      .describe(
        "2-5 basic method categories, short and general, e.g. 'Photometry', 'Emission line analysis', 'Light curve modeling', 'Image processing / drizzling', 'SED fitting', 'Simulations', 'Experiment / lab', 'Statistical inference'.",
      ),
    machineLearning: z
      .array(z.string())
      .describe("Machine learning methods actually used in the work (e.g. 'random forest', 'normalizing flows'). Empty if none."),
    data: z
      .array(z.string())
      .describe("Named datasets, surveys, catalogs, telescopes, or instruments used, e.g. 'Gaia DR3', 'TESS', 'Fermi-LAT'. Empty if purely theoretical."),
    software: z
      .array(z.string())
      .describe("Named software packages or codes used, e.g. 'MOSFiT', 'Bagpipes', 'Prospector', 'scarlet', 'emcee', 'MESA'. Empty if none named."),
  }),
});

const SYSTEM = `You write concise research digests of astrophysics papers for a PhD student who skims arXiv daily.
Be specific and factual: name objects, quantities, instruments, and numbers from the paper. Do not speculate beyond the text.
Write LaTeX math as plain text where possible (e.g. "gamma-ray", "M_sun"). Each summary entry is one sentence.`;

type Result = typeof schema.paperInsights.$inferSelect;

// One generation per paper at a time, even if several requests arrive together.
const inFlight = new Map<string, Promise<Result>>();
// Don't retry AI failures (e.g. missing credentials) on every page view.
const lastAiAttempt = new Map<string, number>();
const AI_RETRY_MS = 60_000;

export async function getCachedInsights(paperIds: string[]) {
  if (paperIds.length === 0) return new Map<string, Result>();
  const rows = await db.select().from(schema.paperInsights).where(inArray(schema.paperInsights.paperId, paperIds));
  return new Map(rows.map((r) => [r.paperId, r]));
}

/** Cached insights for a paper, generating (and caching) them if needed. */
export async function getOrCreateInsights(paperId: string): Promise<Result> {
  const [cached] = await db.select().from(schema.paperInsights).where(eq(schema.paperInsights.paperId, paperId));
  const aiDone = cached?.summary != null;
  const recentlyTried = Date.now() - (lastAiAttempt.get(paperId) ?? 0) < AI_RETRY_MS;
  if (cached && (aiDone || recentlyTried)) return cached;

  const pending = inFlight.get(paperId);
  if (pending) return pending;
  const job = generate(paperId, cached).finally(() => inFlight.delete(paperId));
  inFlight.set(paperId, job);
  return job;
}

async function generate(paperId: string, cached: Result | undefined): Promise<Result> {
  const [paper] = await db.select().from(schema.papers).where(eq(schema.papers.id, paperId));
  if (!paper) throw new Error("Unknown paper");

  // Figures + full text from arXiv's HTML version (reuse figures if we already have them).
  let hasHtml = cached?.hasHtml ?? false;
  let figures = cached?.figures ?? [];
  let fullText: string | null = null;
  if (!cached || !cached.summary) {
    const html = await fetchPaperHtml(paperId).catch(() => null);
    if (html) {
      hasHtml = true;
      figures = html.figures;
      fullText = html.text;
    }
  }

  // Free key terms/methods from the whole paper (kept from before if we didn't re-download it).
  const text = fullText ? await fullTextDigest(paper, fullText) : null;

  lastAiAttempt.set(paperId, Date.now());
  const ai = await summarize(paper, fullText);

  const values = {
    paperId,
    hasHtml,
    figures,
    summary: ai.ok ? ai.data.summary : null,
    keywords: ai.ok ? ai.data.keywords : null,
    methods: ai.ok ? ai.data.methods : null,
    model: ai.ok ? ai.model : null,
    textKeywords: text?.keywords ?? cached?.textKeywords ?? null,
    textMethods: text?.methods ?? cached?.textMethods ?? null,
    aiError: ai.ok ? null : ai.error,
    updatedAt: new Date(),
  };
  const [row] = await db
    .insert(schema.paperInsights)
    .values(values)
    .onConflictDoUpdate({ target: schema.paperInsights.paperId, set: values })
    .returning();
  return row;
}

type SummarizeResult =
  | { ok: true; data: z.infer<typeof InsightsSchema>; model: string }
  | { ok: false; error: string };

async function summarize(paper: schema.Paper, fullText: string | null): Promise<SummarizeResult> {
  // Off unless you opt in: the app makes no Claude API calls by default.
  if (process.env.WINNOW_AI !== "on") return { ok: false, error: "ai-off" };
  let client: Anthropic;
  try {
    client = new Anthropic();
  } catch {
    return { ok: false, error: "no-credentials" };
  }

  const source = fullText
    ? `Full text (from arXiv HTML, references removed):\n\n${fullText}`
    : `Only the abstract is available:\n\n${paper.abstract}`;

  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      // If the model declines, the API re-runs the request on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(InsightsSchema) },
      messages: [
        {
          role: "user",
          content: `Title: ${paper.title}\narXiv: ${paper.id} (${paper.categories.join(", ")})\n\n${source}\n\nWrite the digest.`,
        },
      ],
    });

    if (response.stop_reason === "refusal") return { ok: false, error: "The model declined to summarize this paper." };
    const data = response.parsed_output;
    if (!data) return { ok: false, error: "The model's answer couldn't be parsed." };
    return {
      ok: true,
      model: response.model,
      data: { ...data, summary: data.summary.slice(0, 5), keywords: data.keywords.slice(0, 8) },
    };
  } catch (e) {
    if (e instanceof Anthropic.CredentialsError) return { ok: false, error: "no-credentials" };
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: "invalid-credentials" };
    if (e instanceof Anthropic.PaymentRequiredError) return { ok: false, error: "The Claude API account has no credits." };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "Rate limited by the Claude API. Will retry shortly." };
    if (e instanceof Anthropic.APIError) return { ok: false, error: `Claude API error ${e.status ?? ""}: ${e.message}`.trim() };
    return { ok: false, error: e instanceof Error ? e.message : "Summary failed." };
  }
}
