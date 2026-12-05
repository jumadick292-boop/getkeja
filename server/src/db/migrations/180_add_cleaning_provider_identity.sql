-- Add Cleaning as a provider identity without changing historical migrations.
ALTER TYPE profile_category ADD VALUE IF NOT EXISTS 'cleaning_service_provider';

INSERT INTO permissions (id, name, description, category, is_system)
VALUES (
    'provider.cleaning.manage_jobs',
    'Manage Cleaning Jobs',
    'Create and manage accepted Cleaning service jobs',
    'provider',
    FALSE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 'service_provider', 'provider.cleaning.manage_jobs'
 WHERE EXISTS (SELECT 1 FROM roles WHERE id = 'service_provider')
ON CONFLICT (role_id, permission_id) DO NOTHING;
