// Apply database migrations. Used by the Vercel build (`vercel-build`); locally the app does this
// itself when it starts.
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (and DATABASE_AUTH_TOKEN) to migrate a hosted database.");
await migrate(drizzle(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN })), { migrationsFolder: "drizzle" });
console.log("Database is up to date.");
