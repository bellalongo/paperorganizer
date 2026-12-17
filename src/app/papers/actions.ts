"use server";

import { inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { fetchArxivByIds } from "@/lib/arxiv";
import { requireUser } from "@/lib/session";
import { savePapers } from "@/lib/sync";

export type AddPaperState = { ok?: string; error?: string } | undefined;

/** arXiv IDs from pasted text: bare IDs, abs/pdf/html links, "arXiv:" prefixes, old-style astro-ph/0601001. */
function parseArxivIds(text: string): string[] {
  const ids = new Set<string>();
  const re = /(?:^|[\s,;/:])((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?(?:\.pdf)?(?=$|[\s,;/?#])/gi;
  for (const m of text.matchAll(re)) ids.add(m[1]);
  return [...ids].slice(0, 20);
}

/** Add papers by arXiv link/ID to My papers, or to To read. */
export async function addPapers(_: AddPaperState, formData: FormData): Promise<AddPaperState> {
  const user = await requireUser();
  const ids = parseArxivIds(String(formData.get("ids") ?? ""));
  const toRead = formData.get("to") === "queue";
  if (ids.length === 0) return { error: "Paste an arXiv link or ID, like 2412.01234 or arxiv.org/abs/2412.01234." };

  const have = new Set(
    (await db.select({ id: schema.papers.id }).from(schema.papers).where(inArray(schema.papers.id, ids))).map((r) => r.id),
  );
  const missing = ids.filter((id) => !have.has(id));
  if (missing.length) {
    try {
      const fetched = (await fetchArxivByIds(missing)).filter((p) => missing.includes(p.id));
      await savePapers(fetched);
      fetched.forEach((p) => have.add(p.id));
    } catch {
      return { error: "Couldn't reach arXiv. Try again in a minute." };
    }
  }
  const found = ids.filter((id) => have.has(id));
  const notFound = ids.filter((id) => !have.has(id));
  if (found.length === 0) return { error: `arXiv has no paper ${notFound.join(", ")}.` };

  const now = new Date();
  await db
    .insert(schema.userPapers)
    .values(found.map((paperId) => ({ userId: user.id, paperId, addedAt: now, queuedAt: toRead ? now : null })))
    .onConflictDoUpdate({
      target: [schema.userPapers.userId, schema.userPapers.paperId],
      set: {
        addedAt: sql`coalesce(${schema.userPapers.addedAt}, ${Math.floor(now.getTime() / 1000)})`,
        ...(toRead ? { queuedAt: sql`coalesce(${schema.userPapers.queuedAt}, ${Math.floor(now.getTime() / 1000)})` } : {}),
        updatedAt: now,
      },
    });

  revalidatePath("/papers");
  revalidatePath("/");
  const where = toRead ? "To read" : "My papers";
  const n = found.length === 1 ? "1 paper" : `${found.length} papers`;
  return { ok: `Added ${n} to ${where}.${notFound.length ? ` Not found on arXiv: ${notFound.join(", ")}.` : ""}` };
}
