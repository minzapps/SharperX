-- Add sharperx (4th app) for tracker project itself
INSERT INTO apps (name, display_name, github_repo, color, weekly_hour_target)
VALUES ('sharperx', 'SharperX', 'minzapps/SharperX', '#10b981', 0)
ON CONFLICT(name) DO NOTHING;
