-- SharperX V2 AW Migration — ActivityWatch tables
-- Run: turso db shell sharperx < db/v2-aw-migration.sql

CREATE TABLE IF NOT EXISTS aw_sessions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  date TEXT NOT NULL,
  app_id TEXT REFERENCES apps(id),
  app_name TEXT NOT NULL DEFAULT '',
  window_title TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'unknown',
  duration_mins REAL NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS aw_daily_summary (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  date TEXT NOT NULL UNIQUE,
  total_mins REAL NOT NULL DEFAULT 0,
  project_mins REAL NOT NULL DEFAULT 0,
  distraction_mins REAL NOT NULL DEFAULT 0,
  research_mins REAL NOT NULL DEFAULT 0,
  planning_mins REAL NOT NULL DEFAULT 0,
  communication_mins REAL NOT NULL DEFAULT 0,
  recovery_mins REAL NOT NULL DEFAULT 0,
  unknown_mins REAL NOT NULL DEFAULT 0,
  context_switches INTEGER NOT NULL DEFAULT 0,
  digital_focus_ratio REAL NOT NULL DEFAULT 0,
  ai_assist_mins REAL NOT NULL DEFAULT 0,
  effective_hours REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS aw_project_daily (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  app_id TEXT NOT NULL REFERENCES apps(id),
  date TEXT NOT NULL,
  total_mins REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_aw_sessions_date ON aw_sessions(date);
CREATE INDEX IF NOT EXISTS idx_aw_sessions_category ON aw_sessions(category);
CREATE INDEX IF NOT EXISTS idx_aw_project_daily_app_date ON aw_project_daily(app_id, date);
