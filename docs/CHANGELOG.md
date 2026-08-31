# Changelog

## [0.1.0] — 2026-07-24

### Changed
- Merged cron triggers: daily-ping + weekly-report into single `sharperx-daily-ping` worker (2 crons on 1 worker, 3/5 slots free)
- Extracted `generateWeeklyReport` into `workers/lib/weekly-report.js` shared lib
- Deleted standalone `sharperx-weekly-report` worker
- Merged telegram-webhook + aw-ingest into single `sharperx-ingest` worker (2 workers total now)

## [0.1.0] — 2026-06-29

### Added
- V0 MVP — full pipeline: Telegram bot → Turso DB → GitHub sync → web dashboard
-  +  — 3 tables (apps, checkins, commits)
-  — receives check-in messages, fuzzy parses, stores in Turso
-  — cron for morning goal prompt + evening check-in reminder (9AM/9PM Vietnam)
-  — cron for fetching commits from GitHub API daily
-  — Vite React dashboard with dark theme, 3 app columns, check-in table, commit counts
- ===== SharperX Auto Check-in — 2026-06-30 (Tuesday) =====

━━━ labanvang ━━━
  ⚠ Missing: •ROADMAP.md •BUGS.md •FIXES.md
  📝 25 commits (0 fixes, 0 features)
  → fail loud on empty Resend domain set; harden lead pipeline against silent breakage; lock debug-notify with ?key=, revert from-address; send email from onboarding@resend.dev; add /api/debug-notify endpoint; macro toggle for pro only, news paging config, lead notify expansion; update 2026-06-30 02:46 UTC; gold update 2026-06-30 02:31 UTC; auto-unlock Pro after phone-gate submit; update news + slider tests to match current UI; gold update 2026-06-30 01:43 UTC; preserve ai_analysis/du_dinh fields in update_gold; update 2026-06-29 22:07 UTC; update 2026-06-29 19:50 UTC; gold update 2026-06-29 18:32 UTC; update 2026-06-29 17:33 UTC
  ✅ Stored check-in (HTTP 200)
  📨 Telegram confirmation sent

━━━ shadora ━━━
  ⚠ Missing: •ROADMAP.md •BUGS.md •FIXES.md
  📭 No commits — skipping

━━━ anan ━━━
  ⚠ Not found — skipping

📨 Sent missing-files suggestion to Telegram

===== Done ===== — scans project folders for commits + tracking files, auto-generates check-ins
- Linking .env to workers...
  ✓ daily-ping/.dev.vars
  ✓ lib/.dev.vars
  ✓ telegram-webhook/.dev.vars
  ✓ weekly-report/.dev.vars

Done. Run workers locally with: wrangler dev + Deploying secrets to all workers...

--- sharperx-daily-ping ---

 ⛅️ wrangler 4.105.0
────────────────────
🌀 Creating the secret for the Worker "sharperx-daily-ping" 
✨ Success! Uploaded secret TELEGRAM_BOT_TOKEN

 ⛅️ wrangler 4.105.0
────────────────────
🌀 Creating the secret for the Worker "sharperx-daily-ping"  — single  source of truth for all workers
-  — GitHub Action cron for daily commit summary

## [0.2.0] — 2026-06-30

### Added
-  — comparison engine: getDayMetrics, getWeekMetrics, calcDelta, getRollingWeeks
-  endpoints — today/week/rolling/all comparison with delta percentages
- ComparisonCard React component — metric table with delta badges (up/down/flat)
- RollingTrendChart React component — 4-week line chart with metric selector (Recharts)
- FeaturesChangelog React component — ranked feature list by value
- Telegram daily delta — evening check-in shows % change vs yesterday
- Telegram weekly delta — Sunday report shows week-over-week change
-  — standalone worker for Sunday email + Telegram report
-  — deduplicated features endpoint with value ranking
-  app entry — track the meta-project itself

### Fixed
- Commits UNIQUE:  →  — monorepo apps get own copies
- Dashboard grid:  →  — adapts to N apps
-  subrequest limit: removed rolling data (65→33 subreqs)
- Dashboard columns: add  — prevents content overflow
- Column expansion from long commit messages
- Shadora CHANGELOG.md was pushed to wrong repo (reverted)

### Changed
- Dashboard: apps sorted by activity (commits + checkins), most active first
- Rolling weeks: filter out empty weeks, only show weeks with data
- Week labels:  →  format
-  GitHub repo:  → 
-  consolidated into  worker
