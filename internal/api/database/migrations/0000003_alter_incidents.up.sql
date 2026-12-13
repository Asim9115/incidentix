ALTER TABLE IF EXISTS incidents
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'open',
ADD COLUMN IF NOT EXISTS fingerprint TEXT,
ADD COLUMN IF NOT EXISTS detected_at TIMESTAMPTZ DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS incidents
DROP CONSTRAINT IF EXISTS check_incidents_status,
ADD CONSTRAINT check_incidents_status CHECK (status IN ('open', 'resolved', 'investigating', 'reported'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_incidents_active_fingerprint
ON incidents (server_id, fingerprint)
WHERE status <> 'resolved' AND fingerprint IS NOT NULL AND fingerprint <> '';