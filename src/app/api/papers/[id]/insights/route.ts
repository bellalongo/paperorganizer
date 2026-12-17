import type { NextRequest } from "next/server";
import { getUser } from "@/lib/session";
import { getOrCreateInsights } from "@/lib/insights";

/** Figures + AI digest for a paper; generated on first request, then cached for everyone. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/papers/[id]/insights">) {
  if (!(await getUser())) return new Response("Sign in first", { status: 401 });
  const id = decodeURIComponent((await ctx.params).id);
  try {
    return Response.json(await getOrCreateInsights(id));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Couldn't load insights";
    return Response.json({ error: message }, { status: message === "Unknown paper" ? 404 : 500 });
  }
}
