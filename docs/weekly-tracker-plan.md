# 📊 Weekly Work Tracker — Full Project Plan
> Stack: VS Code + Roo Code + DeepSeek/OpenRouter + Supabase + Telegram Bot + Vercel

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        SYSTEM MAP                           │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  [Telegram Bot] ←→ [Supabase Edge Function] ←→ [Supabase]  │
│       ↑                      ↑                     ↑        │
│  Daily ping             Cron trigger           DB + Auth    │
│  User reply             Weekly agent                        │
│                              ↑                              │
│                        [Claude API]                         │
│                     (weekly analysis)                       │
│                                                             │
│  [GitHub API] ──→ [Supabase] ←── [Web Dashboard / Vercel]  │
│  (auto commits)    (store all)    (React + charts)          │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 📁 Folder Structure

```
weekly-tracker/
├── /web                    ← React dashboard (Vercel deploy)
│   ├── /src
│   │   ├── /pages
│   │   │   ├── index.jsx         ← Overview: 3 apps side by side
│   │   │   ├── app/[name].jsx    ← Deep view per app
│   │   │   └── weekly.jsx        ← AI weekly report
│   │   ├── /components
│   │   │   ├── AppCard.jsx       ← App summary card
│   │   │   ├── MetricBar.jsx     ← Progress bars
│   │   │   ├── CommitChart.jsx   ← Git commit history
│   │   │   ├── HoursChart.jsx    ← Hours planned vs actual
│   │   │   ├── DailyLog.jsx      ← Log entries per day
│   │   │   └── WeeklyReport.jsx  ← AI analysis display
│   │   ├── /lib
│   │   │   ├── supabase.js       ← Supabase client
│   │   │   └── api.js            ← Data fetch helpers
│   │   └── App.jsx
│   └── package.json
│
├── /supabase
│   ├── /functions
│   │   ├── telegram-webhook/     ← Receives Telegram messages
│   │   ├── daily-ping/           ← 9AM + 9PM cron triggers
│   │   ├── weekly-report/        ← Sunday cron → Claude API
│   │   └── github-sync/          ← Daily GitHub commit pull
│   └── /migrations
│       ├── 001_schema.sql        ← All tables
│       └── 002_seed.sql          ← Apps seed data
│
└── /docs
    └── setup.md                  ← ENV vars + deploy guide
```

---

## 🗄️ Database Schema

```sql
-- Apps table (static, your 3 apps)
CREATE TABLE apps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,          -- 'labanvang', 'shadora', 'health-tracker'
  display_name TEXT,
  github_repo TEXT,            -- 'username/repo' for commit tracking
  color TEXT,                  -- '#F5C518', '#1a1a2e', '#22c55e'
  weekly_hour_target INT,      -- 14, 14, 7
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Daily check-ins (from Telegram)
CREATE TABLE checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID REFERENCES apps(id),
  date DATE NOT NULL,
  shipped TEXT,                -- "Fixed Stripe webhook"
  focus_hours DECIMAL(4,1),   -- 6.5
  bugs_fixed INT DEFAULT 0,
  user_talks INT DEFAULT 0,
  user_talk_insight TEXT,      -- "Users want dark mode"
  tool_claude_hours DECIMAL(4,1) DEFAULT 0,
  tool_codex_hours DECIMAL(4,1) DEFAULT 0,
  tool_other_hours DECIMAL(4,1) DEFAULT 0,
  blocked BOOLEAN DEFAULT FALSE,
  blocked_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- GitHub commits (auto-captured)
CREATE TABLE commits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID REFERENCES apps(id),
  commit_sha TEXT UNIQUE,
  message TEXT,
  committed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Weekly milestones (Sunday manual update)
CREATE TABLE milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID REFERENCES apps(id),
  week_start DATE NOT NULL,    -- Monday of the week
  milestone_pct INT,           -- 0-100
  energy_rating INT,           -- 1-5
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Weekly AI reports (generated Sunday)
CREATE TABLE weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start DATE NOT NULL,
  report_markdown TEXT,        -- Full AI analysis
  red_flags JSONB,             -- Detected warning patterns
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 🤖 Telegram Bot Flow

### Morning Ping (9AM)
```
Bot: "🟡 Today: LABANVANG day
What's your ONE goal for today?"

You: "Ship the payment flow"

Bot: "Locked. See you at 9PM 💪"
```

### Evening Check-in (9PM)
```
Bot: "🟡 LABANVANG check-in time!
Reply in this format:

shipped: Fixed Stripe webhook
hours: 6
bugs: 2
talks: 1
talk_note: Users want faster load
claude_hrs: 4
codex_hrs: 2
blocked: no"

You: [reply in format above]

Bot: "✅ Logged! Today:
→ 6 hrs focused
→ 2 bugs crushed
→ 1 user talk
→ Commits: 4 (auto-detected)
See dashboard for full view."
```

### Sunday Weekly Report (10AM)
```
Bot: "📊 WEEK 24 REPORT — BOA Analysis

🟡 Labanvang:  12/14 hrs | 5 commits | 40% milestone
🌑 Shadora:    10/14 hrs | 3 commits | 25% milestone
🏥 Health:      4/7 hrs  | 1 commit  | 15% milestone

⚠️ RED FLAGS:
→ Health skipped 2 Fridays (pattern detected)
→ Shadora: 0 user talks this week

💡 BOA says: [AI-generated 3-line insight]

