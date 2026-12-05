-- Task 16.10 — land property details.
-- Additive: a single canonical JSONB detail column on `properties`, mirroring the
-- existing residential/commercial/student/short_stay detail columns. Existing
-- rows are untouched (NULL = legacy/unclassified). Area is stored with an
-- explicit unit; canonical comparison uses square metres (computed at query time).

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS land_details JSONB;

CREATE INDEX IF NOT EXISTS idx_properties_land_details
  ON properties USING GIN (land_details);