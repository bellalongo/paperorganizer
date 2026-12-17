import { sql } from "drizzle-orm";
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date()),
};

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
  /** new → not looked at yet; read → you read it; skipped → dismissed. */
  status: text("status", { enum: ["new", "read", "skipped"] }).notNull().default("new"),
  starred: integer("starred", { mode: "boolean" }).notNull().default(false),
  /** How well the paper matches your interests (filled in by the relevance step later). */
  relevance: integer("relevance"),
  readAt: integer("read_at", { mode: "timestamp" }),
  ...timestamps,
});

/** Authors are de-duplicated by normalized name. */
export const authors = sqliteTable(
  "authors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    /** You marked this person as someone you should recognize. */
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    note: text("note"),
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

/** Your notes on a paper. Multiple notes per paper allowed. */
export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  paperId: text("paper_id")
    .notNull()
    .references(() => papers.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  ...timestamps,
});

/** What you care about: arXiv categories to pull from, and keywords to rank by. */
export const interests = sqliteTable(
  "interests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: ["category", "keyword"] }).notNull(),
    value: text("value").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("interests_kind_value_idx").on(t.kind, t.value)],
);

export type Paper = typeof papers.$inferSelect;
export type Author = typeof authors.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Interest = typeof interests.$inferSelect;