📱 Full report: https://your-tracker.vercel.app/weekly"
```

---

## 🌐 Web Dashboard Pages

### `/` — Overview
```
┌─────────────────────────────────────────────────────┐
│  WEEK 24          Jun 23 - Jun 29            [←][→] │
├───────────────┬───────────────┬─────────────────────┤
│ 🟡 LABANVANG  │ 🌑 SHADORA   │ 🏥 HEALTH           │
│               │               │                     │
│ 12/14 hrs     │ 10/14 hrs    │ 4/7 hrs             │
│ ████████░░    │ ███████░░░   │ ████░░░             │
│               │               │                     │
│ Commits: 5    │ Commits: 3   │ Commits: 1          │
│ Bugs: 4       │ Bugs: 2      │ Bugs: 0             │
│ Talks: 1      │ Talks: 0     │ Talks: 2            │
│               │               │                     │
│ Milestone: 40%│ Milestone:25%│ Milestone: 15%      │
│ ████░░░░░░    │ ██░░░░░░░░   │ █░░░░░░░░░          │
└───────────────┴───────────────┴─────────────────────┘

[Daily Logs ▼]        [Weekly Report →]
```

### `/app/[name]` — Deep View
```
→ Focus hours chart (daily bar, planned vs actual)
→ Commit activity heatmap
→ Bug trend line
→ User talks log with insights
→ Tool time breakdown (Claude / Codex / Other)
→ Daily log entries (scrollable history)
```

### `/weekly` — AI Report
```
→ Full BOA-style markdown report
→ Red flag warnings highlighted
→ Week-over-week comparison
→ Energy trend per app
→ Schedule adjustment suggestions
```

---

## ⚙️ Supabase Edge Functions

### 1. `telegram-webhook`
- Receives Telegram messages
- Parses evening check-in format
- Inserts into `checkins` table
- Sends confirmation reply

### 2. `daily-ping` (Cron)
- 9AM: Send morning goal ping (based on day's schedule)
- 9PM: Send evening check-in prompt
- Schedule: Mon-Sat only, skip Sunday

### 3. `github-sync` (Cron)
- Runs daily at midnight
- Pulls commits from GitHub API for each app's repo
- Inserts new commits into `commits` table

### 4. `weekly-report` (Cron)
- Runs Sunday 9AM
- Aggregates full week data
- Calls Claude API with data + BOA prompt
- Saves report to `weekly_reports`
- Sends Telegram summary

---

## 📋 Task List — Ordered for Roo Code

### PHASE 1 — Foundation (Friday #1)
```
[ ] T01 — Create Supabase project + get credentials
[ ] T02 — Run migration 001_schema.sql
[ ] T03 — Seed apps table (labanvang, shadora, health-tracker)
[ ] T04 — Create Telegram bot via @BotFather, get token
[ ] T05 — Set up Vercel project + connect GitHub repo
[ ] T06 — Create .env file with all credentials
```

### PHASE 2 — Backend Core (Friday #2)
```
[ ] T07 — Build telegram-webhook edge function (parse check-in format)
[ ] T08 — Build daily-ping edge function (morning + evening cron)
[ ] T09 — Build github-sync edge function (GitHub API → commits table)
[ ] T10 — Register Telegram webhook URL to Supabase function
[ ] T11 — Test full Telegram loop: ping → reply → DB stored
```

### PHASE 3 — AI Agent (Saturday Flex)
```
[ ] T12 — Build weekly-report edge function
[ ] T13 — Design Claude API prompt (BOA-style analysis)
[ ] T14 — Test weekly report generation with mock data
[ ] T15 — Set up all cron schedules in Supabase dashboard
```

### PHASE 4 — Web Dashboard (Saturday Flex #2)
```
[ ] T16 — Scaffold React app + install deps (recharts, supabase-js)
[ ] T17 — Build Overview page (3 app cards, week selector)
[ ] T18 — Build AppCard component (hours bar, commits, milestones)
[ ] T19 — Build App detail page (charts: hours, commits, bugs)
[ ] T20 — Build Weekly report page (AI markdown display)
[ ] T21 — Deploy to Vercel
```

### PHASE 5 — Polish (Next Friday)
```
[ ] T22 — Add week-over-week comparison charts
[ ] T23 — Add red flag detection (auto-highlight skipped days)
[ ] T24 — Mobile responsive dashboard
[ ] T25 — Sunday review reminder with milestone update prompt
```

---

## 🔑 ENV Variables Needed

```bash
# Supabase
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=          # Your personal chat ID

# GitHub
GITHUB_TOKEN=              # Personal access token (read:repo)

# Anthropic
ANTHROPIC_API_KEY=         # For weekly report generation

# App Config
APP_LABANVANG_REPO=username/labanvang
APP_SHADORA_REPO=username/shadora
APP_HEALTH_REPO=username/health-tracker
```

---

## 🤖 Roo Code Prompt (Copy-Paste to Start)

```
Build a weekly work tracker system with:

STACK: Supabase (DB + Edge Functions) + React (Vercel) + Telegram Bot

START WITH PHASE 1 + 2 only:
1. Create all Supabase migrations (schema in docs)
2. Build telegram-webhook edge function that:
   - Receives POST from Telegram
   - Parses evening check-in (format: shipped/hours/bugs/talks/claude_hrs/codex_hrs/blocked)
   - Inserts into checkins table
   - Replies with confirmation summary
3. Build daily-ping edge function that:
   - Sends 9AM morning goal prompt based on weekday schedule
   - Sends 9PM check-in prompt
   - Uses schedule: Mon/Tue=labanvang, Wed/Thu=shadora, Fri=health-tracker

Use .env for all credentials. No hardcoded values.
Generate only the backend first. I will review before frontend.
```

---

## ⏱️ Time Estimate

```
Phase 1 (Foundation):     1 hr
Phase 2 (Backend Core):   3 hrs
Phase 3 (AI Agent):       2 hrs
Phase 4 (Dashboard):      4 hrs
Phase 5 (Polish):         3 hrs
─────────────────────────────────
Total:                   ~13 hrs (2 Fridays + 1 Saturday)
```
