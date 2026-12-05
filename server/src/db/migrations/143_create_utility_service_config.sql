-- Migration: 143_create_utility_service_config.sql
-- Task 14.7.1 Utilities Domain Foundation & Property Configuration.
--   Additive only. No money fields, no financial calculations, no meter/reading/
--   provider/tariff/bill/allocation tables (those belong to later phases).
--   Establishes configurable utility types (extensible without code changes) and
--   property/unit utility configuration with explicit responsibility arrangements.

-- Extensible utility type catalogue (stable internal codes + en/sw display names).
CREATE TABLE IF NOT EXISTS utility_types (
    code VARCHAR(40) PRIMARY KEY,
    name_en VARCHAR(80) NOT NULL,
    name_sw VARCHAR(80) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 100,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO utility_types (code, name_en, name_sw, sort_order) VALUES
    ('water',       'Water',              'Maji',                 10),
    ('electricity', 'Electricity',        'Umeme',                20),
    ('gas',         'Gas',                'Gesi',                 30),
    ('internet',    'Internet',           'Mtandao',              40),
    ('garbage',     'Garbage collection', 'Ukusafishaji taka',    50),
    ('sewerage',    'Sewerage',           'Mifereji ya maji taka',60),
    ('security',    'Security',           'Usalama',              70),
    ('other',       'Other',              'Nyingine',             90)
ON CONFLICT (code) DO NOTHING;

-- Property (default) and optional unit-level utility configuration.
--   responsibility_arrangement is the canonical source of truth; the boolean
--   flags are stored for queryability and constrained to stay consistent.
CREATE TABLE IF NOT EXISTS utility_service_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE CASCADE,          -- NULL = property-level default
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    responsibility_arrangement VARCHAR(24) NOT NULL,
    included_in_rent BOOLEAN NOT NULL DEFAULT FALSE,
    separately_charged BOOLEAN NOT NULL DEFAULT FALSE,
    landlord_pays_provider BOOLEAN NOT NULL DEFAULT FALSE,
    tenant_pays_provider BOOLEAN NOT NULL DEFAULT FALSE,
    shared_across_units BOOLEAN NOT NULL DEFAULT FALSE,
    effective_start DATE NOT NULL,
    effective_end DATE,
    notes TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'active',                -- active | inactive (deactivated, never deleted)
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    deactivated_at TIMESTAMPTZ,
    deactivated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_arrangement CHECK (responsibility_arrangement IN
        ('landlord_included','landlord_recharge','tenant_direct','shared_allocated','property_specific')),
    CONSTRAINT chk_utility_status CHECK (status IN ('active','inactive')),
    CONSTRAINT chk_utility_dates CHECK (effective_end IS NULL OR effective_end > effective_start),
    CONSTRAINT chk_utility_no_contradiction CHECK (NOT (included_in_rent AND separately_charged)),
    CONSTRAINT chk_utility_flags_consistent CHECK (
        (responsibility_arrangement = 'landlord_included'  AND included_in_rent  AND NOT separately_charged AND landlord_pays_provider AND NOT tenant_pays_provider AND NOT shared_across_units)
        OR (responsibility_arrangement = 'landlord_recharge' AND NOT included_in_rent AND separately_charged AND landlord_pays_provider AND NOT tenant_pays_provider AND NOT shared_across_units)
        OR (responsibility_arrangement = 'tenant_direct'     AND NOT included_in_rent AND NOT separately_charged AND NOT landlord_pays_provider AND tenant_pays_provider AND NOT shared_across_units)
        OR (responsibility_arrangement = 'shared_allocated'  AND NOT included_in_rent AND separately_charged AND landlord_pays_provider AND NOT tenant_pays_provider AND shared_across_units)
        OR (responsibility_arrangement = 'property_specific')
    )
);

-- At most one ACTIVE configuration per (property, unit-or-property, utility type).
-- COALESCE sentinel lets property-level rows (unit_id NULL) participate in the unique key.
CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_config_active
    ON utility_service_config (property_id, COALESCE(unit_id, '00000000-0000-0000-0000-000000000000'::uuid), utility_type)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_utility_config_property ON utility_service_config (property_id);
CREATE INDEX IF NOT EXISTS idx_utility_config_unit ON utility_service_config (unit_id);
CREATE INDEX IF NOT EXISTS idx_utility_config_type ON utility_service_config (utility_type);
CREATE INDEX IF NOT EXISTS idx_utility_config_enabled ON utility_service_config (enabled);
CREATE INDEX IF NOT EXISTS idx_utility_config_status ON utility_service_config (status);
CREATE INDEX IF NOT EXISTS idx_utility_config_period ON utility_service_config (effective_start, effective_end);