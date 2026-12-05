-- Migration: 139_create_property_expenses_accounting.sql
-- Task 14.5 Property Expenses & Accounting. Extends the existing
--   property_expenses/expense_categories tables (078) rather than replacing them,
--   adds a lightweight supplier directory, expense payments, recurring schedules,
--   an activity log, and the ledger accounts required for accrual accounting.
--   Additive only. No second ledger / payment / document system.

-- ---------------------------------------------------------------------------
-- Controlled, extensible categories (supplement the 5 seeded in 078).
-- property_expenses.expense_category_id is the authoritative category; the legacy
-- enum column `category` is retained for backward compatibility (set to 'other'
-- when a specific category id is used).
-- ---------------------------------------------------------------------------
INSERT INTO expense_categories (name, description, is_system) VALUES
  ('Repairs and Maintenance', 'General repairs and maintenance', true),
  ('Plumbing', 'Plumbing works and repairs', true),
  ('Electrical', 'Electrical works and repairs', true),
  ('Cleaning', 'Cleaning services and supplies', true),
  ('Security', 'Security services and equipment', true),
  ('Waste Collection', 'Waste collection services', true),
  ('Water', 'Water supply and bills', true),
  ('Electricity', 'Electricity supply and bills', true),
  ('Internet and Connectivity', 'Internet and connectivity subscriptions', true),
  ('Property Management Fees', 'Property management fees', true),
  ('Insurance', 'Property insurance premiums', true),
  ('Rates and Property Charges', 'Government rates and property charges', true),
  ('Service Charges', 'Service charges', true),
  ('Gardening and Landscaping', 'Gardening and landscaping', true),
  ('Pest Control', 'Pest control services', true),
  ('Equipment and Supplies', 'Equipment and supplies', true),
  ('Other Expenses', 'Other property expenses', true)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Supplier / vendor directory (lightweight; a one-time supplier name is still
-- allowed on an expense without a registered supplier).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    contact_name VARCHAR(255),
    contact_phone VARCHAR(50),
    contact_email VARCHAR(255),
    reference VARCHAR(100),
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expense_suppliers_active ON expense_suppliers (is_active);

-- ---------------------------------------------------------------------------
-- Extend property_expenses with lifecycle / approval / supplier / due / recurrence.
-- ---------------------------------------------------------------------------
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'draft';
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES expense_suppliers(id) ON DELETE SET NULL;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS reference_number VARCHAR(120);
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS recurrence VARCHAR(20) NOT NULL DEFAULT 'one_off';
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS attachment_document_id UUID REFERENCES property_documents(id) ON DELETE SET NULL;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;
ALTER TABLE property_expenses ADD COLUMN IF NOT EXISTS recurrence_schedule_id UUID;
ALTER TABLE property_expenses ADD CONSTRAINT chk_expense_status
    CHECK (status IN ('draft','submitted','approved','rejected','partially_paid','paid','cancelled'));
ALTER TABLE property_expenses ADD CONSTRAINT chk_expense_recurrence
    CHECK (recurrence IN ('one_off','recurring'));
CREATE INDEX IF NOT EXISTS idx_property_expenses_status ON property_expenses (status);
CREATE INDEX IF NOT EXISTS idx_property_expenses_supplier ON property_expenses (supplier_id);
CREATE INDEX IF NOT EXISTS idx_property_expenses_org ON property_expenses (organisation_id);

-- ---------------------------------------------------------------------------
-- Expense payments (recorded outflows; never initiate real provider calls).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id UUID NOT NULL REFERENCES property_expenses(id) ON DELETE CASCADE,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    payment_method VARCHAR(30) NOT NULL, -- mpesa|bank_transfer|cash|card|other
    payment_date DATE NOT NULL,
    reference VARCHAR(255),
    provider_transaction_id VARCHAR(255),
    document_id UUID REFERENCES property_documents(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'completed', -- completed|reversed
    reversed_at TIMESTAMPTZ,
    reversal_of_id UUID REFERENCES expense_payments(id) ON DELETE SET NULL,
    idempotency_key VARCHAR(200) NOT NULL,
    source_event VARCHAR(200) NOT NULL,
    notes TEXT,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_expense_payment_amount CHECK (amount > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_expense_payments_idem ON expense_payments (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_expense_payments_expense ON expense_payments (expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_payments_status ON expense_payments (status);

-- ---------------------------------------------------------------------------
-- Recurring expense schedules (generate drafts; never auto-approve/pay).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_recurring_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    expense_category_id UUID REFERENCES expense_categories(id) ON DELETE SET NULL,
    supplier_id UUID REFERENCES expense_suppliers(id) ON DELETE SET NULL,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    frequency VARCHAR(20) NOT NULL, -- monthly|quarterly|yearly
    start_date DATE NOT NULL,
    end_date DATE,
    next_generation_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active', -- active|paused|cancelled
    last_generated_key VARCHAR(120),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_expense_schedule_amount CHECK (amount > 0),
    CONSTRAINT chk_expense_schedule_frequency CHECK (frequency IN ('monthly','quarterly','yearly')),
    CONSTRAINT chk_expense_schedule_status CHECK (status IN ('active','paused','cancelled'))
);
CREATE INDEX IF NOT EXISTS idx_expense_schedules_status ON expense_recurring_schedules (status);
CREATE INDEX IF NOT EXISTS idx_expense_schedules_next ON expense_recurring_schedules (next_generation_date);

-- ---------------------------------------------------------------------------
-- Activity log (audit of expense lifecycle / approval / payment).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id UUID REFERENCES property_expenses(id) ON DELETE CASCADE,
    property_id UUID REFERENCES properties(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL,
    actor UUID REFERENCES users(id) ON DELETE SET NULL,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expense_activity_expense ON expense_activity (expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_activity_property ON expense_activity (property_id);

-- ---------------------------------------------------------------------------
-- Ledger accounts for accrual expense accounting (idempotent).
-- ---------------------------------------------------------------------------
INSERT INTO ledger_accounts (code, name, account_type, currency, is_system) VALUES
  ('EXPENSES', 'Property Expenses', 'expense', 'KES', true),
  ('ACCOUNTS_PAYABLE', 'Accounts Payable (supplier)', 'liability', 'KES', true)
ON CONFLICT (code) DO NOTHING;