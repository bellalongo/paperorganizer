import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/db";
import { getUser } from "@/lib/session";
import { getPdf } from "@/lib/pdf-cache";

/** Serves a paper's PDF from our cache. Browsers can't load arxiv.org PDFs directly (no CORS). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/papers/[id]/pdf">) {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });

  const id = decodeURIComponent((await ctx.params).id);
  // Only papers we know about, so this can't be used as an open proxy.
  const [paper] = await db
    .select({ id: schema.papers.id, pdfUrl: schema.papers.pdfUrl })
    .from(schema.papers)
    .where(eq(schema.papers.id, id));
  if (!paper) return new Response("Unknown paper", { status: 404 });

  try {
    const pdf = await getPdf(paper.id, paper.pdfUrl ?? `https://arxiv.org/pdf/${paper.id}`);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Couldn't load the PDF", { status: 502 });
  }
}
