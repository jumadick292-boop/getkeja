-- Migration: 160_residential_listing_details
-- Description: Additive structured residential listing attributes (Task 15.2).
-- Adds a JSONB residential_details column to properties holding structured
-- room/building characteristics, amenities, utilities, rules, condition,
-- availability and advertised pricing. Also adds an availability_status to
-- property_listings so marketing availability is distinct from tenancy
-- occupancy. No existing columns or records are altered or dropped.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS residential_details JSONB;

-- Marketing availability for a listing. Independent of actual tenancy
-- occupancy (which lives in RMS units/tenancies). Defaults to 'available'.
ALTER TABLE property_listings
  ADD COLUMN IF NOT EXISTS availability_status VARCHAR(30) NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'occupied', 'reserved', 'under_maintenance', 'unavailable'));

CREATE INDEX IF NOT EXISTS idx_properties_residential_details
  ON properties USING GIN (residential_details);