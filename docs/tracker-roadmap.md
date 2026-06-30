# 📊 Weekly Work Tracker — BOA Complete Roadmap
> All ideas captured. Mapped to V0→V3.

---

## V0 — MVP (Friday #1, ~4hrs)
> **Goal: Just log. Nothing breaks. Data flows.**

```
TELEGRAM:
□ Bot created via @BotFather
□ Evening check-in (simple format):
    app / shipped / hours / bugs_fixed / blocked
□ Bot replies: "✅ Logged"
□ NO analysis yet. just store.

DB (Turso):
□ apps table (3 apps seeded)
□ checkins table (raw data only)
□ commits table (GitHub auto-sync)

CLOUDFLARE WORKERS:
□ telegram-webhook (receive + store)
□ daily-ping 9AM (morning goal)
□ daily-ping 9PM (check-in prompt)
□ github-sync midnight (commits)

WEB:
□ Single page — raw log table
□ No charts yet
□ Just confirm data is flowing

REPORTS:
□ Telegram daily brief (5 lines, auto after checkin)
□ NO email yet
□ NO AI yet
```

**Done = data stored correctly for 3 days**

---

## V1 — Standard (Friday #2 + Saturday, ~9hrs)
> **Goal: Real metrics. Daily + weekly reports. Dashboard.**

```
TELEGRAM UPGRADES:
□ Full check-in format:
    app / shipped / hours
    bugs_found / bugs_fixed / bug_note
    talks / talk_note
    tool1: claude-desktop | msgs: N | quality: 1-5
    tool2: roo-deepseek | tokens: N | cost: $N
    session_type: deep/shallow
    work_cat: built/fixed/talked/planned
    debt: [note]
    blocked: y/n
□ Fuzzy parser (typo-tolerant)
□ Button-based numbers option (less friction)
□ Streak counter per app ("🔥 5 day streak!")
□ Milestone celebration trigger 🎉

DB ADDITIONS:
□ token_usage table
□ milestones table
□ weekly_reports table
□ session_type field
□ work_category field
□ streak tracking

CLOUDFLARE ADDITIONS:
□ weekly-report cron (Sunday 9AM)
□ github health check (alert if token expires)
□ rules engine (hardcoded blindspot detection):
    - hours>6 AND commits<2 → flag
    - quality_self>4 AND bugs_found>3 → flag
    - same debt note 2+ weeks → flag
    - user_talks=0 two weeks → flag
    - cost_per_commit rising 3 weeks → flag
    - app hours <50% planned 2 weeks → flag
    - energy<3 AND hours>target → flag

WEB DASHBOARD:
□ Overview page — 3 app cards side by side:
    hours bar (planned vs actual)
    commits count
    bug fix rate
    milestone progress %
    streak counter
□ App detail page /app/[name]:
    daily hours chart (bar)
    commit activity
    bug trend line
    tool time breakdown
    work category breakdown (built/fixed/talked/planned)
    daily log history (scrollable)
□ Weekly page /weekly:
    week selector [←][→]
    week-over-week comparison table
    efficiency score trend (4-week rolling)

EFFICIENCY METRICS:
□ commit/hour ratio
□ bug fix rate %
□ hours adherence %
□ cost per commit
□ token efficiency (tokens per commit)
□ composite efficiency score (0-100)
□ week-over-week delta for all metrics

EMAIL (Resend — free 3k/mo):
□ Daily email after check-in:
    full day metrics
    bug detail
    token breakdown
    week-to-date running totals
    tomorrow schedule reminder
□ Weekly email Sunday:
    per-app full metrics table
    week-over-week comparison
    rules engine flags
    next week schedule

REPORTS MATRIX:
□ Daily Telegram  → 5 lines brief
□ Daily Email     → full day log
□ Weekly Telegram → 10 lines brief + link
□ Weekly Email    → full HTML report
□ Web Dashboard   → always live
```

**Done = full observability. No blindspots in data.**

---

## V2 — Advanced (~2 weekends)
> **Goal: AI analysis. Energy map. Revenue. Real intelligence.**

