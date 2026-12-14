DROP INDEX IF EXISTS idx_incidents_active_fingerprint;

ALTER TABLE IF EXISTS incidents
DROP CONSTRAINT IF EXISTS check_incidents_status,
DROP COLUMN IF EXISTS status,
DROP COLUMN IF EXISTS fingerprint,
DROP COLUMN IF EXISTS detected_at,
DROP COLUMN IF EXISTS last_seen_at,
DROP COLUMN IF EXISTS resolved_at;
