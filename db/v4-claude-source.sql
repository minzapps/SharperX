-- OpenCode Stats v4 — Add source column for multi-source tracking
-- Run: turso db shell sharperx < db/v4-claude-source.sql

ALTER TABLE oc_model_stats ADD COLUMN source TEXT NOT NULL DEFAULT 'opencode';

-- Rebuild unique index to include source (allows same model from different sources)
DROP INDEX IF EXISTS idx_oc_model_stats_model;
CREATE UNIQUE INDEX idx_oc_model_stats_unique ON oc_model_stats(snapshot_id, model, source);
