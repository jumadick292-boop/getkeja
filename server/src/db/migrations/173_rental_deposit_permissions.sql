-- Explicit platform-finance permissions for manual deposit settlement review.
INSERT INTO permissions (id, name, description, category, is_system)
VALUES
  ('deposit.settlement.confirm', 'Confirm Deposit Settlement',
   'Confirm a manually evidenced rental deposit settlement', 'financial', TRUE),
  ('deposit.dispute.resolve', 'Resolve Deposit Dispute',
   'Resolve a tenant-disputed rental deposit deduction', 'financial', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 'platform_admin', permission_id
  FROM (VALUES
    ('deposit.view'),
    ('deposit.settlement.confirm'),
    ('deposit.dispute.resolve')
  ) AS required(permission_id)
 WHERE EXISTS (SELECT 1 FROM roles WHERE id = 'platform_admin')
   AND EXISTS (SELECT 1 FROM permissions WHERE id = required.permission_id)
ON CONFLICT DO NOTHING;
