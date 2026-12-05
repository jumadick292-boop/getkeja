-- Migration: 165_property_pricing
-- Description: Additive unified advertised-pricing architecture (Task 15.7).
-- Introduces a structured, inventory-scoped ADVERTISED pricing catalog that is
-- distinct from contractual rent, invoices, deposits held, payments received
-- and accounting records.
--
-- Architectural decision (see report TASK_15_7):
--   * Advertised pricing (what a provider advertises) lives here, scoped to a
--     pricing subject (whole property, inventory unit, student room/bed,
--     short-stay accommodation, commercial space, land).
--   * Contractual rent remains `tenancies.rent_amount`; operational baseline
--     remains `units.rent_amount`; advertised legacy price remains
--     `property_listings.rent_amount` + `pricing_frequency`. This table never
--     writes to those and is never a financial transaction.
--   * Deposits/charges are ADVERTISED structured data (JSONB) here; they are
--     not money held. Received/held deposits remain in `tenant_deposits` /
--     `tenancies.deposit_paid`. Invoices/payments/ledger are untouched.
--   * The existing `property_listings.pricing_frequency` CHECK only allows
--     monthly/weekly/annual/sale; this table supports the full category-aware
--     frequency set (daily/nightly/quarterly/half_yearly/semester/
--     academic_term/one_time/sale) without altering that legacy constraint.
--   * Additive and repeatable; no existing columns/records dropped.

CREATE TABLE IF NOT EXISTS property_pricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    -- What the price applies to. subject_id references the relevant row in the
    -- subject's table (validated in the application layer; polymorphic by
    -- design so a single catalog can price every inventory kind).
    subject_type VARCHAR(20) NOT NULL
      CHECK (subject_type IN ('property', 'inventory_unit', 'student_room', 'student_bed', 'short_stay', 'commercial_space', 'land')),
    subject_id UUID,
    listing_intent VARCHAR(10) NOT NULL
      CHECK (listing_intent IN ('rent', 'sale')),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    price_basis VARCHAR(20) NOT NULL
      CHECK (price_basis IN ('per_property', 'per_unit', 'per_room', 'per_bed', 'per_person', 'per_sqm', 'per_acre', 'per_hectare', 'custom')),
    price_frequency VARCHAR(20) NOT NULL
      CHECK (price_frequency IN ('daily', 'nightly', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'annually', 'semester', 'academic_term', 'one_time', 'sale')),
    negotiable BOOLEAN NOT NULL DEFAULT FALSE,
    -- Structured advertised additional charges. Each entry:
    -- { type, name, amount, currency, frequency|'one_time', mandatory, includedInPrice, description }
    charges JSONB,
    -- Structured utility arrangements. Map of utility -> { arrangement, fixedCharge?, currency?, notes? }
    -- arrangement in (included, billed_separately, metered, shared_allocation, fixed_charge, not_applicable, provider_defined)
    utilities JSONB,
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'archived')),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One active advertised price per (property, subject, intent). NULL subject_id
-- is the property-wide scope.
CREATE UNIQUE INDEX IF NOT EXISTS uq_property_pricing_active_subject
  ON property_pricing (property_id, subject_type, COALESCE(subject_id, '00000000-0000-0000-0000-000000000000'::uuid), listing_intent)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_property_pricing_property_id
  ON property_pricing (property_id);
CREATE INDEX IF NOT EXISTS idx_property_pricing_subject
  ON property_pricing (subject_type, subject_id);
CREATE INDEX IF NOT EXISTS idx_property_pricing_intent
  ON property_pricing (listing_intent);
CREATE INDEX IF NOT EXISTS idx_property_pricing_status
  ON property_pricing (status);

CREATE OR REPLACE FUNCTION update_property_pricing_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_property_pricing_updated_at ON property_pricing;
CREATE TRIGGER trigger_update_property_pricing_updated_at
    BEFORE UPDATE ON property_pricing
    FOR EACH ROW
    EXECUTE FUNCTION update_property_pricing_updated_at();