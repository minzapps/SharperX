-- Seed the 3 apps
-- Run after schema.sql: turso db shell <db_name> < seed.sql

INSERT INTO apps (name, display_name, github_repo, color, weekly_hour_target)
VALUES
  ('labanvang',   'Labanvang',       'username/labanvang',       '#F5C518', 14),
  ('shadora',     'Shadora',         'username/shadora',         '#6C63FF', 14),
  ('health-tracker', 'Health Tracker', 'username/health-tracker', '#22c55e', 7)
ON CONFLICT(name) DO NOTHING;
