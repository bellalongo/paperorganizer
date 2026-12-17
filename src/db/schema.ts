import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema";

// Better Auth tables (user, session, account, verification). Regenerate with:
//   npx auth@latest generate --config src/lib/auth.ts --output src/db/auth-schema.ts
export * from "./auth-schema";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Shared arXiv data: the same for every account.
// ---------------------------------------------------------------------------

/** A paper pulled from arXiv. `id` is the arXiv id without version, e.g. "2412.01234". */
export const papers = sqliteTable("papers", {
  id: text("id").primaryKey(),
  version: text("version"),
  title: text("title").notNull(),
  abstract: text("abstract").notNull(),
  primaryCategory: text("primary_category"),
  categories: text("categories", { mode: "json" }).$type<string[]>().notNull().default([]),
  absUrl: text("abs_url").notNull(),
  pdfUrl: text("pdf_url"),
  publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
  arxivUpdatedAt: integer("arxiv_updated_at", { mode: "timestamp" }),
  ...timestamps,
});

/** Authors are de-duplicated by normalized name. */
export const authors = sqliteTable(
  "authors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("authors_normalized_name_idx").on(t.normalizedName)],
);

export const paperAuthors = sqliteTable(
  "paper_authors",
  {
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.paperId, t.authorId] })],
);

// ---------------------------------------------------------------------------
// Per-account data.
// ---------------------------------------------------------------------------

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** Your state for a paper. No row = you haven't touched it (treated as "new"). */
export const userPapers = sqliteTable(
  "user_papers",
  {
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    /** new → not looked at yet; read → you read it; skipped → dismissed. */
    status: text("status", { enum: ["new", "read", "skipped"] }).notNull().default("new"),
    starred: integer("starred", { mode: "boolean" }).notNull().default(false),
    readAt: integer("read_at", { mode: "timestamp" }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.paperId] })],
);

/** Authors you've flagged as someone you should recognize. */
export const userAuthors = sqliteTable(
  "user_authors",
  {
    userId: userId(),
    authorId: integer("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "cascade" }),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    note: text("note"),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.authorId] })],
);

/** Your notes on a paper. Multiple notes per paper allowed. */
export const notes = sqliteTable(
  "notes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("notes_user_paper_idx").on(t.userId, t.paperId)],
);

/** A rectangle on a PDF page, as fractions (0–1) of the page size so it survives zooming. */
export type AnnotationRect = { page: number; x: number; y: number; w: number; h: number };
export const HIGHLIGHT_COLORS = ["yellow", "green", "blue", "pink"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

/** A highlight on a paper's PDF, optionally with your comment. */
export const annotations = sqliteTable(
  "annotations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    /** First page the highlight is on (1-based), for sorting and jumping. */
    page: integer("page").notNull(),
    rects: text("rects", { mode: "json" }).$type<AnnotationRect[]>().notNull(),
    /** The highlighted text. */
    quote: text("quote").notNull(),
    comment: text("comment"),
    color: text("color", { enum: HIGHLIGHT_COLORS }).notNull().default("yellow"),
    ...timestamps,
  },
  (t) => [index("annotations_user_paper_idx").on(t.userId, t.paperId)],
);

/** What you care about: astro-ph subfields to pull from, and keywords to rank by. */
export const interests = sqliteTable(
  "interests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    kind: text("kind", { enum: ["category", "keyword"] }).notNull(),
    value: text("value").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("interests_user_kind_value_idx").on(t.userId, t.kind, t.value)],
);

export type Paper = typeof papers.$inferSelect;
export type UserPaper = typeof userPapers.$inferSelect;
export type Author = typeof authors.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Annotation = typeof annotations.$inferSelect;
export type Interest = typeof interests.$inferSelect;
