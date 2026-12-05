-- Migration: 144_create_utility_providers_tariffs_meters.sql
-- Task 14.7.2 Utility Providers, Tariffs & Meter Management.
--   Additive only. Builds on 143 (utility_types, utility_service_config).
--   No readings/consumption/bills/allocation/invoicing/ledger changes.
--   Money DECIMAL(12,2); rates/bounds DECIMAL(12,4); currency CHAR(3).
--   Effective-period overlap is enforced in the service layer under a
--   transaction-scoped advisory lock (no btree_gist dependency), with DB
--   CHECK date constraints and partial unique indexes as structural guards.

-- Platform-wide reusable utility providers (no org FK; shared across properties/orgs).
CREATE TABLE IF NOT EXISTS utility_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    contact_name VARCHAR(150),
    contact_phone VARCHAR(50),
    contact_email VARCHAR(200),
    website VARCHAR(300),
    service_area VARCHAR(300),
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_provider_status CHECK (status IN ('active','inactive'))
);
CREATE INDEX IF NOT EXISTS idx_utility_providers_type ON utility_providers (utility_type);
CREATE INDEX IF NOT EXISTS idx_utility_providers_status ON utility_providers (status);

-- Property/unit provider account references (sensitive; encrypted at rest).
CREATE TABLE IF NOT EXISTS utility_provider_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES utility_providers(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE CASCADE,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    account_reference_encrypted TEXT NOT NULL,      -- AES-256-GCM base64 (auth/crypto)
    account_reference_masked VARCHAR(64) NOT NULL,  -- e.g. ****1234 (never full)
    account_holder VARCHAR(200),
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    effective_start DATE NOT NULL,
    effective_end DATE,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_account_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_utility_account_dates CHECK (effective_end IS NULL OR effective_end > effective_start)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_account_active
    ON utility_provider_accounts (provider_id, property_id, COALESCE(unit_id, '00000000-0000-0000-0000-000000000000'::uuid), utility_type)
    WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_utility_account_property ON utility_provider_accounts (property_id);
CREATE INDEX IF NOT EXISTS idx_utility_account_provider ON utility_provider_accounts (provider_id);

-- Effective-dated, versioned provider tariffs (historical versions preserved).
CREATE TABLE IF NOT EXISTS utility_tariffs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES utility_providers(id) ON DELETE RESTRICT,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    name VARCHAR(200) NOT NULL,
    reference VARCHAR(80),
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    fixed_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
    rate_per_unit DECIMAL(12,4) NOT NULL DEFAULT 0,
    unit_of_measure VARCHAR(16) NOT NULL DEFAULT 'kWh',
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    version INTEGER NOT NULL DEFAULT 1,
    supersedes_id UUID REFERENCES utility_tariffs(id) ON DELETE SET NULL,
    effective_start DATE NOT NULL,
    effective_end DATE,
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_tariff_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_utility_tariff_dates CHECK (effective_end IS NULL OR effective_end > effective_start),
    CONSTRAINT chk_utility_tariff_amounts CHECK (fixed_charge >= 0 AND rate_per_unit >= 0)
);
CREATE INDEX IF NOT EXISTS idx_utility_tariff_provider ON utility_tariffs (provider_id);
CREATE INDEX IF NOT EXISTS idx_utility_tariff_type ON utility_tariffs (utility_type);
CREATE INDEX IF NOT EXISTS idx_utility_tariff_status ON utility_tariffs (status);
CREATE INDEX IF NOT EXISTS idx_utility_tariff_period ON utility_tariffs (effective_start, effective_end);

-- Tiered rate components (stored as data; no consumption calculation here).
CREATE TABLE IF NOT EXISTS utility_tariff_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tariff_id UUID NOT NULL REFERENCES utility_tariffs(id) ON DELETE CASCADE,
    tier_index INTEGER NOT NULL,
    lower_bound DECIMAL(12,4) NOT NULL DEFAULT 0,
    upper_bound DECIMAL(12,4),
    rate DECIMAL(12,4) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_tier_index CHECK (tier_index >= 0),
    CONSTRAINT chk_utility_tier_rate CHECK (rate >= 0),
    CONSTRAINT chk_utility_tier_bounds CHECK (upper_bound IS NULL OR upper_bound > lower_bound),
    CONSTRAINT uq_utility_tier UNIQUE (tariff_id, tier_index)
);

-- Shared-meter groups (structural only; no cost distribution here).
CREATE TABLE IF NOT EXISTS utility_meter_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    name VARCHAR(200) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    effective_start DATE NOT NULL,
    effective_end DATE,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_group_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_utility_group_dates CHECK (effective_end IS NULL OR effective_end > effective_start)
);
CREATE INDEX IF NOT EXISTS idx_utility_group_property ON utility_meter_groups (property_id);

CREATE TABLE IF NOT EXISTS utility_meter_group_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES utility_meter_groups(id) ON DELETE CASCADE,
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    added_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    removed_at TIMESTAMPTZ,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    CONSTRAINT chk_utility_group_unit_status CHECK (status IN ('active','removed')),
    CONSTRAINT uq_utility_group_unit UNIQUE (group_id, unit_id)
);
CREATE INDEX IF NOT EXISTS idx_utility_group_unit_group ON utility_meter_group_units (group_id);

-- Meter registry with lifecycle and replacement chain.
CREATE TABLE IF NOT EXISTS utility_meters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meter_reference VARCHAR(80) NOT NULL UNIQUE,
    meter_number VARCHAR(100) NOT NULL,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    meter_category VARCHAR(40) NOT NULL DEFAULT 'standard',
    provider_id UUID REFERENCES utility_providers(id) ON DELETE SET NULL,
    provider_account_id UUID REFERENCES utility_provider_accounts(id) ON DELETE SET NULL,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE CASCADE,
    meter_group_id UUID REFERENCES utility_meter_groups(id) ON DELETE SET NULL,
    unit_of_measure VARCHAR(16) NOT NULL DEFAULT 'kWh',
    precision SMALLINT NOT NULL DEFAULT 3,
    serial_number VARCHAR(120),
    installation_date DATE,
    activation_date DATE,
    deactivation_date DATE,
    status VARCHAR(16) NOT NULL DEFAULT 'draft',
    replaces_id UUID REFERENCES utility_meters(id) ON DELETE SET NULL,
    replaced_by_id UUID REFERENCES utility_meters(id) ON DELETE SET NULL,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_meter_status CHECK (status IN ('draft','active','inactive','retired')),
    CONSTRAINT chk_utility_meter_precision CHECK (precision >= 0 AND precision <= 6)
);
CREATE INDEX IF NOT EXISTS idx_utility_meter_property ON utility_meters (property_id);
CREATE INDEX IF NOT EXISTS idx_utility_meter_unit ON utility_meters (unit_id);
CREATE INDEX IF NOT EXISTS idx_utility_meter_type ON utility_meters (utility_type);
CREATE INDEX IF NOT EXISTS idx_utility_meter_status ON utility_meters (status);
CREATE INDEX IF NOT EXISTS idx_utility_meter_group ON utility_meters (meter_group_id);