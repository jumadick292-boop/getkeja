-- Migration: 146_role_identity_sync_and_context.sql
-- Task 14.9 — Role identity synchronization & role-based navigation.
--   Additive only. Fixes S2 (user_roles vs role_assignments divergence) and
--   adds an active dashboard context. Does NOT broaden privileges:
--   it only mirrors each account's already-declared global role (user_roles)
--   into the authorization registry (role_assignments, scope='global').
--   Organization/resource-scoped assignments are NEVER created here.

-- Active dashboard context per user (validated against active global roles).
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS active_role_context VARCHAR(50);

-- Reconciliation audit log (counts + unresolved references).
CREATE TABLE IF NOT EXISTS role_reconciliation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    inserted_assignments INTEGER NOT NULL DEFAULT 0,
    unresolved_records INTEGER NOT NULL DEFAULT 0,
    notes TEXT
);

-- Idempotent backfill: for every account role in user_roles that has no active
-- (non-revoked, non-expired) GLOBAL role_assignment, create exactly one.
-- user_roles has no scope, so every entry is an account-level (global) role.
DO $$
DECLARE
    inserted_count INTEGER := 0;
    unresolved_count INTEGER := 0;
BEGIN
    INSERT INTO role_assignments (id, role_id, user_id, scope, assigned_by, assigned_at)
    SELECT gen_random_uuid(), ur.role_id, ur.user_id, 'global', ur.assigned_by, ur.assigned_at
    FROM user_roles ur
    WHERE NOT EXISTS (
        SELECT 1 FROM role_assignments ra
        WHERE ra.user_id = ur.user_id
          AND ra.role_id = ur.role_id
          AND ra.scope = 'global'
          AND ra.revoked_at IS NULL
          AND (ra.expires_at IS NULL OR ra.expires_at > NOW())
    );

    GET DIAGNOSTICS inserted_count = ROW_COUNT;

    -- Unresolved = account roles still lacking an active global assignment after backfill.
    SELECT COUNT(*) INTO unresolved_count
    FROM user_roles ur
    WHERE NOT EXISTS (
        SELECT 1 FROM role_assignments ra
        WHERE ra.user_id = ur.user_id
          AND ra.role_id = ur.role_id
          AND ra.scope = 'global'
          AND ra.revoked_at IS NULL
          AND (ra.expires_at IS NULL OR ra.expires_at > NOW())
    );

    INSERT INTO role_reconciliation_runs (inserted_assignments, unresolved_records, notes)
    VALUES (inserted_count, unresolved_count,
            'Backfill global role_assignments from user_roles; org/resource scopes untouched');
END $$;

CREATE INDEX IF NOT EXISTS idx_role_assignments_user_global_active
    ON role_assignments (user_id, role_id) WHERE scope = 'global' AND revoked_at IS NULL;