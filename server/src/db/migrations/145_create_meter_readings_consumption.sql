-- Migration: 145_create_meter_readings_consumption.sql
-- Task 14.7.3 Meter Readings & Consumption Management.
--   Additive only. Builds on 143/144. No bills/allocation/invoicing/ledger.
--   Decimal-safe: readings/consumption DECIMAL(18,6); money untouched.
--   Verified reading history is audit-protected (corrections supersede, never overwrite).

-- Rollover configuration on meters (additive columns).
ALTER TABLE utility_meters ADD COLUMN IF NOT EXISTS rollover_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE utility_meters ADD COLUMN IF NOT EXISTS max_register_value DECIMAL(18,6);

-- Authoritative reading history.
CREATE TABLE IF NOT EXISTS meter_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meter_id UUID NOT NULL REFERENCES utility_meters(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    reading_value DECIMAL(18,6) NOT NULL,
    reading_unit VARCHAR(16) NOT NULL,
    reading_at TIMESTAMPTZ NOT NULL,
    source VARCHAR(24) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'submitted',
    classification VARCHAR(16) NOT NULL DEFAULT 'actual',
    estimate_method VARCHAR(32),
    estimate_reason TEXT,
    submitted_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    rejected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    rejected_at TIMESTAMPTZ,
    review_reason TEXT,
    evidence_document_id UUID REFERENCES property_documents(id) ON DELETE SET NULL,
    notes TEXT,
    previous_reading_id UUID REFERENCES meter_readings(id) ON DELETE SET NULL,
    supersedes_id UUID REFERENCES meter_readings(id) ON DELETE SET NULL,
    superseded_by_id UUID REFERENCES meter_readings(id) ON DELETE SET NULL,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_meter_reading_status CHECK (status IN ('submitted','verified','rejected','superseded')),
    CONSTRAINT chk_meter_reading_class CHECK (classification IN ('actual','estimated')),
    CONSTRAINT chk_meter_reading_source CHECK (source IN ('manual','caretaker','tenant','imported','estimated','system_adjustment')),
    CONSTRAINT chk_meter_reading_value CHECK (reading_value >= 0)
);
-- One live reading per meter/timestamp (rejected/superseded excluded).
CREATE UNIQUE INDEX IF NOT EXISTS uq_meter_reading_live
    ON meter_readings (meter_id, reading_at) WHERE status IN ('submitted','verified');
CREATE INDEX IF NOT EXISTS idx_meter_reading_meter ON meter_readings (meter_id, reading_at);
CREATE INDEX IF NOT EXISTS idx_meter_reading_property ON meter_readings (property_id, reading_at);
CREATE INDEX IF NOT EXISTS idx_meter_reading_status ON meter_readings (status);

-- Correction audit (original preserved; one correction per original).
CREATE TABLE IF NOT EXISTS meter_reading_corrections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_reading_id UUID NOT NULL REFERENCES meter_readings(id) ON DELETE CASCADE,
    corrected_reading_id UUID NOT NULL REFERENCES meter_readings(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    corrected_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_meter_reading_correction UNIQUE (original_reading_id)
);

-- Persisted, reproducible consumption periods (one per current reading).
CREATE TABLE IF NOT EXISTS meter_consumption_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meter_id UUID NOT NULL REFERENCES utility_meters(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    utility_type VARCHAR(40) NOT NULL REFERENCES utility_types(code),
    previous_reading_id UUID REFERENCES meter_readings(id) ON DELETE SET NULL,
    current_reading_id UUID NOT NULL REFERENCES meter_readings(id) ON DELETE CASCADE,
    consumption_value DECIMAL(18,6) NOT NULL,
    consumption_unit VARCHAR(16) NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    method VARCHAR(24) NOT NULL,
    classification VARCHAR(16) NOT NULL DEFAULT 'actual',
    rollover_count INTEGER NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_consumption_method CHECK (method IN ('normal','rollover','replacement_start','estimated')),
    CONSTRAINT chk_consumption_class CHECK (classification IN ('actual','estimated')),
    CONSTRAINT chk_consumption_value CHECK (consumption_value >= 0),
    CONSTRAINT uq_consumption_current UNIQUE (current_reading_id)
);
CREATE INDEX IF NOT EXISTS idx_consumption_meter ON meter_consumption_periods (meter_id, period_end);
CREATE INDEX IF NOT EXISTS idx_consumption_property ON meter_consumption_periods (property_id, period_end);

-- Anomaly flags (traceable, reviewable).
CREATE TABLE IF NOT EXISTS meter_reading_anomalies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reading_id UUID NOT NULL REFERENCES meter_readings(id) ON DELETE CASCADE,
    meter_id UUID NOT NULL REFERENCES utility_meters(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    flag_type VARCHAR(32) NOT NULL,
    severity VARCHAR(16) NOT NULL DEFAULT 'medium',
    reason TEXT NOT NULL,
    review_status VARCHAR(16) NOT NULL DEFAULT 'open',
    reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    resolution_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    CONSTRAINT chk_anomaly_severity CHECK (severity IN ('low','medium','high')),
    CONSTRAINT chk_anomaly_review CHECK (review_status IN ('open','reviewed','resolved'))
);
CREATE INDEX IF NOT EXISTS idx_anomaly_status ON meter_reading_anomalies (review_status);
CREATE INDEX IF NOT EXISTS idx_anomaly_reading ON meter_reading_anomalies (reading_id);