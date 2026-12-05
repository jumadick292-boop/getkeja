-- Task 16.7 — intended-audience discovery facet.
-- The `properties.intended_audience` enum column already exists (migration 159).
-- Add a partial index to keep the house-seeker search/map audience filter fast.
-- Additive and idempotent; no data is inferred or rewritten.

CREATE INDEX IF NOT EXISTS idx_properties_intended_audience
  ON properties (intended_audience)
  WHERE intended_audience IS NOT NULL;