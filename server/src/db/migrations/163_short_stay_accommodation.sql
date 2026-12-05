-- Migration: 163_short_stay_accommodation
-- Description: Additive short-stay accommodation (Task 15.5).
-- Adds a JSONB short_stay_details column to properties (structured furnished /
-- serviced / holiday / guest-house attributes, amenities, services, guest
-- policies, pricing and advertised availability), plus a dedicated
-- short_stay_availability table holding real, persisted advertised date ranges.
--
-- Architectural decision: the existing `units` table carries tenancy meaning
-- (rent, deposit, status, meter). A short-stay accommodation is a marketing
-- listing over a physical property/unit, not a tenancy, and advertised
-- availability must never be represented as a confirmed booking. To avoid
-- compromising tenancy semantics or inventing reservations, short-stay details
-- use a JSONB column and advertised availability uses a dedicated table that
-- references property_id (and may later reference a unit_id for RMS linkage).
-- No existing columns or records are altered or dropped, and no duplicate
-- property/listing/tenant/tenancy/payment/booking system is introduced.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS short_stay_details JSONB;

CREATE INDEX IF NOT EXISTS idx_properties_short_stay_details
  ON properties USING GIN (short_stay_details);

-- Advertised availability ranges (marketing only). A row never represents a
-- confirmed booking; it only communicates advertised availability. Overlapping
-- ranges are permitted and read as a union. The check constraint rejects
-- inverted ranges (end before start).
CREATE TABLE IF NOT EXISTS short_stay_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    -- Optional RMS linkage (set in a later task); never required here.
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'unavailable', 'temporarily_unavailable', 'under_maintenance')),
    note VARCHAR(500),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT short_stay_availability_date_check CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_short_stay_availability_property_id
  ON short_stay_availability (property_id);
CREATE INDEX IF NOT EXISTS idx_short_stay_availability_dates
  ON short_stay_availability (property_id, start_date, end_date);

CREATE OR REPLACE FUNCTION update_short_stay_availability_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_short_stay_availability_updated_at ON short_stay_availability;
CREATE TRIGGER trigger_update_short_stay_availability_updated_at
    BEFORE UPDATE ON short_stay_availability
    FOR EACH ROW
    EXECUTE FUNCTION update_short_stay_availability_updated_at();