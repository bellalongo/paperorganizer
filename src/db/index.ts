import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Default: <project>/data/papers.db. Override with DATABASE_URL, e.g. a hosted Turso database
 * (libsql://….turso.io) plus DATABASE_AUTH_TOKEN.
 */
function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const dir = path.join(process.cwd(), "data");
  // data/ is git-ignored, so a fresh clone won't have it; SQLite can't create folders.
  mkdirSync(dir, { recursive: true });
  return `file:${path.join(dir, "papers.db")}`;
}

// Reuse one client across hot reloads in dev.
const globalForDb = globalThis as unknown as { libsql?: ReturnType<typeof createClient> };
const client = globalForDb.libsql ?? createClient({ url: databaseUrl(), authToken: process.env.DATABASE_AUTH_TOKEN });
if (process.env.NODE_ENV !== "production") globalForDb.libsql = client;

export const db = drizzle(client, { schema });
export { schema };
