-- Migration: 137_create_arrears_debt_management.sql
-- Description: Arrears & debt management (Task 14.4). Arrears balances are
--   DERIVED from authoritative invoices (no duplicate balance store). Adds:
--     - rent_promises (promise-to-pay; never a payment, never posts a ledger)
--     - invoice_disputes (+ evidence references to existing documents)
--     - arrears_reminders (idempotent reminder history; dedupe by unique key)
--   Additive only. No late fees are auto-applied (no contractual basis modelled).

-- ---------------------------------------------------------------------------
-- Promise-to-pay commitments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rent_promises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
    tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL,
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    amount DECIMAL(12, 2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    expected_date DATE NOT NULL,
    note TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'proposed', -- proposed|accepted|fulfilled|partially_fulfilled|missed|cancelled
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    accepted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rent_promise_amount CHECK (amount > 0)
);
CREATE INDEX IF NOT EXISTS idx_rent_promises_tenancy ON rent_promises (tenancy_id);
CREATE INDEX IF NOT EXISTS idx_rent_promises_invoice ON rent_promises (invoice_id);
CREATE INDEX IF NOT EXISTS idx_rent_promises_status ON rent_promises (status);

-- ---------------------------------------------------------------------------
-- Invoice disputes (auditable; never changes the invoice total directly)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoice_disputes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL,
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    reason_category VARCHAR(40) NOT NULL,
    explanation TEXT NOT NULL,
    evidence JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{type,id,note}] references to existing documents
    status VARCHAR(20) NOT NULL DEFAULT 'submitted', -- submitted|under_review|awaiting_information|resolved|rejected|withdrawn
    reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewer_response TEXT,
    resolution VARCHAR(40),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoice_disputes_invoice ON invoice_disputes (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_disputes_tenant ON invoice_disputes (tenant_id);
CREATE INDEX IF NOT EXISTS idx_invoice_disputes_status ON invoice_disputes (status);

CREATE TABLE IF NOT EXISTS invoice_dispute_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dispute_id UUID NOT NULL REFERENCES invoice_disputes(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL,
    actor UUID REFERENCES users(id) ON DELETE SET NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoice_dispute_actions_dispute ON invoice_dispute_actions (dispute_id);

-- ---------------------------------------------------------------------------
-- Reminder history (idempotent; one reminder per invoice+milestone)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS arrears_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    milestone VARCHAR(40) NOT NULL, -- upcoming|due|grace_ending|overdue_7|overdue_14|overdue_30|overdue_60|overdue_90|promise|missed|resolved
    idempotency_key VARCHAR(160) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending|sent|failed
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_arrears_reminders_key ON arrears_reminders (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_arrears_reminders_invoice ON arrears_reminders (invoice_id);

-- ---------------------------------------------------------------------------
-- Arrears activity log (audit of promise/dispute/reminder actions)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS arrears_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID REFERENCES invoices(id) ON DELETE CASCADE,
    property_id UUID REFERENCES properties(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    action VARCHAR(40) NOT NULL,
    actor UUID REFERENCES users(id) ON DELETE SET NULL,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_arrears_activity_invoice ON arrears_activity (invoice_id);
CREATE INDEX IF NOT EXISTS idx_arrears_activity_property ON arrears_activity (property_id);