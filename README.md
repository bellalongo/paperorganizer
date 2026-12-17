# Paper Organizer

A local app that pulls each day's relevant arXiv papers, lets you write notes on them, and remembers which authors you've read so it can flag the ones you should recognize.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind)
- **SQLite** via **Drizzle ORM** + `@libsql/client`. All data lives in `data/papers.db` (git-ignored). Back up that one file to keep your notes.
- **arXiv API** (Atom feed, parsed with `fast-xml-parser`)

## Setup

```bash
npm install
# the database (data/papers.db) is created automatically on first start
npm run dev          # http://localhost:3000
```

Add an arXiv category (e.g. `astro-ph.SR`, `cs.LG`), then click **Fetch today's papers**.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Browse the database in Drizzle Studio |

Sync without the UI (e.g. from a daily cron):

```bash
curl -X POST "http://localhost:3000/api/sync?days=1"
```

## Layout

```
src/
  db/schema.ts        tables: papers, authors, paper_authors, notes, interests
  db/index.ts         database client
  lib/arxiv.ts        arXiv API client
  lib/sync.ts         fetch → upsert papers + authors
  lib/relevance.ts    scoring rules (weights live here)
  lib/feed.ts         loads papers + authors, ranks them
  app/page.tsx        home: interests, tabs, ranked feed
  app/paper-card.tsx  one paper: highlights, authors, actions
  app/actions.ts      server actions
  app/api/sync/       POST endpoint to trigger a sync
drizzle/              generated SQL migrations
```

## Roadmap

- [x] Curated feed: ranked by keywords, flagged authors, authors you've read
- [x] Mark read / skip / star; click an author to flag them
- [ ] Paper detail page with notes editor
- [ ] Author pages: papers you've read by them
