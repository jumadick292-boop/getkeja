-- Migration: 147_create_property_media.sql
-- Task 14.11 — Landlord / Property Owner experience.
--   Adds a dedicated property media table (images + walkthrough video) so
--   landlords can attach, reorder, cover-mark and remove media per property.
--   Additive only: no existing tables or columns are modified.

CREATE TYPE property_media_type AS ENUM ('image', 'video');

CREATE TABLE IF NOT EXISTS property_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    type property_media_type NOT NULL DEFAULT 'image',
    url TEXT NOT NULL,
    public_id TEXT NOT NULL, -- Cloudinary public id, used to delete the asset
    mime_type VARCHAR(100),
    file_size_bytes BIGINT,
    duration_seconds INTEGER, -- for video
    width INTEGER,
    height INTEGER,
    cover BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_media_property_id ON property_media (property_id);
CREATE INDEX IF NOT EXISTS idx_property_media_property_type ON property_media (property_id, type);
CREATE INDEX IF NOT EXISTS idx_property_media_sort_order ON property_media (property_id, sort_order);

-- Only one cover image per property.
CREATE UNIQUE INDEX IF NOT EXISTS idx_property_media_one_cover
    ON property_media (property_id) WHERE cover = TRUE AND type = 'image';

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_property_media_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_property_media_updated_at ON property_media;
CREATE TRIGGER trigger_update_property_media_updated_at
    BEFORE UPDATE ON property_media
    FOR EACH ROW
    EXECUTE FUNCTION update_property_media_updated_at();
