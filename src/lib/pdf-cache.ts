import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const DIR = path.join(process.cwd(), "data", "pdfs");

/** The PDF bytes for a paper, downloaded from arXiv once and then served from disk. */
export async function getPdf(paperId: string, pdfUrl: string): Promise<Buffer> {
  const file = path.join(DIR, `${paperId.replace(/[^\w.-]/g, "_")}.pdf`);
  try {
    return await readFile(file);
  } catch {
    // Not cached yet.
  }

  const res = await fetch(pdfUrl.replace(/^http:/, "https:"), { cache: "no-store" });
  if (!res.ok) throw new Error(`arXiv returned ${res.status} for the PDF`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("arXiv didn't return a PDF");

  await mkdir(DIR, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, bytes);
  await rename(tmp, file); // atomic, so a half-written file is never served
  return bytes;
}
