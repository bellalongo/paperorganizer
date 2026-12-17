// Create/upgrade the database on startup so a fresh clone just works.
// On Vercel this runs during the build instead (scripts/migrate.mjs), since the drizzle/ folder
// isn't shipped with the app there.
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "./db";

if (!process.env.VERCEL) await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
