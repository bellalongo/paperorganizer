import { revalidatePath } from "next/cache";
import { syncFromArxiv } from "@/lib/sync";

/** Trigger a sync without the UI, e.g. from a daily cron: curl -X POST localhost:3000/api/sync?days=1 */
export async function POST(request: Request) {
  const days = Number(new URL(request.url).searchParams.get("days") ?? 1) || 1;
  const result = await syncFromArxiv({ days });
  revalidatePath("/");
  return Response.json(result);
}
