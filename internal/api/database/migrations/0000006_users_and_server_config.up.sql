CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    discord_user_id TEXT NOT NULL DEFAULT '',
    discord_webhook_url TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id
ON user_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at
ON user_sessions (expires_at);

ALTER TABLE IF EXISTS servers
ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS preset TEXT NOT NULL DEFAULT 'standard',
ADD COLUMN IF NOT EXISTS scrape_interval_sec INT NOT NULL DEFAULT 10,
ADD COLUMN IF NOT EXISTS cpu_max REAL NOT NULL DEFAULT 85,
ADD COLUMN IF NOT EXISTS memory_max REAL NOT NULL DEFAULT 90,
ADD COLUMN IF NOT EXISTS disk_max REAL NOT NULL DEFAULT 85,
ADD COLUMN IF NOT EXISTS log_window_sec INT NOT NULL DEFAULT 120,
ADD COLUMN IF NOT EXISTS log_4xx_max INT NOT NULL DEFAULT 20,
ADD COLUMN IF NOT EXISTS log_5xx_max INT NOT NULL DEFAULT 5,
ADD COLUMN IF NOT EXISTS config_version INT NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS discord_webhook_url TEXT NOT NULL DEFAULT '';

ALTER TABLE IF EXISTS servers
DROP CONSTRAINT IF EXISTS check_servers_preset,
ADD CONSTRAINT check_servers_preset CHECK (preset IN ('standard', 'strict', 'relaxed', 'custom')),
DROP CONSTRAINT IF EXISTS check_servers_scrape_interval,
ADD CONSTRAINT check_servers_scrape_interval CHECK (scrape_interval_sec BETWEEN 5 AND 3600),
DROP CONSTRAINT IF EXISTS check_servers_cpu_max,
ADD CONSTRAINT check_servers_cpu_max CHECK (cpu_max >= 1 AND cpu_max <= 100),
DROP CONSTRAINT IF EXISTS check_servers_memory_max,
ADD CONSTRAINT check_servers_memory_max CHECK (memory_max >= 1 AND memory_max <= 100),
DROP CONSTRAINT IF EXISTS check_servers_disk_max,
ADD CONSTRAINT check_servers_disk_max CHECK (disk_max >= 1 AND disk_max <= 100),
DROP CONSTRAINT IF EXISTS check_servers_log_window,
ADD CONSTRAINT check_servers_log_window CHECK (log_window_sec BETWEEN 10 AND 3600),
DROP CONSTRAINT IF EXISTS check_servers_log_4xx,
ADD CONSTRAINT check_servers_log_4xx CHECK (log_4xx_max >= 1),
DROP CONSTRAINT IF EXISTS check_servers_log_5xx,
ADD CONSTRAINT check_servers_log_5xx CHECK (log_5xx_max >= 1);

CREATE INDEX IF NOT EXISTS idx_servers_user_id
ON servers (user_id);
