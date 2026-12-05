-- Bind successful MFA verification to the individual session. Historical
-- sessions are backfilled only when their creation followed recorded MFA.
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS mfa_verified_at TIMESTAMPTZ;

UPDATE sessions s
SET mfa_verified_at = u.last_mfa_verified_at
FROM users u
WHERE s.user_id = u.id
  AND s.mfa_verified_at IS NULL
  AND u.mfa_enabled = TRUE
  AND u.mfa_enrolled_at IS NOT NULL
  AND u.mfa_enrollment_required = FALSE
  AND u.last_mfa_verified_at IS NOT NULL
  AND s.created_at >= u.last_mfa_verified_at;

CREATE INDEX IF NOT EXISTS idx_sessions_mfa_verified_at
  ON sessions (user_id, mfa_verified_at);

-- Rollback: DROP INDEX IF EXISTS idx_sessions_mfa_verified_at;
-- ALTER TABLE sessions DROP COLUMN IF EXISTS mfa_verified_at;
