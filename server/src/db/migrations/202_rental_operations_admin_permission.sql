-- Migration: 202_rental_operations_admin_permission
-- Description: Add granular read-only platform rental operations oversight.

INSERT INTO permissions (id, name, description, category, is_system)
VALUES (
  'rental.operations.view',
  'View Rental Operations',
  'View platform rental properties, listings, applications and tenancies',
  'platform',
  TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role_id, 'rental.operations.view'
FROM (VALUES ('super_admin'), ('platform_admin')) AS roles(role_id)
ON CONFLICT (role_id, permission_id) DO NOTHING;
