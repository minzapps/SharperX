-- SharperX V1 Migration — SQLite/Turso
-- Run: turso db shell sharperx < db/v1-migration.sql

-- New tables
CREATE TABLE IF NOT EXISTS changelog_entries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')),
  type TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  raw_line TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS bug_entries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT '',
  found_date TEXT NOT NULL DEFAULT '',
  fixed_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS github_issues (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  issue_number INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  opened_date TEXT NOT NULL DEFAULT '',
  closed_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS daily_goals (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')),
  goal TEXT NOT NULL DEFAULT '',
  achieved INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS streak (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_checkin_date TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  week_start TEXT NOT NULL DEFAULT '',
  milestone INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS blindspot_flags (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  date TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d', 'now')),
  flag_name TEXT NOT NULL DEFAULT '',
  flag_text TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS weekly_reports (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  week_start TEXT NOT NULL DEFAULT '',
  total_hours REAL NOT NULL DEFAULT 0,
  total_commits INTEGER NOT NULL DEFAULT 0,
  bugs_found INTEGER NOT NULL DEFAULT 0,
  bugs_fixed INTEGER NOT NULL DEFAULT 0,
  efficiency_score REAL NOT NULL DEFAULT 0,
  goal_achievement_rate REAL NOT NULL DEFAULT 0,
  report_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Alter checkins (one column per ALTER TABLE for SQLite)
-- bugs_found already exists from V0 — skip
ALTER TABLE checkins ADD COLUMN talk_note TEXT NOT NULL DEFAULT '';
ALTER TABLE checkins ADD COLUMN session_type TEXT NOT NULL DEFAULT '';
ALTER TABLE checkins ADD COLUMN work_category TEXT NOT NULL DEFAULT '';
ALTER TABLE checkins ADD COLUMN debt_note TEXT NOT NULL DEFAULT '';
ALTER TABLE checkins ADD COLUMN goal_achieved INTEGER DEFAULT 0;
ALTER TABLE checkins ADD COLUMN auto_hours_est REAL;
ALTER TABLE checkins ADD COLUMN hours_corrected REAL;
ALTER TABLE checkins ADD COLUMN claude_note TEXT NOT NULL DEFAULT '';

-- Indexes
CREATE INDEX IF NOT EXISTS idx_checkins_app_date ON checkins(app_id, date);
CREATE INDEX IF NOT EXISTS idx_commits_app_date ON commits(app_id, committed_at);
CREATE INDEX IF NOT EXISTS idx_changelog_app_date ON changelog_entries(app_id, date);
CREATE INDEX IF NOT EXISTS idx_bugs_app_status ON bug_entries(app_id, status);
CREATE INDEX IF NOT EXISTS idx_flags_app_date ON blindspot_flags(app_id, date);
