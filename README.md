# SharperX

Personal work tracker for 3 indie apps. Stack: Cloudflare Workers + Turso (SQLite) + Vite React + Telegram.

## Setup

### 1. Turso Database

```bash
# Install Turso CLI
curl -sSfL https://get.turso.tech | bash

# Create database
turso db create sharperx

# Get URL + auth token
turso db show sharperx --url
turso db tokens create sharperx

# Run migrations
turso db shell sharperx < db/schema.sql
turso db shell sharperx < db/seed.sql
```

### 2. Telegram Bot

```bash
# Create bot via @BotFather on Telegram
# Get TELEGRAM_BOT_TOKEN

# Get your chat ID:
# 1. Message your bot
# 2. Visit: https://api.telegram.org/bot<TOKEN>/getUpdates
# 3. Copy the chat ID from the response
```

### 3. GitHub Token

Create a personal access token at https://github.com/settings/tokens with `repo` (read-only) scope.

### 4. Update Repos in DB

```bash
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/labanvang' WHERE name = 'labanvang'"
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/shadora' WHERE name = 'shadora'"
turso db shell sharperx "UPDATE apps SET github_repo = 'your-username/health-tracker' WHERE name = 'health-tracker'"
```

### 5. Deploy Workers

```bash
# Set secrets for each worker
cd workers/telegram-webhook
wrangler secret put TELEGRAM_BOT_TOKEN
wrangler secret put TELEGRAM_CHAT_ID
wrangler secret put TURSO_URL
wrangler secret put TURSO_AUTH_TOKEN
wrangler secret put DASHBOARD_URL
wrangler deploy

cd ../daily-ping
wrangler secret put TELEGRAM_BOT_TOKEN
wrangler secret put TELEGRAM_CHAT_ID
wrangler deploy

cd ../github-sync
wrangler secret put GITHUB_TOKEN
wrangler secret put TURSO_URL
wrangler secret put TURSO_AUTH_TOKEN
wrangler deploy
```

### 6. Set Telegram Webhook

```bash
curl -F "url=https://sharperx-telegram-webhook.your-subdomain.workers.dev" \
  https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook
```

### 7. Deploy Web Dashboard

```bash
cd web
cp .env.example .env
# Fill in VITE_TURSO_URL and VITE_TURSO_AUTH_TOKEN
npm install
npm run build
npx vercel deploy --prod
```

## Usage

1. Every morning (9AM Vietnam) you'll receive a goal prompt via Telegram
2. Every evening (9PM Vietnam) you'll receive a check-in reminder
3. Reply with your check-in data; the bot stores it in Turso
4. View your dashboard at the deployed web URL

## Project Structure

```
SharperX/
├── db/
│   ├── schema.sql        # Turso table definitions
│   └── seed.sql          # Seed the 3 apps
├── workers/
│   ├── telegram-webhook/ # Receives check-in messages
│   ├── daily-ping/       # Morning/evening reminders
│   └── github-sync/      # Auto-sync GitHub commits
└── web/                  # Vite React dashboard
    └── src/
        ├── components/
        │   ├── AppColumn.jsx
        │   ├── CheckinTable.jsx
        │   └── CommitCount.jsx
        ├── App.jsx
        ├── turso.js
        └── constants.js
```
