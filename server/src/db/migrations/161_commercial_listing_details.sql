-- Migration: 161_commercial_listing_details
-- Description: Additive structured commercial listing attributes (Task 15.3).
-- Adds a JSONB commercial_details column to properties, coexisting with
-- residential_details. Commercial attributes are never written into
-- residential fields. No existing columns or records are altered or dropped.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS commercial_details JSONB;

CREATE INDEX IF NOT EXISTS idx_properties_commercial_details
  ON properties USING GIN (commercial_details);