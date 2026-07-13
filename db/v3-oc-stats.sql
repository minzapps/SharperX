-- OpenCode Stats v3 — Turso (SQLite) Migration
-- Run: turso db shell <db_name> < db/v3-oc-stats.sql

CREATE TABLE IF NOT EXISTS oc_snapshots (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  date TEXT NOT NULL,
  total_cost REAL NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  total_input INTEGER NOT NULL DEFAULT 0,
  total_output INTEGER NOT NULL DEFAULT 0,
  total_cache_read INTEGER NOT NULL DEFAULT 0,
  total_cache_write INTEGER NOT NULL DEFAULT 0,
  total_messages INTEGER NOT NULL DEFAULT 0,
  total_requests INTEGER NOT NULL DEFAULT 0,
  model_count INTEGER NOT NULL DEFAULT 0,
  raw_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS oc_model_stats (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  snapshot_id TEXT NOT NULL REFERENCES oc_snapshots(id),
  model TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '',
  input INTEGER NOT NULL DEFAULT 0,
  output INTEGER NOT NULL DEFAULT 0,
  cache_read INTEGER NOT NULL DEFAULT 0,
  cache_write INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  requests INTEGER NOT NULL DEFAULT 0,
  messages INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_oc_snapshots_date ON oc_snapshots(date);
CREATE INDEX IF NOT EXISTS idx_oc_model_stats_snapshot ON oc_model_stats(snapshot_id);
CREATE INDEX IF NOT EXISTS idx_oc_model_stats_model ON oc_model_stats(model);
CREATE UNIQUE INDEX IF NOT EXISTS idx_oc_snapshots_date_unique ON oc_snapshots(date);
