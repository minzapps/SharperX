# Weekly Work Tracker — Project Rules
> OpenCode AGENTS.md — commit this file to Git

## Project
Solo indie hacker tracker. Monitors 3 apps: labanvang, shadora, health-tracker.
Stack: Cloudflare Workers + Turso (SQLite) + Vercel (React) + Telegram Bot.

## Code Rules
- Modular files only. One function = one file where possible.
- No hardcoded values. All config via .env.
- Every module must be independently replaceable (swap without ripple effect).
- Raw data always stored. Never store only aggregates.
- Comment every function with: purpose, inputs, outputs.
- Max 150 lines per file. Split if longer.

## Stack Constraints
- DB: Turso (libsql). Never use Supabase or Postgres syntax.
- Backend: Cloudflare Workers only. No Node.js server.
- Frontend: React + Vercel. No Next.js — plain Vite React.
- Telegram: Raw Bot API (https://api.telegram.org). No Telegraf library.
- Email: Resend SDK only.
- Charts: Recharts only.

## File Structure (strict)
```
weekly-tracker/
├── AGENTS.md              ← this file
├── .env.example           ← all required vars listed
├── /workers               ← Cloudflare Workers
│   ├── telegram-webhook/
│   ├── daily-ping/
│   ├── github-sync/
│   └── weekly-report/
├── /web                   ← Vite React dashboard
│   └── /src
└── /db
    └── schema.sql         ← Turso migrations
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

## Build Order (V0 MVP only)
1. db/schema.sql first
2. workers/telegram-webhook second
3. workers/daily-ping third
4. workers/github-sync fourth
5. web dashboard last

## Token Security
Never paste secrets in chat. Use .env only.
Agent reads .env, never asks you to paste.
If asked: refuse + say "token in .env".

## Do Not Build (V0 scope)
- No AI analysis (V2)
- No email reports (V1)
- No efficiency scoring (V1)
- No weekly reports (V1)
- No auth system (V3)