```
AI ANALYSIS ENGINE:
□ Daily Claude API call after check-in:
    inject: today + last 7 days same app
    output: 3-line BOA insight + 1 action
    persona: Karpathy+Buffett+TNH+Ferriss
□ Weekly Claude API deep analysis:
    inject: full week all 3 apps
    inject: previous 3 weeks comparison
    inject: schedule plan vs actual
    inject: all flagged blindspots
    output structure:
      1. EFFICIENCY VERDICT (2 lines)
      2. BLINDSPOT ALERT (top 1)
      3. HABIT PATTERN FOUND (data-backed)
      4. ONE CHANGE NEXT WEEK
      5. RED FLAGS (max 3 bullets)
□ Prompt: BOA persona, brutally honest,
  no flattery, detect avoidance patterns

ENERGY MAP:
□ Add energy_rating 1-5 to checkin
□ Add energy_note (what gave/drained energy)
□ Web: energy heatmap calendar view
□ AI correlates energy → output quality
□ Weekly: "Your best work = high energy + deep session"

WORK CATEGORY ANALYSIS:
□ built/fixed/talked/planned ratio per week
□ AI flags imbalance:
    "80% fixing = reactive, not building"
    "0% talked = building in vacuum"
□ Web: stacked bar chart per app

DEEP VS SHALLOW TRACKING:
□ session_type field active in V1
□ V2: AI correlates session_type → output
□ "Deep sessions = 3x commits/hr vs shallow"

KILL SIGNAL SYSTEM:
□ Define thresholds per app (set on setup):
    efficiency_score < 40 for 4 weeks → alert
    hours_adherence < 50% for 3 weeks → alert
□ AI recommends: "Cut, pivot, or recommit"
□ Telegram: "⚠️ SHADORA kill signal triggered"

SUNDAY INTERACTIVE REVIEW:
□ Bot asks questions, you reply:
    "Rate this week's Labanvang energy (1-5)?"
    "Milestone % for Shadora?"
    "Any schedule changes next week?"
□ Saves to milestones table
□ Feeds into weekly report

TIME-TO-FIRST-USER COUNTER:
□ Track days since project start
□ Track first user_talk date
□ Dashboard: "Day 47 — still no user talks 🚩"

REVENUE TRACKING (post-launch):
□ Add revenue table:
    app_id / date / amount / source / note
□ New metrics:
    revenue per commit
    revenue per AI dollar spent
    cost vs revenue ratio
□ Dashboard: revenue tab per app
□ Weekly email: P&L section

DATA EXPORT:
□ CSV export button per app
□ Full raw data download
□ Never locked into own tool (Tri Dao rule)

OFFLINE FALLBACK:
□ Cache last check-in locally in bot
□ Sync when connection restores
□ "Stored offline, will sync" message
```

**Done = AI knows your habits better than you do.**

---

## V3 — Scale + Sell (~1 month)
> **Goal: Package tracker as product. Sell to indie hackers.**

```
PRODUCTIZE:
□ Multi-user auth (Cloudflare + Turso per user)
□ Onboarding flow:
    add your apps (name, repo, schedule)
    connect GitHub
    connect Telegram
    set weekly targets
    define kill signals
□ Pricing: $9/mo or $79/yr
□ Free tier: 1 app only

BUILD IN PUBLIC MODE:
□ Toggle: "Share weekly summary publicly"
□ Auto-generate tweet/X post from weekly report
□ Public profile page: tracker.app/username
□ "Built with DevLife Tracker" badge

LANDING PAGE:
□ Hero: "Know exactly how you work"
□ Show your own real data as demo
□ Pieter Levels style: simple, fast, honest
□ Stripe integration

MARKETPLACE OF BOA PERSONAS:
□ Let users choose their BOA:
    Karpathy mode (tech-focused)
    Buffett mode (efficiency-focused)
    TNH mode (mindful pacing)
    Custom (define your own advisors)

INTEGRATIONS:
□ Linear / GitHub Issues (auto bug import)
□ Toggl (auto time tracking)
□ Stripe (auto revenue tracking)
□ Twitter/X (build-in-public auto-post)

ANALYTICS FOR THE TRACKER:
□ Which features used most?
□ Churn signals (stopped check-ins)
□ Revenue dashboard for the tracker itself
```

**Done = tracker becomes app #4 that generates revenue.**

---

## Summary Table

```
┌────────┬──────────┬─────────────────────────────────────┐
│VERSION │ TIME     │ OUTCOME                             │
├────────┼──────────┼─────────────────────────────────────┤
│ V0 MVP │ 4 hrs    │ Data flows. Bot works. Nothing       │
│        │ Fri #1   │ breaks. Baseline captured.           │
├────────┼──────────┼─────────────────────────────────────┤
│ V1 STD │ 9 hrs    │ Full metrics. Rules engine.          │
│        │ Fri+Sat  │ Dashboard. Daily+weekly reports.     │
├────────┼──────────┼─────────────────────────────────────┤
│ V2 ADV │ 2 wknds  │ AI analysis. Energy map. Revenue.    │
│        │          │ Blindspot AI. Kill signals.          │
├────────┼──────────┼─────────────────────────────────────┤
│ V3 SCA │ 1 month  │ Multi-user. Sell it. Build public.  │
│        │          │ $9/mo product for indie hackers.     │
└────────┴──────────┴─────────────────────────────────────┘
```

---

## Stack Per Version

```
ALL VERSIONS:
→ Turso (SQLite, free)
→ Cloudflare Workers + Cron (free)
→ Vercel (React dashboard, free)
→ Telegram Bot API (free)
→ GitHub API (free)

V1 ADDS:
→ Resend (email, free 3k/mo)

V2 ADDS:
→ Claude API (~$1-4/week)

V3 ADDS:
→ Stripe (payments)
→ Custom domain
→ Cloudflare R2 (file storage)
```

---

## Immediate Next Action

```
TODAY:
1. Create repo: weekly-tracker/
2. Create .env with all credentials
3. Say "generate prompt" → Roo Code starts V0
```
