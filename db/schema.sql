-- Weekly Work Tracker — Turso (SQLite) Schema
-- Run: turso db shell <db_name> < schema.sql

CREATE TABLE IF NOT EXISTS apps (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  github_repo TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#ffffff',
  weekly_hour_target INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS checkins (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')),
  shipped TEXT NOT NULL DEFAULT '',
  focus_hours REAL NOT NULL DEFAULT 0,
  bugs_fixed INTEGER NOT NULL DEFAULT 0,
  bugs_found INTEGER NOT NULL DEFAULT 0,
  user_talks INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  blocked_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS commits (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  commit_sha TEXT NOT NULL UNIQUE,
  message TEXT NOT NULL DEFAULT '',
  additions INTEGER NOT NULL DEFAULT 0,
  deletions INTEGER NOT NULL DEFAULT 0,
  is_fix_commit INTEGER NOT NULL DEFAULT 0,
  committed_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_checkins_date ON checkins(date);
CREATE INDEX IF NOT EXISTS idx_checkins_app_id ON checkins(app_id);
CREATE INDEX IF NOT EXISTS idx_commits_app_id ON commits(app_id);
CREATE INDEX IF NOT EXISTS idx_commits_sha ON commits(commit_sha);
