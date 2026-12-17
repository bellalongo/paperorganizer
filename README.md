# Paper Organizer

A local app that pulls each day's astro-ph papers from arXiv, ranks them by relevance to you, lets you write notes on them, and remembers which authors you've read so it can flag the ones you should recognize.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind)
- **Better Auth** for email/password accounts
- **SQLite** via **Drizzle ORM** + `@libsql/client`. All data lives in `data/papers.db` (git-ignored). Back up that one file to keep your notes.
- **arXiv API** (Atom feed, parsed with `fast-xml-parser`)

## Setup

```bash
npm install
cp .env.example .env.local   # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
npm run dev                  # http://localhost:3000
```

### AI summaries (optional)

Recommended papers get a 5-sentence summary, keywords, and methods (approach, ML, datasets/instruments) from Claude (`claude-opus-5-5`). The server needs Claude API credentials, either:

```bash
ant auth login                 # browser sign-in to the Claude Console (brew install anthropics/tap/ant)
# or put ANTHROPIC_API_KEY=... in .env.local
```

Then restart `npm run dev`. Without credentials everything else works; cards show figures and a note instead of the summary. Each paper is summarized once (about $0.06 to $0.12 with the full text) and cached for every account. Figures come from arXiv's HTML version and need no credentials.

The database (`data/papers.db`) is created and migrated automatically on start. Create an account on the login page; every account has its own reading status, stars, flagged authors, keywords, and notes, while papers themselves are shared.

Click **Fetch today's papers**. By default it pulls all of astro-ph; under **Your interests** you can narrow to specific subfields (SR, EP, GA, CO, HE, IM) and add keywords to rank by.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Browse the database in Drizzle Studio |

Sync without the UI (e.g. from a daily cron):

```bash
curl -X POST "http://localhost:3000/api/sync?range=today"   # or 3d, week
```

## Layout

```
src/
  db/schema.ts        shared: papers, authors · per account: user_papers, user_authors, notes, interests
  db/auth-schema.ts   Better Auth tables (generated)
  lib/auth.ts         auth config · lib/session.ts requireUser()
  proxy.ts            redirects signed-out visitors to /login
  db/index.ts         database client
  lib/arxiv.ts        arXiv API client
  lib/astro.ts        the astro-ph subfields
  lib/sync.ts         fetch → upsert papers + authors
  lib/relevance.ts    scoring rules (weights live here)
  lib/feed.ts         loads papers + authors, ranks them
  app/page.tsx        home: interests, tabs, ranked feed
  app/paper-card.tsx  one paper: highlights, authors, actions
  app/papers/[id]/    PDF reader (react-pdf), highlights + comments + notes
  app/annotations/    everything you've annotated
  lib/arxiv-html.ts   figures + text from arXiv's HTML version
  lib/insights.ts     Claude digest (summary, keywords, methods), cached per paper
  app/api/papers/[id]/pdf  serves PDFs, cached in data/pdfs/
  app/actions.ts      server actions
  app/api/sync/       POST endpoint to trigger a sync
drizzle/              generated SQL migrations
```

## Roadmap

- [x] Curated feed: ranked by keywords, flagged authors, authors you've read
- [x] Mark read / skip / star; click an author to flag them
- [x] PDF reader: highlight, comment, and take notes, saved to your account
- [x] My annotations page
- [x] Figures (first / most cited / last) and AI summary, keywords, methods on recommended papers
- [ ] Author pages: papers you've read by them
- [ ] Render LaTeX in titles
