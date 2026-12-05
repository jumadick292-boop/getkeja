-- Migration: 162_student_accommodation
-- Description: Additive student-accommodation inventory (Task 15.4).
-- Adds a JSONB student_details column to properties (structured student
-- accommodation attributes), plus dedicated student_rooms and student_beds
-- tables holding real, persisted room + bed-space inventory.
--
-- Architectural decision: the existing `units` table carries tenancy meaning
-- (rent, deposit, status, meter). A hostel room is finer-grained than a unit
-- and an individual bed is finer still. To avoid compromising tenancy
-- semantics, student inventory uses dedicated tables that reference
-- property_id (and may later reference a unit_id for RMS linkage in Task
-- 15.6). No existing columns or records are altered or dropped, and no
-- duplicate property/listing/tenant/tenancy/payment system is introduced.

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS student_details JSONB;

CREATE INDEX IF NOT EXISTS idx_properties_student_details
  ON properties USING GIN (student_details);

-- Rooms within a student property (hostel/residence/apartment or a single
-- rentable student room). Bed counts are denormalised for fast discovery and
-- kept consistent with student_beds by the repository layer.
CREATE TABLE IF NOT EXISTS student_rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    -- Optional RMS linkage (set in a later task); never required here.
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    room_number VARCHAR(50),
    block VARCHAR(100),
    floor_number INTEGER,
    occupancy_type VARCHAR(20) NOT NULL DEFAULT 'single'
      CHECK (occupancy_type IN ('single', 'shared')),
    max_occupancy INTEGER NOT NULL DEFAULT 1 CHECK (max_occupancy >= 1),
    total_beds INTEGER NOT NULL DEFAULT 1 CHECK (total_beds >= 1),
    available_beds INTEGER NOT NULL DEFAULT 1 CHECK (available_beds >= 0),
    occupied_beds INTEGER NOT NULL DEFAULT 0 CHECK (occupied_beds >= 0),
    reserved_beds INTEGER NOT NULL DEFAULT 0 CHECK (reserved_beds >= 0),
    price_per_room DECIMAL(12, 2),
    price_per_bed DECIMAL(12, 2),
    price_unit VARCHAR(20) NOT NULL DEFAULT 'per_room'
      CHECK (price_unit IN ('per_property', 'per_room', 'per_person', 'per_bed')),
    price_frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
      CHECK (price_frequency IN ('monthly', 'weekly', 'semester', 'academic_term', 'one_time')),
    currency VARCHAR(3) NOT NULL DEFAULT 'KES',
    status VARCHAR(30) NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'occupied', 'reserved', 'under_maintenance', 'unavailable')),
    characteristics JSONB,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT student_rooms_bed_count_check
      CHECK (available_beds + occupied_beds + reserved_beds <= total_beds),
    CONSTRAINT student_rooms_available_check CHECK (available_beds <= total_beds)
);

CREATE INDEX IF NOT EXISTS idx_student_rooms_property_id ON student_rooms (property_id);
CREATE INDEX IF NOT EXISTS idx_student_rooms_status ON student_rooms (status);

CREATE OR REPLACE FUNCTION update_student_rooms_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_student_rooms_updated_at ON student_rooms;
CREATE TRIGGER trigger_update_student_rooms_updated_at
    BEFORE UPDATE ON student_rooms
    FOR EACH ROW
    EXECUTE FUNCTION update_student_rooms_updated_at();

-- Individual bed spaces. A bed always belongs to a room (and therefore to a
-- property). An occupied bed must reference exactly one active occupant; the
-- partial unique index prevents the same occupant reference being assigned to
-- two active beds.
CREATE TABLE IF NOT EXISTS student_beds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES student_rooms(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    label VARCHAR(50),
    bed_type VARCHAR(50),
    status VARCHAR(30) NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'occupied', 'reserved', 'under_maintenance', 'unavailable')),
    price DECIMAL(12, 2),
    price_unit VARCHAR(20)
      CHECK (price_unit IS NULL OR price_unit IN ('per_property', 'per_room', 'per_person', 'per_bed')),
    -- Opaque reference to an occupant/reservation (never a private identity).
    -- Full RMS tenancy linkage is deferred to Task 15.6.
    occupant_ref UUID,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_beds_room_id ON student_beds (room_id);
CREATE INDEX IF NOT EXISTS idx_student_beds_property_id ON student_beds (property_id);
CREATE INDEX IF NOT EXISTS idx_student_beds_status ON student_beds (status);

-- Prevent the same occupant reference being active on two beds at once.
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_beds_active_occupant
  ON student_beds (occupant_ref)
  WHERE status = 'occupied' AND occupant_ref IS NOT NULL;

CREATE OR REPLACE FUNCTION update_student_beds_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_student_beds_updated_at ON student_beds;
CREATE TRIGGER trigger_update_student_beds_updated_at
    BEFORE UPDATE ON student_beds
    FOR EACH ROW
    EXECUTE FUNCTION update_student_beds_updated_at();