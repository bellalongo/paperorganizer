import { revalidatePath } from "next/cache";
import { isRange } from "@/lib/ranges";
import { syncFromArxiv } from "@/lib/sync";

/** Trigger a sync without the UI, e.g. from a daily cron: curl -X POST "localhost:3000/api/sync?range=today" */
export async function POST(request: Request) {
  const range = new URL(request.url).searchParams.get("range");
  const result = await syncFromArxiv({ range: isRange(range) ? range : "today" });
  revalidatePath("/");
  return Response.json(result);
}
