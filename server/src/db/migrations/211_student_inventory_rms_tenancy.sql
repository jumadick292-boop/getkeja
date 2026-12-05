-- Migration: 211_student_inventory_rms_tenancy
-- Connects selected student inventory to the canonical RMS unit/tenancy model.
-- No parallel tenancy or billing records are introduced.

ALTER TABLE student_beds
  ADD COLUMN IF NOT EXISTS inventory_unit_id UUID
    REFERENCES property_inventory_units(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_beds_inventory_unit
  ON student_beds (inventory_unit_id)
  WHERE inventory_unit_id IS NOT NULL;

ALTER TABLE rental_applications
  ADD COLUMN IF NOT EXISTS student_room_id UUID
    REFERENCES student_rooms(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS student_bed_id UUID
    REFERENCES student_beds(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_rental_applications_student_room
  ON rental_applications (student_room_id);
CREATE INDEX IF NOT EXISTS idx_rental_applications_student_bed
  ON rental_applications (student_bed_id);

ALTER TABLE tenancies
  ADD COLUMN IF NOT EXISTS student_room_id UUID
    REFERENCES student_rooms(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS student_bed_id UUID
    REFERENCES student_beds(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tenancies_student_room
  ON tenancies (student_room_id);
CREATE INDEX IF NOT EXISTS idx_tenancies_student_bed
  ON tenancies (student_bed_id);

CREATE OR REPLACE FUNCTION enforce_student_bed_inventory_mapping()
RETURNS TRIGGER AS $$
DECLARE
  inventory_property UUID;
  inventory_category VARCHAR(20);
BEGIN
  IF NEW.inventory_unit_id IS NULL THEN
    IF TG_OP = 'UPDATE' AND EXISTS (
      SELECT 1 FROM tenancies
       WHERE student_bed_id = NEW.id AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'cannot remove an RMS inventory mapping while the student bed is occupied'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT property_id, category
    INTO inventory_property, inventory_category
    FROM property_inventory_units
   WHERE id = NEW.inventory_unit_id
     AND status = 'active';

  IF inventory_property IS NULL
     OR inventory_property <> NEW.property_id
     OR inventory_category <> 'student' THEN
    RAISE EXCEPTION 'student bed inventory unit must be active student inventory for the same property'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.inventory_unit_id IS DISTINCT FROM OLD.inventory_unit_id
     AND EXISTS (
       SELECT 1 FROM tenancies
        WHERE student_bed_id = NEW.id AND status = 'active'
     ) THEN
    RAISE EXCEPTION 'cannot change an RMS inventory mapping while the student bed is occupied'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_student_bed_inventory_mapping ON student_beds;
CREATE TRIGGER trigger_enforce_student_bed_inventory_mapping
  BEFORE INSERT OR UPDATE OF inventory_unit_id, property_id ON student_beds
  FOR EACH ROW
  EXECUTE FUNCTION enforce_student_bed_inventory_mapping();

CREATE OR REPLACE FUNCTION enforce_student_room_inventory_mapping()
RETURNS TRIGGER AS $$
DECLARE
  inventory_property UUID;
  inventory_status VARCHAR(20);
  inventory_category VARCHAR(20);
  inventory_rms_unit UUID;
BEGIN
  IF NEW.inventory_unit_id IS NULL THEN
    IF TG_OP = 'UPDATE'
       AND NEW.inventory_unit_id IS DISTINCT FROM OLD.inventory_unit_id
       AND EXISTS (
         SELECT 1 FROM tenancies
          WHERE student_room_id = NEW.id AND status = 'active'
       ) THEN
      RAISE EXCEPTION 'cannot remove an RMS inventory mapping while the student room is occupied'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT property_id, status, category, rms_unit_id
    INTO inventory_property, inventory_status, inventory_category, inventory_rms_unit
    FROM property_inventory_units
   WHERE id = NEW.inventory_unit_id;

  IF inventory_property IS NULL
     OR inventory_property <> NEW.property_id
     OR inventory_status <> 'active'
     OR inventory_category <> 'student'
     OR inventory_rms_unit IS NULL
     OR (NEW.unit_id IS NOT NULL AND NEW.unit_id <> inventory_rms_unit) THEN
    RAISE EXCEPTION 'student room inventory unit must be active student inventory with a same-property RMS unit'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.inventory_unit_id IS DISTINCT FROM OLD.inventory_unit_id
     AND EXISTS (
       SELECT 1 FROM tenancies
        WHERE student_room_id = NEW.id AND status = 'active'
     ) THEN
    RAISE EXCEPTION 'cannot change an RMS inventory mapping while the student room is occupied'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_student_room_inventory_mapping ON student_rooms;
CREATE TRIGGER trigger_enforce_student_room_inventory_mapping
  BEFORE INSERT OR UPDATE OF inventory_unit_id, unit_id, property_id ON student_rooms
  FOR EACH ROW
  EXECUTE FUNCTION enforce_student_room_inventory_mapping();

CREATE OR REPLACE FUNCTION enforce_rental_application_student_inventory()
RETURNS TRIGGER AS $$
DECLARE
  room_property UUID;
  room_unit UUID;
  room_inventory_unit UUID;
  room_inventory_rms_unit UUID;
  room_inventory_status VARCHAR(20);
  room_inventory_category VARCHAR(20);
  bed_property UUID;
  bed_room UUID;
  bed_inventory_unit UUID;
  bed_inventory_rms_unit UUID;
  bed_inventory_status VARCHAR(20);
  bed_inventory_category VARCHAR(20);
BEGIN
  IF NEW.student_bed_id IS NULL AND NEW.student_room_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.student_bed_id IS NOT NULL THEN
    SELECT b.property_id, b.room_id, b.inventory_unit_id, piu.rms_unit_id,
           piu.status, piu.category
      INTO bed_property, bed_room, bed_inventory_unit, bed_inventory_rms_unit,
           bed_inventory_status, bed_inventory_category
      FROM student_beds b
      LEFT JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
     WHERE b.id = NEW.student_bed_id;

    IF bed_property IS NULL
       OR bed_property <> NEW.property_id
       OR bed_room IS DISTINCT FROM NEW.student_room_id
       OR bed_inventory_unit IS NULL
       OR bed_inventory_status <> 'active'
       OR bed_inventory_category <> 'student'
       OR bed_inventory_rms_unit IS DISTINCT FROM NEW.unit_id THEN
      RAISE EXCEPTION 'application student bed must map to its property and canonical RMS unit'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT sr.property_id, sr.unit_id, sr.inventory_unit_id, piu.rms_unit_id,
         piu.status, piu.category
    INTO room_property, room_unit, room_inventory_unit, room_inventory_rms_unit,
         room_inventory_status, room_inventory_category
    FROM student_rooms sr
    LEFT JOIN property_inventory_units piu ON piu.id = sr.inventory_unit_id
   WHERE sr.id = NEW.student_room_id;

  IF room_property IS NULL
     OR room_property <> NEW.property_id
     OR room_inventory_unit IS NULL
     OR room_inventory_status <> 'active'
     OR room_inventory_category <> 'student'
     OR room_inventory_rms_unit IS DISTINCT FROM NEW.unit_id
     OR (room_unit IS NOT NULL AND room_inventory_rms_unit IS NOT NULL
         AND room_unit <> room_inventory_rms_unit) THEN
    RAISE EXCEPTION 'application student room must map to its property and canonical RMS unit'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_rental_application_student_inventory ON rental_applications;
CREATE TRIGGER trigger_enforce_rental_application_student_inventory
  BEFORE INSERT OR UPDATE OF property_id, unit_id, student_room_id, student_bed_id
  ON rental_applications
  FOR EACH ROW
  EXECUTE FUNCTION enforce_rental_application_student_inventory();

CREATE OR REPLACE FUNCTION enforce_student_tenancy_inventory()
RETURNS TRIGGER AS $$
DECLARE
  room_property UUID;
  room_unit UUID;
  room_inventory_unit UUID;
  room_inventory_rms_unit UUID;
  room_inventory_category VARCHAR(20);
  room_status VARCHAR(30);
  room_available_beds INTEGER;
  bed_property UUID;
  bed_room UUID;
  bed_status VARCHAR(30);
  bed_inventory_unit UUID;
  bed_inventory_rms_unit UUID;
  bed_inventory_category VARCHAR(20);
  mapped_property UUID;
  mapped_status VARCHAR(20);
BEGIN
  IF NEW.student_bed_id IS NULL AND NEW.student_room_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.student_bed_id IS NOT NULL THEN
    SELECT b.property_id, b.room_id, b.status, b.inventory_unit_id,
           r.status, r.available_beds, r.property_id,
           piu.rms_unit_id, piu.property_id, piu.status, piu.category
      INTO bed_property, bed_room, bed_status, bed_inventory_unit,
           room_status, room_available_beds, room_property,
           bed_inventory_rms_unit, mapped_property, mapped_status, bed_inventory_category
      FROM student_beds b
      JOIN student_rooms r ON r.id = b.room_id
      LEFT JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
     WHERE b.id = NEW.student_bed_id
     FOR UPDATE OF b, r;

    IF bed_property IS NULL
       OR bed_property <> NEW.property_id
       OR bed_room IS DISTINCT FROM NEW.student_room_id
       OR room_property <> NEW.property_id
       OR bed_inventory_unit IS NULL
       OR mapped_property <> NEW.property_id
       OR mapped_status <> 'active'
       OR bed_inventory_category <> 'student'
       OR bed_inventory_rms_unit IS DISTINCT FROM NEW.unit_id THEN
      RAISE EXCEPTION 'student bed tenancy must use its active same-property RMS inventory mapping'
        USING ERRCODE = '23514';
    END IF;
    IF NEW.status = 'active'
       AND (bed_status <> 'available'
            OR room_status NOT IN ('available', 'occupied')
            OR room_available_beds < 1) THEN
      RAISE EXCEPTION 'selected student bed is no longer available'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT sr.property_id, sr.unit_id, sr.inventory_unit_id, sr.status,
         piu.rms_unit_id, piu.property_id, piu.status, piu.category
    INTO room_property, room_unit, room_inventory_unit, room_status,
         room_inventory_rms_unit, mapped_property, mapped_status, room_inventory_category
    FROM student_rooms sr
    LEFT JOIN property_inventory_units piu ON piu.id = sr.inventory_unit_id
   WHERE sr.id = NEW.student_room_id
   FOR UPDATE OF sr;

  IF room_property IS NULL
     OR room_property <> NEW.property_id
     OR mapped_property IS DISTINCT FROM NEW.property_id
     OR mapped_status IS DISTINCT FROM 'active'
     OR room_inventory_unit IS NULL
     OR room_inventory_category IS DISTINCT FROM 'student'
     OR room_inventory_rms_unit IS DISTINCT FROM NEW.unit_id
     OR (room_unit IS NOT NULL AND room_inventory_rms_unit IS NOT NULL
         AND room_unit <> room_inventory_rms_unit) THEN
    RAISE EXCEPTION 'student room tenancy must use its active same-property RMS inventory mapping'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'active' AND room_status <> 'available' THEN
    RAISE EXCEPTION 'selected student room is no longer available'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_student_tenancy_inventory ON tenancies;
CREATE TRIGGER trigger_enforce_student_tenancy_inventory
  BEFORE INSERT OR UPDATE OF property_id, unit_id, status, student_room_id, student_bed_id
  ON tenancies
  FOR EACH ROW
  EXECUTE FUNCTION enforce_student_tenancy_inventory();

CREATE OR REPLACE FUNCTION sync_student_tenancy_inventory()
RETURNS TRIGGER AS $$
DECLARE
  released_bed UUID;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
    IF NEW.student_bed_id IS NOT NULL THEN
      UPDATE student_beds
         SET status = 'occupied', occupant_ref = NEW.id, updated_by = NEW.created_by
       WHERE id = NEW.student_bed_id AND status = 'available' AND occupant_ref IS NULL
       RETURNING room_id INTO released_bed;
      IF released_bed IS NULL THEN
        RAISE EXCEPTION 'selected student bed was occupied during tenancy creation'
          USING ERRCODE = '23514';
      END IF;
      UPDATE student_rooms
         SET available_beds = available_beds - 1,
             occupied_beds = occupied_beds + 1,
             status = CASE WHEN available_beds <= 1 THEN 'occupied' ELSE status END,
             updated_by = NEW.created_by
       WHERE id = released_bed;
      UPDATE property_inventory_units piu
         SET availability_status = 'unavailable', updated_by = NEW.created_by
        FROM student_beds b
       WHERE b.id = NEW.student_bed_id AND piu.id = b.inventory_unit_id;
    ELSIF NEW.student_room_id IS NOT NULL THEN
      UPDATE student_rooms
         SET status = 'occupied', updated_by = NEW.created_by
       WHERE id = NEW.student_room_id AND status = 'available';
      IF NOT FOUND THEN
        RAISE EXCEPTION 'selected student room was occupied during tenancy creation'
          USING ERRCODE = '23514';
      END IF;
      UPDATE property_inventory_units piu
         SET availability_status = 'unavailable', updated_by = NEW.created_by
        FROM student_rooms r
       WHERE r.id = NEW.student_room_id AND piu.id = r.inventory_unit_id;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.status = 'active'
     AND NEW.status IN ('terminated', 'expired', 'cancelled') THEN
    IF OLD.student_bed_id IS NOT NULL THEN
      UPDATE student_beds
         SET status = 'available', occupant_ref = NULL, updated_by = NEW.updated_by
       WHERE id = OLD.student_bed_id AND status = 'occupied' AND occupant_ref = OLD.id
       RETURNING room_id INTO released_bed;
      IF released_bed IS NOT NULL THEN
        UPDATE student_rooms
           SET available_beds = available_beds + 1,
               occupied_beds = GREATEST(occupied_beds - 1, 0),
               status = CASE WHEN status = 'occupied' THEN 'available' ELSE status END,
               updated_by = NEW.updated_by
         WHERE id = released_bed;
        UPDATE property_inventory_units piu
           SET availability_status = 'available', updated_by = NEW.updated_by
          FROM student_beds b
         WHERE b.id = OLD.student_bed_id AND piu.id = b.inventory_unit_id
           AND piu.status = 'active';
      END IF;
    ELSIF OLD.student_room_id IS NOT NULL THEN
      UPDATE student_rooms
         SET status = 'available', updated_by = NEW.updated_by
       WHERE id = OLD.student_room_id AND status = 'occupied';
      UPDATE property_inventory_units piu
         SET availability_status = 'available', updated_by = NEW.updated_by
        FROM student_rooms r
       WHERE r.id = OLD.student_room_id AND piu.id = r.inventory_unit_id
         AND piu.status = 'active';
    END IF;

    UPDATE units u
       SET status = 'vacant', updated_at = NOW()
     WHERE u.id = OLD.unit_id AND u.status = 'occupied'
       AND NOT EXISTS (
         SELECT 1 FROM tenancies t
          WHERE t.unit_id = OLD.unit_id AND t.id <> OLD.id AND t.status = 'active'
       );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_sync_student_tenancy_inventory_insert ON tenancies;
CREATE TRIGGER trigger_sync_student_tenancy_inventory_insert
  AFTER INSERT ON tenancies
  FOR EACH ROW
  EXECUTE FUNCTION sync_student_tenancy_inventory();

DROP TRIGGER IF EXISTS trigger_sync_student_tenancy_inventory_release ON tenancies;
CREATE TRIGGER trigger_sync_student_tenancy_inventory_release
  AFTER UPDATE OF status ON tenancies
  FOR EACH ROW
  WHEN (OLD.status = 'active' AND NEW.status IN ('terminated', 'expired', 'cancelled'))
  EXECUTE FUNCTION sync_student_tenancy_inventory();

CREATE OR REPLACE FUNCTION record_rental_application_initial_history()
RETURNS TRIGGER AS $$
DECLARE
  actor UUID;
BEGIN
  actor := COALESCE(NEW.updated_by, NEW.user_id);
  IF actor IS NOT NULL THEN
    INSERT INTO rental_application_history
      (application_id, action, previous_status, new_status, changed_by, metadata)
    VALUES
      (NEW.id, NEW.status, NULL, NEW.status, actor,
       jsonb_build_object(
         'source', 'create',
         'studentRoomId', NEW.student_room_id,
         'studentBedId', NEW.student_bed_id
       ));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
