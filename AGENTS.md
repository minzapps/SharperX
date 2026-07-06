
## 1. GLOBAL HEADLESS INITIALIZATION (EXECUTE IMMEDIATELY)
- **Load Global Architecture:** Include and execute all master rules from `~/AI_Apps/ai-standards/agents.md` before processing local logic.
- **Load Local Stack Contracts:** Read `~/AI_Apps/ai-standards/stacks/nextjs.md` and `~/AI_Apps/ai-standards/stacks/supabase.md`.
- **Load Workspace Context:** Read `./docs/prd.md` and the last 5 entries of `./docs/changelog.md`.

# SharperX — Project Rules & Session State
> OpenCode AGENTS.md — commit this file to Git

## Current Session State (V2 AW Tracking — All 9 Tasks Done)
- **4 workers deployed** on Cloudflare Workers free plan (3/5 cron slots used):
  - `sharperx-daily-ping` — cron `0 14 * * 1-6` (7AM PDT Mon-Sat), runs auto-track + reminder + email + comparison API + triangulation insights
  - `sharperx-weekly-report` — cron `0 16 * * SUN` (9AM PDT Sun), runs Sunday weekly report with week-over-week delta
  - `sharperx-telegram-webhook` — 0 crons, webhook at `https://sharperx-telegram-webhook.minza.workers.dev`
  - `sharperx-aw-ingest` — 0 crons, receives AW data at `https://sharperx-aw-ingest.minza.workers.dev/api/aw-ingest`
