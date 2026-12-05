-- Migration: 177_profile_sourced_role_assignments
-- Description: Track role grants that originate from approved specialized profiles.

ALTER TABLE role_assignments
  ADD COLUMN IF NOT EXISTS specialized_profile_id UUID
  REFERENCES specialized_profiles(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'role_assignments_profile_grant_global_check'
  ) THEN
    ALTER TABLE role_assignments
      ADD CONSTRAINT role_assignments_profile_grant_global_check
      CHECK (specialized_profile_id IS NULL OR scope = 'global');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_role_assignments_active_profile_grant
  ON role_assignments (specialized_profile_id)
  WHERE specialized_profile_id IS NOT NULL AND revoked_at IS NULL;
