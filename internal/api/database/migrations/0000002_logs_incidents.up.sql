CREATE TABLE IF NOT EXISTS logs (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    ts TIMESTAMPTZ NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    service TEXT NOT NULL DEFAULT '',
    severity TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    cursor TEXT NOT NULL DEFAULT '',
    data JSONB NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_logs_server_cursor
ON logs (server_id, cursor)
WHERE cursor <> '';

CREATE INDEX IF NOT EXISTS idx_logs_server_ts
ON logs (server_id, ts DESC);

CREATE TABLE IF NOT EXISTS incidents (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    type TEXT NOT NULL,
    severity TEXT NOT NULL,
    data JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_incidents_server_ts
ON incidents (server_id, ts DESC);
