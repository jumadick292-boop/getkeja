-- Keep legacy role identities and assignments for audit history, but remove
-- their separate administrator grants. super_admin is the sole full-admin role.
DELETE FROM role_permissions
WHERE role_id = 'platform_admin'
   OR (
     role_id IN ('moderator', 'support_admin', 'security_admin', 'compliance_officer')
     AND permission_id IN (
       SELECT id FROM permissions WHERE category IN ('admin', 'platform')
     )
   );

DO $$
DECLARE
  legacy_name TEXT := 'Legacy Platform Administrator';
  suffix INTEGER := 1;
BEGIN
  WHILE EXISTS (
    SELECT 1 FROM roles WHERE name = legacy_name AND id <> 'platform_admin'
  ) LOOP
    legacy_name := 'Legacy Platform Administrator (' || suffix || ')';
    suffix := suffix + 1;
  END LOOP;

  UPDATE roles
  SET name = legacy_name,
      description = 'Legacy administrator role; no longer grants platform administration',
      is_publicly_assignable = FALSE,
      updated_at = NOW()
  WHERE id = 'platform_admin';
END $$;

UPDATE roles
SET name = 'Platform Administrator',
    description = 'Canonical global Platform Administrator with full platform access',
    updated_at = NOW()
WHERE id = 'super_admin';

UPDATE roles
SET description = 'Legacy system role retained for history; no Admin workspace permissions',
    updated_at = NOW()
WHERE id IN ('support_admin', 'security_admin', 'compliance_officer');

UPDATE roles
SET description = 'Listing moderation only; no Admin workspace permissions',
    updated_at = NOW()
WHERE id = 'moderator';
