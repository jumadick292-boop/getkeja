-- ---------------------------------------------------------------------------
-- Task 14.19-R1 — financial integrity hardening.
-- Explicit tax status on invoices (never silent zero-tax), tax-exempt rates,
-- provider deposit configuration, and a tax-confirmation audit trail.
-- Additive + idempotent. Does not touch tenant/property billing semantics.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'invoice_tax_status') THEN
    CREATE TYPE invoice_tax_status AS ENUM ('tax_final', 'tax_unconfirmed', 'tax_exempt');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_deposit_type') THEN
    CREATE TYPE moving_deposit_type AS ENUM ('none', 'fixed', 'percentage', 'full');
  END IF;
END$$;

ALTER TABLE tax_rates ADD COLUMN IF NOT EXISTS is_exempt BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_status invoice_tax_status NOT NULL DEFAULT 'tax_final';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_confirmed_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_reason TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS deposit_due NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE moving_company_profiles ADD COLUMN IF NOT EXISTS deposit_type moving_deposit_type NOT NULL DEFAULT 'none';
ALTER TABLE moving_company_profiles ADD COLUMN IF NOT EXISTS deposit_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (deposit_value >= 0);

CREATE TABLE IF NOT EXISTS tax_confirmation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  previous_status invoice_tax_status NOT NULL,
  new_status invoice_tax_status NOT NULL,
  tax_rate_id UUID REFERENCES tax_rates(id) ON DELETE SET NULL,
  reason TEXT,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tax_confirmation_history_invoice
  ON tax_confirmation_history (invoice_id, created_at DESC);