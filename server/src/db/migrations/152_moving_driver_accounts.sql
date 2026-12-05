-- ---------------------------------------------------------------------------
-- Task 14.15 — company-issued driver accounts.
-- Adds an invitation/activation lifecycle and first-login password change to
-- moving_drivers WITHOUT a public driver registration path. Reuses users,
-- user_login_identities (argon2), auth_sessions, organisations and the outbox.
-- Distinct from operational `status`, `verification_status` and job assignment:
--   account_status = the driver's account/activation lifecycle.
-- Additive and idempotent. Existing rows with a linked user become 'active'.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_driver_account_status') THEN
    CREATE TYPE moving_driver_account_status AS ENUM
      ('uninvited', 'invited', 'pending_activation', 'active', 'suspended', 'revoked');
  END IF;
END$$;

ALTER TABLE moving_drivers
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS driver_code VARCHAR(40),
  ADD COLUMN IF NOT EXISTS account_status moving_driver_account_status NOT NULL DEFAULT 'uninvited',
  ADD COLUMN IF NOT EXISTS invitation_token_hash VARCHAR(128),
  ADD COLUMN IF NOT EXISTS invitation_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invitation_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invitation_resent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invitation_delivery_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS invitation_delivery_error TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS temp_password_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Backfill: a driver already linked to a user account is considered active.
UPDATE moving_drivers SET account_status = 'active' WHERE user_id IS NOT NULL AND account_status = 'uninvited';

-- One driver account per provider per email; one driver_code globally.
CREATE UNIQUE INDEX IF NOT EXISTS uq_moving_drivers_email
  ON moving_drivers (provider_profile_id, lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_moving_drivers_code
  ON moving_drivers (driver_code) WHERE driver_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_moving_drivers_account_status
  ON moving_drivers (provider_profile_id, account_status);
CREATE INDEX IF NOT EXISTS idx_moving_drivers_invitation_token
  ON moving_drivers (invitation_token_hash) WHERE invitation_token_hash IS NOT NULL;

-- System role for company-issued driver accounts (not publicly assignable; the
-- driver's job access is governed by moving_drivers.user_id, not this role).
INSERT INTO roles (id, name, description, is_system, is_publicly_assignable) VALUES
    ('driver', 'Driver', 'Company-issued moving driver account', TRUE, FALSE)
ON CONFLICT (id) DO NOTHING;