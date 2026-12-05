-- Utility charges use the existing invoice and double-entry ledger infrastructure.
-- Historical readings, tariffs, invoices and journal entries remain append-only.

INSERT INTO ledger_accounts (code, name, account_type, currency, is_system)
VALUES ('UTILITY_INCOME', 'Utility Income', 'income', 'KES', TRUE)
ON CONFLICT (code) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM ledger_accounts
         WHERE code = 'UTILITY_INCOME' AND account_type = 'income'
    ) THEN
        RAISE EXCEPTION 'UTILITY_INCOME exists with a non-income account type';
    END IF;
END $$;

ALTER TABLE utility_tariffs
    ADD COLUMN IF NOT EXISTS tier_calculation_method VARCHAR(24) NOT NULL DEFAULT 'progressive',
    ADD COLUMN IF NOT EXISTS fixed_charge_frequency VARCHAR(24) NOT NULL DEFAULT 'monthly';

ALTER TABLE utility_tariffs
    DROP CONSTRAINT IF EXISTS chk_utility_tariff_calculation;
ALTER TABLE utility_tariffs
    ADD CONSTRAINT chk_utility_tariff_calculation CHECK (
        tier_calculation_method IN ('progressive', 'single_band')
        AND fixed_charge_frequency IN ('monthly', 'quarterly', 'billing_period')
    );

ALTER TABLE utility_meter_groups
    ADD COLUMN IF NOT EXISTS allocation_method VARCHAR(24),
    ADD COLUMN IF NOT EXISTS vacant_unit_policy VARCHAR(16),
    ADD COLUMN IF NOT EXISTS tenancy_day_proration BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS allocation_configured_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS allocation_configured_at TIMESTAMPTZ;

ALTER TABLE utility_meter_groups
    DROP CONSTRAINT IF EXISTS chk_utility_group_allocation;
ALTER TABLE utility_meter_groups
    ADD CONSTRAINT chk_utility_group_allocation CHECK (
        (allocation_method IS NULL OR allocation_method IN ('equal', 'occupants', 'unit_area', 'fixed_weights', 'submeter'))
        AND (vacant_unit_policy IS NULL OR vacant_unit_policy IN ('owner', 'hold'))
        AND (
            allocation_method IS NULL
            OR (allocation_method IN ('equal', 'occupants', 'submeter') AND vacant_unit_policy IS NULL)
            OR (allocation_method IN ('unit_area', 'fixed_weights') AND vacant_unit_policy IS NOT NULL)
        )
    );

ALTER TABLE utility_service_config
    ADD COLUMN IF NOT EXISTS vacant_unit_policy VARCHAR(16),
    ADD COLUMN IF NOT EXISTS tenancy_day_proration BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS payment_terms_days SMALLINT NOT NULL DEFAULT 7;
ALTER TABLE utility_service_config
    DROP CONSTRAINT IF EXISTS chk_utility_service_billing_policy;
ALTER TABLE utility_service_config
    ADD CONSTRAINT chk_utility_service_billing_policy CHECK (
        (vacant_unit_policy IS NULL OR vacant_unit_policy IN ('owner', 'hold'))
        AND payment_terms_days BETWEEN 1 AND 90
    );

ALTER TABLE utility_meter_group_units
    ADD COLUMN IF NOT EXISTS allocation_weight DECIMAL(12,6);
ALTER TABLE utility_meter_group_units
    DROP CONSTRAINT IF EXISTS chk_utility_group_unit_allocation_weight;
ALTER TABLE utility_meter_group_units
    ADD CONSTRAINT chk_utility_group_unit_allocation_weight CHECK (
        allocation_weight IS NULL OR allocation_weight > 0
    );

