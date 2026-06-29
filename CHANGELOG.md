# Changelog

## [0.1.0] — 2026-06-29

### Added
- V0 MVP — full pipeline: Telegram bot → Turso DB → GitHub sync → web dashboard
- `db/schema.sql` + `db/seed.sql` — 3 tables (apps, checkins, commits)
- `workers/telegram-webhook` — receives check-in messages, fuzzy parses, stores in Turso
- `workers/daily-ping` — cron for morning goal prompt + evening check-in reminder (9AM/9PM Vietnam)
- `workers/github-sync` — cron for fetching commits from GitHub API daily
- `web/` — Vite React dashboard with dark theme, 3 app columns, check-in table, commit counts
- `scripts/auto-checkin.sh` — scans project folders for commits + tracking files, auto-generates check-ins
- `scripts/link-env.sh` + `scripts/set-secrets.sh` — single `.env` source of truth for all workers
- `.github/workflows/auto-checkin.yml` — GitHub Action cron for daily commit summary
