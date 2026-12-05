-- Migration: 176_account_registration_type
-- Description: Store the user's initial two-choice registration type.
-- Existing accounts remain NULL so no legacy account is silently reclassified.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS registration_type VARCHAR(24);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_registration_type_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_registration_type_check
      CHECK (registration_type IS NULL OR registration_type IN ('house_seeker', 'service_provider'));
  END IF;
END $$;
