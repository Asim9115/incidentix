ALTER TABLE IF EXISTS servers
ADD COLUMN IF NOT EXISTS token_hash TEXT,
ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

UPDATE servers
SET token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
WHERE token_hash IS NULL AND token IS NOT NULL AND token <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_servers_token_hash
ON servers (token_hash)
WHERE token_hash IS NOT NULL;

ALTER TABLE IF EXISTS servers
DROP COLUMN IF EXISTS token;

ALTER TABLE IF EXISTS admin
ADD COLUMN IF NOT EXISTS token_hash TEXT;

UPDATE admin
SET token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')
WHERE token_hash IS NULL AND token IS NOT NULL AND token <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_token_hash
ON admin (token_hash)
WHERE token_hash IS NOT NULL;

ALTER TABLE IF EXISTS admin
DROP COLUMN IF EXISTS token;

CREATE INDEX IF NOT EXISTS idx_incidents_status_server_ts
ON incidents (status, server_id, ts DESC);

CREATE INDEX IF NOT EXISTS idx_logs_server_severity_ts
ON logs (server_id, severity, ts DESC);

CREATE INDEX IF NOT EXISTS idx_metrics_ts
ON metrics (ts);

CREATE INDEX IF NOT EXISTS idx_logs_ts
ON logs (ts);
