INSERT INTO permissions (id, name, description, category, is_system)
VALUES (
    'marketplace.handoffs.recover',
    'Recover Marketplace Handoffs',
    'View failed Marketplace operational handoffs and requeue eligible accepted work',
    'platform',
    TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  JOIN permissions p ON p.id = 'marketplace.handoffs.recover'
 WHERE r.id IN ('super_admin', 'platform_admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;
