# 🚀 Weekly Work Tracker — V0 MVP Prompt
> Paste this into OpenCode to start. One task at a time.

---

## CONTEXT (read first)

I'm building a personal work tracker for 3 indie apps:
- 🟡 labanvang (Mon/Tue — 14hr/week target)
- 🌑 shadora (Wed/Thu — 14hr/week target)
- 🏥 health-tracker (Fri — 7hr/week target)

Stack: Cloudflare Workers + Turso (SQLite) + Vercel (React) + Telegram Bot API
Goal: V0 only — data flows, bot works, nothing fancy.
Read AGENTS.md before writing any code.

---

## TASK 1 — Database Schema
> @db-agent

Create `/db/schema.sql` with these tables:

```sql
-- apps (seed with 3 apps)
-- checkins (daily log from Telegram)
-- commits (GitHub auto-sync)

apps:
  id UUID PK
  name TEXT (labanvang | shadora | health-tracker)
  display_name TEXT
  github_repo TEXT  -- 'username/repo'
  color TEXT        -- hex color
  weekly_hour_target INT
  created_at TIMESTAMPTZ

checkins:
  id UUID PK
  app_id UUID FK→apps
  date DATE
  shipped TEXT          -- what was built/fixed
  focus_hours DECIMAL
  bugs_fixed INT
  bugs_found INT
  user_talks INT
  blocked BOOLEAN
  blocked_reason TEXT
  created_at TIMESTAMPTZ

commits:
  id UUID PK
  app_id UUID FK→apps
  commit_sha TEXT UNIQUE
  message TEXT
  additions INT
  deletions INT
  is_fix_commit BOOLEAN  -- message contains fix/bug/hotfix
  committed_at TIMESTAMPTZ
  created_at TIMESTAMPTZ
```

Also create `/db/seed.sql` — insert 3 apps with placeholder github_repo values.
Output: two SQL files only.

---

## TASK 2 — Telegram Webhook Worker
> @telegram-agent

Create `/workers/telegram-webhook/index.js`

This Cloudflare Worker:
1. Receives POST from Telegram
2. Parses evening check-in message in this format:
```
app: labanvang
shipped: Fixed Stripe webhook
hours: 6
bugs_found: 2
bugs_fixed: 1
talks: 1
blocked: no
```
3. Fuzzy parse: tolerate missing fields, wrong order, extra spaces
4. Insert into Turso `checkins` table via libsql HTTP API
5. Reply to user with confirmation:
```
✅ LABANVANG logged — Mon Jun 29
→ 6hrs | 2 bugs found | 1 fixed | 1 talk
→ Shipped: Fixed Stripe webhook
See dashboard: [DASHBOARD_URL]
```
6. If parse fails → reply with correct format example

ENV vars needed:
- TELEGRAM_BOT_TOKEN
- TELEGRAM_CHAT_ID
- TURSO_URL
- TURSO_AUTH_TOKEN
- DASHBOARD_URL

Also create `/workers/telegram-webhook/wrangler.toml`

---

## TASK 3 — Daily Ping Worker
> Use default agent

Create `/workers/daily-ping/index.js`

Cloudflare Worker with cron trigger. Sends two messages per day:

MORNING (9AM Vietnam time = UTC+7 → 2AM UTC):
```
🟡 Good morning! Today: LABANVANG day
What's your ONE goal?
Reply with your goal and I'll log it.
```
(Detect app from weekday: Mon/Tue=labanvang, Wed/Thu=shadora, Fri=health-tracker, Sat=flex, Sun=rest)

EVENING (9PM Vietnam = 2PM UTC):
```
🟡 LABANVANG check-in time!

Reply format:
app: labanvang
shipped: [what you built]
hours: [number]
bugs_found: [number]
bugs_fixed: [number]
talks: [number]
blocked: yes/no
```

ENV vars:
- TELEGRAM_BOT_TOKEN
- TELEGRAM_CHAT_ID

Also create `/workers/daily-ping/wrangler.toml` with cron:
```
[triggers]
crons = ["0 2 * * 1-6", "0 14 * * 1-6"]
```

---

## TASK 4 — GitHub Sync Worker
> Use default agent

Create `/workers/github-sync/index.js`

Cloudflare Worker that:
1. Runs daily at midnight (UTC)
2. Reads all apps from Turso (with github_repo field)
3. For each app: calls GitHub API `/repos/{owner}/{repo}/commits`
   - Filter: only commits from last 24hrs
   - Extract: sha, message, additions, deletions, committed_at
   - Set is_fix_commit: true if message contains fix/bug/hotfix/patch
4. Insert new commits into Turso (skip if sha already exists)
5. On GitHub token expiry: log error + skip silently

ENV vars:
- GITHUB_TOKEN
- TURSO_URL
- TURSO_AUTH_TOKEN

wrangler.toml cron: `"0 0 * * *"` (midnight daily)

---

## TASK 5 — Web Dashboard (Basic)
> Use default agent

Create `/web/` — Vite React app

Single page only (`/`):
- Show raw checkin log as table (most recent first)
- Show commit count per app (today + this week)
- Three app columns side by side

Data: fetch from Turso via HTTP API directly (no backend needed for V0)

Components needed:
- `AppColumn.jsx` — one column per app
- `CheckinTable.jsx` — recent logs
- `CommitCount.jsx` — today/week counts

Style: dark theme, minimal, no animations
Colors:
- labanvang: #F5C518
- shadora: #6C63FF
- health-tracker: #22c55e
- background: #0f0f0f
- card: #1a1a1a
- text: #e5e5e5

---

## TASK 6 — Environment Setup
> Use default agent

Create these files:

`.env.example`:
```bash
# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=

# Turso
TURSO_URL=
TURSO_AUTH_TOKEN=

# GitHub
GITHUB_TOKEN=

# App
DASHBOARD_URL=https://your-tracker.vercel.app
APP_LABANVANG_REPO=username/labanvang
APP_SHADORA_REPO=username/shadora
APP_HEALTH_REPO=username/health-tracker
```

`README.md` with setup steps:
1. Create Turso DB → get URL + token
2. Run schema.sql + seed.sql
3. Create Telegram bot via @BotFather → get token
4. Get your Telegram chat ID
5. Create GitHub personal token (read:repo scope)
6. Deploy workers: `wrangler deploy` in each /workers/* folder
7. Set Telegram webhook: curl command included
8. Deploy web: `vercel deploy` in /web folder

---

## BUILD ORDER

Run tasks in sequence. Do not start Task 2 until Task 1 SQL files exist.
After each task: confirm files created, no errors, before proceeding.

## DONE WHEN

- [ ] schema.sql + seed.sql created
- [ ] Telegram bot replies to check-in message
- [ ] Daily ping fires at 9AM + 9PM Vietnam time
- [ ] GitHub sync runs and stores commits
- [ ] Web page shows data from Turso
- [ ] .env.example lists all required vars
