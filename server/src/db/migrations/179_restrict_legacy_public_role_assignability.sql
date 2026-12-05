-- Migration: 179_restrict_legacy_public_role_assignability
-- Description: Keep legacy tenant/provider-category role IDs compatible while removing them from public self-selection.

UPDATE roles
SET is_publicly_assignable = FALSE,
    updated_at = NOW()
WHERE id IN (
  'tenant',
  'moving_company',
  'individual_mover',
  'garbage_provider',
  'laundry_provider'
);
