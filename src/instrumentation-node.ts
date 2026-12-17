// Create/upgrade the database on startup so a fresh clone just works.
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "./db";

await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