CREATE TABLE IF NOT EXISTS utility_billing_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meter_id UUID NOT NULL REFERENCES utility_meters(id) ON DELETE RESTRICT,
    current_reading_id UUID NOT NULL REFERENCES meter_readings(id) ON DELETE RESTRICT,
    previous_reading_id UUID REFERENCES meter_readings(id) ON DELETE RESTRICT,
    consumption_period_id UUID NOT NULL REFERENCES meter_consumption_periods(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    tariff_id UUID REFERENCES utility_tariffs(id) ON DELETE RESTRICT,
    service_config_id UUID REFERENCES utility_service_config(id) ON DELETE RESTRICT,
    meter_group_id UUID REFERENCES utility_meter_groups(id) ON DELETE RESTRICT,
    status VARCHAR(16) NOT NULL,
    reason TEXT,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    currency CHAR(3),
    consumption_value DECIMAL(18,6),
    total_charge DECIMAL(12,2),
    owner_charge DECIMAL(12,2),
    calculation_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    attempt_count INTEGER NOT NULL DEFAULT 1,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_billing_run_status CHECK (status IN ('held', 'posted')),
    CONSTRAINT chk_utility_billing_run_period CHECK (period_end >= period_start),
    CONSTRAINT chk_utility_billing_run_amounts CHECK (
        (total_charge IS NULL OR total_charge >= 0)
        AND (owner_charge IS NULL OR owner_charge >= 0)
        AND attempt_count > 0
    ),
    CONSTRAINT uq_utility_billing_run_reading UNIQUE (current_reading_id)
);

CREATE TABLE IF NOT EXISTS utility_billing_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    billing_run_id UUID NOT NULL REFERENCES utility_billing_runs(id) ON DELETE RESTRICT,
    snapshot_key VARCHAR(160) NOT NULL,
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
    tenancy_id UUID REFERENCES tenancies(id) ON DELETE RESTRICT,
    tenant_id UUID REFERENCES tenants(id) ON DELETE RESTRICT,
    invoice_id UUID REFERENCES invoices(id) ON DELETE RESTRICT,
    allocation_method VARCHAR(24) NOT NULL,
    weight DECIMAL(18,6) NOT NULL,
    eligible_days INTEGER NOT NULL,
    period_days INTEGER NOT NULL,
    consumption_value DECIMAL(18,6) NOT NULL,
    consumption_charge DECIMAL(12,2) NOT NULL,
    fixed_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_charge DECIMAL(12,2) NOT NULL,
    is_owner_liability BOOLEAN NOT NULL DEFAULT FALSE,
    calculation_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_utility_billing_allocation_snapshot UNIQUE (billing_run_id, snapshot_key),
    CONSTRAINT chk_utility_billing_allocation_method CHECK (
        allocation_method IN ('direct', 'equal', 'occupants', 'unit_area', 'fixed_weights', 'submeter')
    ),
    CONSTRAINT chk_utility_billing_allocation_days CHECK (
        eligible_days >= 0 AND period_days > 0 AND eligible_days <= period_days
    ),
    CONSTRAINT chk_utility_billing_allocation_amounts CHECK (
        weight >= 0 AND consumption_value >= 0 AND consumption_charge >= 0
        AND fixed_charge >= 0 AND total_charge >= 0
    ),
    CONSTRAINT chk_utility_billing_allocation_owner CHECK (
        (is_owner_liability AND tenancy_id IS NULL AND tenant_id IS NULL AND invoice_id IS NULL)
        OR (NOT is_owner_liability AND tenancy_id IS NOT NULL AND tenant_id IS NOT NULL AND invoice_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_utility_billing_runs_property_period
    ON utility_billing_runs (property_id, period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_utility_billing_allocations_invoice
    ON utility_billing_allocations (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_utility_billing_allocations_tenancy
    ON utility_billing_allocations (tenancy_id) WHERE tenancy_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_invoice_source_event
    ON invoices (source_event)
    WHERE source = 'utility' AND source_event IS NOT NULL;

CREATE OR REPLACE FUNCTION update_utility_billing_run_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_utility_billing_run_updated_at ON utility_billing_runs;
CREATE TRIGGER trigger_update_utility_billing_run_updated_at
    BEFORE UPDATE ON utility_billing_runs
    FOR EACH ROW
    EXECUTE FUNCTION update_utility_billing_run_updated_at();
