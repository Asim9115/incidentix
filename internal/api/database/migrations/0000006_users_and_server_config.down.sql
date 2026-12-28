DROP INDEX IF EXISTS idx_servers_user_id;

ALTER TABLE IF EXISTS servers
DROP CONSTRAINT IF EXISTS check_servers_log_5xx,
DROP CONSTRAINT IF EXISTS check_servers_log_4xx,
DROP CONSTRAINT IF EXISTS check_servers_log_window,
DROP CONSTRAINT IF EXISTS check_servers_disk_max,
DROP CONSTRAINT IF EXISTS check_servers_memory_max,
DROP CONSTRAINT IF EXISTS check_servers_cpu_max,
DROP CONSTRAINT IF EXISTS check_servers_scrape_interval,
DROP CONSTRAINT IF EXISTS check_servers_preset,
DROP COLUMN IF EXISTS discord_webhook_url,
DROP COLUMN IF EXISTS config_version,
DROP COLUMN IF EXISTS log_5xx_max,
DROP COLUMN IF EXISTS log_4xx_max,
DROP COLUMN IF EXISTS log_window_sec,
DROP COLUMN IF EXISTS disk_max,
DROP COLUMN IF EXISTS memory_max,
DROP COLUMN IF EXISTS cpu_max,
DROP COLUMN IF EXISTS scrape_interval_sec,
DROP COLUMN IF EXISTS preset,
DROP COLUMN IF EXISTS user_id;

DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS users;
