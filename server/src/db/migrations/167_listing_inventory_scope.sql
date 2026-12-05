-- Migration: 167_listing_inventory_scope
-- Description (Task 16.2): enable inventory-aware PUBLIC discovery.
--   A property_listings row is the publication source of truth. Today it can
--   reference an RMS unit (unit_id) or the whole property (unit_id NULL). The
--   audit found NO way to advertise an individual student room or bed, because
--   student_rooms/student_beds have no listing linkage. This is the smallest
--   safe, additive extension: two nullable FKs that let a published listing
--   advertise one specific room or one specific bed, without duplicating any
--   inventory/room/bed/tenancy/financial record and without an ORM.
--
--   Invariants enforced:
--     * at most one of (unit_id, student_room_id, student_bed_id) is set
--       (a listing targets exactly one offering scope);
--     * a referenced room/bed must belong to the SAME property as the listing
--       (no cross-property references);
--     * existing rows are unaffected (all new columns nullable).

ALTER TABLE property_listings
  ADD COLUMN IF NOT EXISTS student_room_id UUID
    REFERENCES student_rooms(id) ON DELETE SET NULL;

ALTER TABLE property_listings
  ADD COLUMN IF NOT EXISTS student_bed_id UUID
    REFERENCES student_beds(id) ON DELETE SET NULL;

-- A listing targets exactly one offering: whole property, one unit, one room,
-- or one bed.
ALTER TABLE property_listings
  DROP CONSTRAINT IF EXISTS chk_property_listings_inventory_exclusive;
ALTER TABLE property_listings
  ADD CONSTRAINT chk_property_listings_inventory_exclusive CHECK (
    (CASE WHEN unit_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN student_room_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN student_bed_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
  );

CREATE INDEX IF NOT EXISTS idx_property_listings_student_room_id
  ON property_listings (student_room_id);
CREATE INDEX IF NOT EXISTS idx_property_listings_student_bed_id
  ON property_listings (student_bed_id);

-- Same-property enforcement for room/bed references (cross-property rejected).
CREATE OR REPLACE FUNCTION enforce_listing_inventory_property_consistency()
RETURNS TRIGGER AS $$
DECLARE
  room_property UUID;
  bed_property UUID;
BEGIN
  IF NEW.student_room_id IS NOT NULL THEN
    SELECT property_id INTO room_property FROM student_rooms WHERE id = NEW.student_room_id;
    IF room_property IS NULL OR room_property <> NEW.property_id THEN
      RAISE EXCEPTION 'student_room_id does not belong to the listing property';
    END IF;
  END IF;

  IF NEW.student_bed_id IS NOT NULL THEN
    SELECT property_id INTO bed_property FROM student_beds WHERE id = NEW.student_bed_id;
    IF bed_property IS NULL OR bed_property <> NEW.property_id THEN
      RAISE EXCEPTION 'student_bed_id does not belong to the listing property';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_listing_inventory_property_consistency ON property_listings;
CREATE TRIGGER trigger_enforce_listing_inventory_property_consistency
  BEFORE INSERT OR UPDATE ON property_listings
  FOR EACH ROW
  EXECUTE FUNCTION enforce_listing_inventory_property_consistency();