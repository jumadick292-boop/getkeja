-- Migration: 203_platform_finance_admin_permissions
-- Description: Add read-only platform finance workspace permissions.

INSERT INTO permissions (id, name, description, category, is_system)
VALUES
  ('finance.overview.view', 'View Finance Overview', 'View platform finance overview metrics', 'financial', TRUE),
  ('finance.transactions.view', 'View Financial Transactions', 'View platform payment transactions', 'financial', TRUE),
  ('finance.invoices.view', 'View Financial Invoices', 'View platform rental and service invoices', 'financial', TRUE),
  ('finance.receipts.view', 'View Financial Receipts', 'View immutable financial receipts', 'financial', TRUE),
  ('finance.reconciliation.view', 'View Financial Reconciliation', 'View reconciliation batches, matches and exceptions', 'financial', TRUE),
  ('finance.deposits.view', 'View Financial Deposits', 'View rental deposit obligations and settlements', 'financial', TRUE),
  ('finance.audit.view', 'View Financial Audit', 'View callback, journal and financial audit records', 'financial', TRUE),
  ('finance.integrations.view', 'View Payment Integrations', 'View non-sensitive payment integration status', 'financial', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role_id, permission_id
FROM (
  VALUES
    ('super_admin', 'finance.overview.view'),
    ('super_admin', 'finance.transactions.view'),
    ('super_admin', 'finance.invoices.view'),
    ('super_admin', 'finance.receipts.view'),
    ('super_admin', 'finance.reconciliation.view'),
    ('super_admin', 'finance.deposits.view'),
    ('super_admin', 'finance.audit.view'),
    ('super_admin', 'finance.integrations.view'),
    ('platform_admin', 'finance.overview.view'),
    ('platform_admin', 'finance.transactions.view'),
    ('platform_admin', 'finance.invoices.view'),
    ('platform_admin', 'finance.receipts.view'),
    ('platform_admin', 'finance.reconciliation.view'),
    ('platform_admin', 'finance.deposits.view'),
    ('platform_admin', 'finance.audit.view'),
    ('platform_admin', 'finance.integrations.view'),
    ('financial_admin', 'finance.overview.view'),
    ('financial_admin', 'finance.transactions.view'),
    ('financial_admin', 'finance.invoices.view'),
    ('financial_admin', 'finance.receipts.view'),
    ('financial_admin', 'finance.reconciliation.view'),
    ('financial_admin', 'finance.deposits.view'),
    ('financial_admin', 'finance.audit.view'),
    ('financial_admin', 'finance.integrations.view')
) AS grants(role_id, permission_id)
WHERE EXISTS (SELECT 1 FROM roles WHERE id = role_id)
  AND EXISTS (SELECT 1 FROM permissions WHERE id = permission_id)
ON CONFLICT (role_id, permission_id) DO NOTHING;