- **Web dashboard**: `https://sharperx.pages.dev/` (Cloudflare Pages, Vite React)
- **Shared libs**: `/workers/lib/compare.js` (metrics/deltas), `triangulation.js` (4 pattern detectors), `aw-mapping.js` (AW categorization)
- **API endpoints** (daily-ping): `/morning`, `/remind`, `/email`, `/changelog`, `/bugs`, `/sync`, `/dashboard`, `/api/compare/all`, `/api/compare/today/:app`, `/api/compare/week/:app`, `/api/compare/rolling/:app`, `/api/aw/weekly`
- **Dashboard components**: `AppColumn` (metrics + compare-row), `ComparisonCard` (delta table), `RollingTrendChart` (4-week line chart), `ContextPanel` (today's AW breakdown), `AppTimeBreakdown` (per-app AW vs Git vs Manual), `AwWeeklyChart` (weekly focus trend with metric selector)
- **Telegram evening reply**: Per-app hours + vs yesterday delta + 📊 AW summary (projects/effective/AI hrs, vs yesterday focus delta) + triangulation insight (max 1)
- **Telegram weekly delta**: In Sunday weekly report, shows % change vs last week for hours + commits
- **Dashboard comparison**: Tab toggle (Today/This Week) with yesterday/last week comparison + % deltas per app
- **Secrets set** on all 4 workers: `tursoauthtoken` (DB-level), `GITHUB_TOKEN`, `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`, `AW_INGEST_SECRET`
- **Env vars** on workers: `TURSO_URL`, `TELEGRAM_CHAT_ID`, `USER_EMAIL`, `DASHBOARD_URL`
- **USER_EMAIL**: `mbui.asia@gmail.com` (updated from minz@sharperx.dev)
- **Token**: Turso DB-level token, scope: full R/W on `sharperx` DB
- **DB**: Turso (libSQL/SQLite) at `https://sharperx-minz.aws-us-east-2.turso.io`
- **Key constraint**: Cloudflare Workers free plan limits subrequests to 50/invocation
  - rolling endpoint optimized via batch queries (2 subrequests/week instead of 14)
- **Subrequest strategy**: Individual steps via HTTP endpoints; cron runs full chain

## Project
SharperX — personal work tracker for 3 indie apps: labanvang, shadora, anan.
Stack: Cloudflare Workers + Turso (SQLite) + Vercel (React) + Telegram Bot.

## Code Rules
- Modular files only. One function = one file where possible.
- No hardcoded values. All config via .env.
- Every module must be independently replaceable (swap without ripple effect).
- Raw data always stored. Never store only aggregates.
- Comment every function with: purpose, inputs, outputs.
- Max 150 lines per file. Split if longer.

## Stack Constraints
- DB: Turso (libSQL/SQLite). Use `lower(hex(randomblob(16)))` for UUIDs, TEXT for timestamps, single quotes for SQL string literals (never double quotes).
- Backend: Cloudflare Workers only. No Node.js server.
- Frontend: React + Vercel. No Next.js — plain Vite React.
- Telegram: Raw Bot API (https://api.telegram.org). No Telegraf library.
- Email: Resend SDK only.
- Charts: Recharts only.

## Key DB Schema (apps table)
```
id TEXT PK default lower(hex(randomblob(16)))
name TEXT NOT NULL UNIQUE
display_name TEXT NOT NULL
github_repo TEXT NOT NULL DEFAULT ''
color TEXT NOT NULL DEFAULT '#ffffff'
weekly_hour_target INTEGER NOT NULL DEFAULT 0
created_at TEXT NOT NULL DEFAULT strftime(...)
```

## File Structure (strict)
```
SharperX/
├── AGENTS.md              ← this file
├── .env                   ← all required vars
├── /workers               ← Cloudflare Workers
│   ├── telegram-webhook/
│   ├── daily-ping/        ← consolidated: changelog, bugs, github, reminder, email
│   ├── weekly-report/
│   ├── aw-ingest/          ← POST /api/aw-ingest, batch sessions into Turso
│   └── lib/               ← shared utils (compare.js, aw-mapping.js, triangulation.js)
├── /web                   ← Vite React dashboard
│   └── /src
├── /db
│   ├── v1-migration.sql   ← migration script (8 new tables)
│   └── v2-aw-migration.sql ← AW tracking tables (aw_sessions, aw_daily_summary, aw_project_daily)
├── /scripts
│   ├── aw-bridge.js       ← local script: pulls AW data, POSTs to worker
│   ├── README.md          ← setup steps for scripts
│   └── update-agents.sh
```

## Naming Conventions
- Workers: kebab-case folders, index.js entry
- React: PascalCase components, camelCase utils
- DB tables: snake_case
- ENV vars: SCREAMING_SNAKE_CASE

## Error Handling
- Every async function wrapped in try/catch.
- Log errors with: timestamp + function name + error message.
- Never silent failures — always console.error or Telegram alert.

## AWS Auto-Tracking Infra
- ActivityWatch runs locally on Mac (localhost:5600)
- `/scripts/aw-bridge.js` pulls yesterday's events daily, POSTs to worker
- `/workers/aw-ingest/` — receives events, batch-inserts into Turso
- `/workers/lib/aw-mapping.js` — categorizes events (project/context categories)
- Cron: `0 1 * * *` runs bridge daily (installed via crontab)
- Tuning: review `unknown` category weekly, add patterns to `aw-mapping.js`
- **Telegram AW summary**: After evening check-in, shows 📊 AW today (projects/effective/AI hrs, vs yesterday focus delta)
- **Triangulation engine**: `/workers/lib/triangulation.js` — 4 rule-based detectors (screen_on_mind_off, deep_thinking, distraction_spike, over_reporting) appended to email + Telegram

## Cloudflare Workers Notes
- Free plan: max 50 subrequests/invocation (DB queries + GitHub API + Telegram + Resend all count)
- Max 5 cron triggers. Currently 3 used (daily-ping: 1, telegram-webhook: 0, weekly-report: 0, aw-ingest: 0)
- Secrets set via `wrangler secret put` (not env vars in wrangler.toml)
- Env vars set via `wrangler.toml` [vars] for non-sensitive config
- Cron uses `scheduled` handler; HTTP fetch for manual triggers / testing

## Project Requirements (CHANGELOG.md)
- Every project repo MUST have `CHANGELOG.md` at root. Auto-tracking parser reads it daily.
- Format:
  ```
  # Changelog
  ## [version] — YYYY-MM-DD
  ### Added
  - item 1
  - item 2
  ### Fixed
  - fix 1
  ### Changed
  - change 1
  ### Next
  - upcoming
  ```
- Sections: `### Added`, `### Fixed`, `### Changed`, `### Next` — exact match required.
- Parser uses `- ` or `* ` bullets. Sub-sections (###) terminate current section.
- No CHANGELOG.md = no changelog auto-tracking for that project.

## Do Not Build (V1 scope - done, V2 scope - blocked)
- No AI analysis (V2)
- No auth system (V3)



"When ask for API key, tokens
 1. Never ask for token in chat
 2. Use: wrangler login (browser auth)
 3. Or read from .env (already set)
 4. Deploy via: wrangler deploy
 
 Tokens stay in files, never typed."

 ## LOCAL FILE MAP REGISTER
- `./docs/prd.md` — Product Specs & Core Logic[cite: 2, 3].
- `./docs/changelog.md` — Project Changelog[cite: 2, 3].
- `./docs/bugs.md` — Local Bug Tracker (Update immediately on task `[FAIL]`).
- `./docs/roadmap.md` — Milestone timelines and execution priority.