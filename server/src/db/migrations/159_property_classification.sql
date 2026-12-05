-- Migration: 159_property_classification
-- Description: Additive property classification foundation (Task 15.1).
-- Adds listing intent, market category, intended audience and a richer
-- property-type taxonomy to the existing properties table without altering
-- existing columns or records. Legacy rows keep their current property_type
-- and are treated as legacy/unclassified until resolved.

-- Listing intent: rent, sale, short stay.
CREATE TYPE listing_intent AS ENUM ('rent', 'sale', 'short_stay');

-- Market category: the five supported property markets.
CREATE TYPE property_market_category AS ENUM (
  'residential',
  'commercial',
  'student',
  'short_stay',
  'land'
);

-- Intended audience (orthogonal to physical property type).
CREATE TYPE property_audience AS ENUM (
  'general',
  'students',
  'professionals',
  'families',
  'tourists'
);

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS listing_intent listing_intent NOT NULL DEFAULT 'rent',
  ADD COLUMN IF NOT EXISTS market_category property_market_category,
  ADD COLUMN IF NOT EXISTS property_type_key VARCHAR(80),
  ADD COLUMN IF NOT EXISTS intended_audience property_audience NOT NULL DEFAULT 'general';

-- Legacy rows: market_category stays NULL (legacy/unclassified) until a
-- provider resolves it. property_type_key stays NULL for legacy rows; the
-- original property_type column is preserved unchanged.
CREATE INDEX IF NOT EXISTS idx_properties_market_category ON properties (market_category);
CREATE INDEX IF NOT EXISTS idx_properties_listing_intent ON properties (listing_intent);
CREATE INDEX IF NOT EXISTS idx_properties_property_type_key ON properties (property_type_key);

-- Allow one property to have many independently rentable units (RMS): the
-- classification lives on the property, never on the unit. Units already
-- reference property_id; no change needed here. This migration deliberately
-- does not touch units, tenancies or any RMS financial tables.