-- ---------------------------------------------------------------------------
-- Task 14.16 — driver verification detail + assignment history support.
-- Adds a human-readable verification reason (approval/rejection) to
-- moving_drivers so the company can see WHY a driver is/ isn't eligible.
-- Additive and idempotent. Does not duplicate the verification subsystem.
-- ---------------------------------------------------------------------------
ALTER TABLE moving_drivers
  ADD COLUMN IF NOT EXISTS verification_reason TEXT,
  ADD COLUMN IF NOT EXISTS verification_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_moving_job_assignments_job_history
  ON moving_job_assignments (moving_job_id, created_at DESC);