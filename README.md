# SharperX

Personal work tracker for 3 indie apps. Stack: Cloudflare Workers + Turso (SQLite) + Vite React + Telegram.

## Setup

### 0. Environment Variables (one file)

```bash
cp .env.example .env
# Fill in all values — this single .env feeds everything
```

### 1. Turso Database

```bash
turso db create sharperx
turso db show sharperx --url     # → TURSO_URL
turso db tokens create sharperx  # → TURSO_AUTH_TOKEN
turso db shell sharperx < db/schema.sql
turso db shell sharperx < db/seed.sql
```

### 2. Telegram Bot

Create bot via @BotFather → get `TELEGRAM_BOT_TOKEN`. Message it, then visit `https://api.telegram.org/bot<TOKEN>/getUpdates` to get your `TELEGRAM_CHAT_ID`.

### 3. GitHub Token

Generate at https://github.com/settings/tokens with `repo` (read-only) scope → `GITHUB_TOKEN`.

### 4. Update Repos in DB

```bash
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/labanvang' WHERE name = 'labanvang'"
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/shadora' WHERE name = 'shadora'"
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/health-tracker' WHERE name = 'health-tracker'"
```

### 5. Local Development

```bash
# Link root .env to all workers
./scripts/link-env.sh

# Run any worker locally
cd workers/telegram-webhook && wrangler dev
```

### 6. Deploy Workers

```bash
# Deploy all secrets from root .env to all workers
./scripts/set-secrets.sh

# Deploy each worker
for dir in workers/*/; do
  cd "$dir" && wrangler deploy && cd ../..
done
```

### 7. Set Telegram Webhook

```bash
curl -F "url=https://sharperx-telegram-webhook.your-subdomain.workers.dev" \
  https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook
```

### 8. Deploy Web Dashboard

```bash
cp web/.env.example web/.env
# Fill in VITE_TURSO_URL and VITE_TURSO_AUTH_TOKEN (same values as root .env)
cd web && npm install && npm run build && vercel deploy --prod
```

## Auto Check-in

The script `scripts/auto-checkin.sh` scans your projects for commits and auto-generates check-ins in Turso. Also checks for CHANGELOG.md, ROADMAP.md, BUGS.md, FIXES.md — if missing, notifies via Telegram.

Modes:
- **Local** — scans 3 project folders (Labanvang, shadora, Health tracker) → creates check-ins
- **CI** — scans SharperX repo commits → sends Telegram summary (no app guess)

Run locally:
```bash
./scripts/auto-checkin.sh           # scan all 3 projects
./scripts/auto-checkin.sh --dry-run # preview only
```

GitHub Actions auto-runs Mon-Fri 12:30 UTC (7:30PM Vietnam). Add these **repo secrets**:

| Secret | Value |
|---|---|
| `TURSO_URL` | `https://sharperx-minz.aws-us-east-2.turso.io` |
| `TURSO_AUTH_TOKEN` | (see `.env` line 4) |
| `TELEGRAM_BOT_TOKEN` | (see `.env` line 1) |
| `TELEGRAM_CHAT_ID` | `1166391687` |

Or install as local cron:
```bash
cp scripts/com.sharperx.autocheckin.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.sharperx.autocheckin.plist
```

## Usage

1. Every morning (9AM Vietnam) — goal prompt via Telegram
2. Auto check-in runs at 7:30PM — scans commits, stores data
3. Every evening (9PM Vietnam) — check-in reminder (add missing details)
4. Reply with check-in data; bot stores it in Turso
5. View dashboard at the deployed web URL

## Project Structure

```
SharperX/
├── .env                 ← ALL secrets (single source of truth)
├── .env.example         ← template with empty values
├── scripts/
│   ├── link-env.sh              ← copies .env → workers/*/.dev.vars
│   ├── set-secrets.sh           ← deploys .env → wrangler secret put
│   ├── auto-checkin.sh          ← scans projects, auto-generates check-ins
│   └── com.sharperx.autocheckin.plist  ← launchd cron config
├── db/
│   ├── schema.sql
│   └── seed.sql
├── workers/
│   ├── telegram-webhook/
│   ├── daily-ping/
│   └── github-sync/
└── web/
    ├── .env.example     ← VITE_ prefixed vars for Vite
    └── src/
        ├── components/
        │   ├── AppColumn.jsx
        │   ├── CheckinTable.jsx
        │   └── CommitCount.jsx
        ├── App.jsx
        ├── turso.js
        └── constants.js
```
