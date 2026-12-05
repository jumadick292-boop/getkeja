-- ---------------------------------------------------------------------------
-- Task 14.19 — customer moving marketplace billing & payments.
-- Adds configurable tax, moving-job invoice/payment linkage, itemised tax, and
-- relaxes tenancy/property NOT NULLs so moving invoices (which have no tenancy)
-- can flow through the existing invoice/payment/receipt infrastructure.
-- Additive + idempotent. No new billing or payment subsystem.
-- ---------------------------------------------------------------------------

-- Configurable tax rates (never hardcoded).
CREATE TABLE IF NOT EXISTS tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  jurisdiction VARCHAR(40) NOT NULL DEFAULT 'KE',
  category VARCHAR(80) NOT NULL DEFAULT 'moving_service',
  percentage NUMERIC(5,2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  is_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tax_rates_lookup
  ON tax_rates (jurisdiction, category, is_active, effective_from DESC);

-- Moving invoice / payment linkage + configurable tax snapshot.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS customer_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS quotation_id UUID REFERENCES service_quotations(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS quotation_version INTEGER;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_rate_id UUID REFERENCES tax_rates(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS source_event VARCHAR(120);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices (customer_user_id) WHERE customer_user_id IS NOT NULL;

-- Idempotent invoice generation per billing event (one invoice per job event).
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_moving_job_event
  ON invoices (moving_job_id, source_event)
  WHERE moving_job_id IS NOT NULL AND source_event IS NOT NULL;

-- Itemised tax on invoice lines.
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0;

-- Moving payments have no property/tenancy; relax NOT NULLs (additive).
ALTER TABLE payment_transactions ALTER COLUMN property_id DROP NOT NULL;
ALTER TABLE receipts ALTER COLUMN tenant_id DROP NOT NULL;
ALTER TABLE receipts ALTER COLUMN property_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tax_rates_updated ON tax_rates;
CREATE TRIGGER trg_tax_rates_updated BEFORE UPDATE ON tax_rates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();