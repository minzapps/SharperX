-- Rename Labanvang → GoldRadar
-- Run: turso db shell sharperx < db/v5-rename-labanvang-to-goldradar.sql

UPDATE apps SET name = 'goldradar', display_name = 'GoldRadar', github_repo = 'minzapps/goldradar' WHERE name = 'labanvang';