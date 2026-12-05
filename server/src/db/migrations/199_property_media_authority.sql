-- Establish property_media as authoritative once a property has managed media.
-- Legacy listing/property JSON images remain fallback-only for legacy listings.
ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS managed_media_enabled BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE properties p
   SET managed_media_enabled = TRUE
 WHERE EXISTS (
   SELECT 1
     FROM property_media pm
    WHERE pm.property_id = p.id
 );
