-- ---------------------------------------------------------------------------
-- Task 14.14 fixup: seed the provider.moving.view_locations permission that the
-- moving tracking service authorizes against (customer/provider job location
-- reads). Additive and idempotent; 150 shipped the other fleet/tracking perms.
-- ---------------------------------------------------------------------------
INSERT INTO permissions (id, name, description, category, is_system) VALUES
    ('provider.moving.view_locations', 'View Moving Job Locations', 'View live and historical driver locations for assigned moving jobs', 'provider', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  CROSS JOIN permissions p
 WHERE r.id IN ('moving_company', 'individual_mover', 'service_provider')
   AND p.id = 'provider.moving.view_locations'
ON CONFLICT (role_id, permission_id) DO NOTHING;