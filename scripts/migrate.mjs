// Apply database migrations. Used by the Vercel build (`vercel-build`); locally the app does this
// itself when it starts.
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error(
    "DATABASE_URL isn't set for this build. On Vercel: Settings → Environment Variables → add DATABASE_URL and " +
      "DATABASE_AUTH_TOKEN (for Production and Preview), then Deployments → ⋯ → Redeploy.",
  );
}
if (url.startsWith("libsql://") && !process.env.DATABASE_AUTH_TOKEN) {
  throw new Error("DATABASE_AUTH_TOKEN isn't set for this build (the Turso token for DATABASE_URL).");
}
await migrate(drizzle(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN })), { migrationsFolder: "drizzle" });
console.log("Database is up to date.");
