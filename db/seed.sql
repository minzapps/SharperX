-- Seed the 3 apps
-- Run after schema.sql: turso db shell <db_name> < seed.sql

INSERT INTO apps (name, display_name, github_repo, color, weekly_hour_target)
VALUES
  ('shadora',   'Shadora',         'minzapps/shadora', '#6C63FF', 14),
  ('goldradar', 'GoldRadar',       'minzapps/goldradar', '#F5C518', 14)
ON CONFLICT(name) DO NOTHING;
