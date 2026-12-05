-- Migration: 164_property_inventory
-- Description: Additive unified property inventory architecture (Task 15.6).
-- Introduces a physical-inventory layer that connects single-unit properties,
-- multi-unit buildings and mixed-use properties across all categories
-- (residential, commercial, student, short-stay) without duplicating the
-- existing RMS `units` table or the specialized student/short-stay tables.
--
-- Architectural decision (see report TASK_15_6):
--   * The RMS `units` table carries tenancy meaning (rent, deposit, status,
--     meter) and remains the canonical OPERATIONAL rentable-unit record. It is
--     NOT replaced or duplicated.
--   * `property_inventory_units` is the unified PHYSICAL inventory catalog: one
--     row per independently identifiable space (apartment, shop, office,
--     serviced apartment, hostel room, etc.). When a space is under rental
--     management it links to the existing RMS unit via an OPTIONAL
--     `rms_unit_id` FK (ON DELETE SET NULL) — the inventory row is the physical
--     record, the RMS unit is the financial/tenancy record. No second RMS system.
--   * `property_inventory_sections` provides optional floors/blocks/sections.
--   * Specialized inventory is preserved: student_rooms/student_beds (162) and
--     short_stay_availability (163) keep their own rows and gain a nullable
--     `inventory_unit_id` link so the shared inventory can reference them.
--   * Mixed-use is supported by allowing a unit's category to differ from the
--     property's primary market_category, flagged by properties.is_mixed_use.
--   * No existing columns/records are dropped; every change is additive and
--     safely repeatable (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

-- ---------------------------------------------------------------------------
-- Property-level mixed-use flag (additive).
-- ---------------------------------------------------------------------------
ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS is_mixed_use BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------------------------------------------------------------------------
-- Sections / floors / blocks (optional organizational grouping).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS property_inventory_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    section_type VARCHAR(20) NOT NULL DEFAULT 'section'
      CHECK (section_type IN ('section', 'floor', 'block', 'wing')),
    name VARCHAR(120) NOT NULL,
    label VARCHAR(120),
    floor_number INTEGER,
    sort_order INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'inactive', 'archived')),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A section name must be unique within its property + type while active.
CREATE UNIQUE INDEX IF NOT EXISTS uq_property_sections_active_name
  ON property_inventory_sections (property_id, section_type, name)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_property_sections_property_id
  ON property_inventory_sections (property_id);
CREATE INDEX IF NOT EXISTS idx_property_sections_status
  ON property_inventory_sections (status);

CREATE OR REPLACE FUNCTION update_property_sections_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_property_sections_updated_at ON property_inventory_sections;
CREATE TRIGGER trigger_update_property_sections_updated_at
    BEFORE UPDATE ON property_inventory_sections
    FOR EACH ROW
    EXECUTE FUNCTION update_property_sections_updated_at();

-- ---------------------------------------------------------------------------
-- Unified physical inventory units.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS property_inventory_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    -- Optional organizational grouping. Must belong to the same property
    -- (enforced by trigger below).
    section_id UUID REFERENCES property_inventory_sections(id) ON DELETE SET NULL,
    -- Optional link to the canonical RMS unit when this space is under rental
    -- management. The RMS unit remains the financial/tenancy record; this row is
    -- the physical catalog record. Never required.
    rms_unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    -- Category this unit belongs to. May differ from the property's primary
    -- market_category to support mixed-use buildings.
    category VARCHAR(20) NOT NULL
      CHECK (category IN ('residential', 'commercial', 'student', 'short_stay', 'land')),
    -- Property-type key from classification.ts (informational; validated in app).
    unit_type VARCHAR(60),
    -- Human label / unit number (e.g. 'Apt 1A', 'Shop G02', 'Room 12').
    label VARCHAR(120) NOT NULL,
    block VARCHAR(100),
    floor_number INTEGER,
    -- Lifecycle status of the physical inventory record.
    status VARCHAR(20) NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'inactive', 'maintenance', 'unavailable', 'archived')),
    -- Marketing availability (never a booking; never overwrites RMS occupancy).
    availability_status VARCHAR(30) NOT NULL DEFAULT 'available'
      CHECK (availability_status IN ('available', 'unavailable', 'temporarily_unavailable', 'under_maintenance')),
    -- Category-specific structured attributes (residential/commercial/student/
    -- short-stay details). Kept distinct from the property-level JSONB columns.
    details JSONB,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate ACTIVE unit identifiers within the same property + section
-- scope. NULL section_id is treated as the property-wide scope.
CREATE UNIQUE INDEX IF NOT EXISTS uq_property_inventory_units_active_label
  ON property_inventory_units (property_id, COALESCE(section_id, '00000000-0000-0000-0000-000000000000'::uuid), label)
  WHERE status = 'active';

-- At most one active inventory row may point at a given RMS unit (no duplicate
-- representation of the same rentable space).
CREATE UNIQUE INDEX IF NOT EXISTS uq_property_inventory_units_active_rms
  ON property_inventory_units (rms_unit_id)
  WHERE status = 'active' AND rms_unit_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_property_inventory_units_property_id
  ON property_inventory_units (property_id);
CREATE INDEX IF NOT EXISTS idx_property_inventory_units_section_id
  ON property_inventory_units (section_id);
CREATE INDEX IF NOT EXISTS idx_property_inventory_units_rms_unit_id
  ON property_inventory_units (rms_unit_id);
CREATE INDEX IF NOT EXISTS idx_property_inventory_units_category
  ON property_inventory_units (category);
CREATE INDEX IF NOT EXISTS idx_property_inventory_units_status
  ON property_inventory_units (status);

CREATE OR REPLACE FUNCTION update_property_inventory_units_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_property_inventory_units_updated_at ON property_inventory_units;
CREATE TRIGGER trigger_update_property_inventory_units_updated_at
    BEFORE UPDATE ON property_inventory_units
    FOR EACH ROW
    EXECUTE FUNCTION update_property_inventory_units_updated_at();

-- ---------------------------------------------------------------------------
-- Integrity trigger: a unit's section (if any) must belong to the same
-- property, and the linked RMS unit (if any) must belong to the same property.
-- Prevents cross-property references (invariant G3/G6).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION enforce_inventory_unit_property_consistency()
RETURNS TRIGGER AS $$
DECLARE
    section_property UUID;
    rms_property UUID;
BEGIN
    IF NEW.section_id IS NOT NULL THEN
        SELECT property_id INTO section_property
        FROM property_inventory_sections WHERE id = NEW.section_id;
        IF section_property IS NULL OR section_property <> NEW.property_id THEN
            RAISE EXCEPTION 'section_id does not belong to the unit property';
        END IF;
    END IF;

    IF NEW.rms_unit_id IS NOT NULL THEN
        SELECT property_id INTO rms_property
        FROM units WHERE id = NEW.rms_unit_id;
        IF rms_property IS NULL OR rms_property <> NEW.property_id THEN
            RAISE EXCEPTION 'rms_unit_id does not belong to the unit property';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_enforce_inventory_unit_property_consistency ON property_inventory_units;
CREATE TRIGGER trigger_enforce_inventory_unit_property_consistency
    BEFORE INSERT OR UPDATE ON property_inventory_units
    FOR EACH ROW
    EXECUTE FUNCTION enforce_inventory_unit_property_consistency();

-- ---------------------------------------------------------------------------
-- Link specialized inventory to the shared inventory unit (additive, nullable).
-- A student room or a short-stay advertised range may be associated with a
-- physical inventory unit so the shared catalog can reference it. Existing
-- rows are unaffected (NULL).
-- ---------------------------------------------------------------------------
ALTER TABLE student_rooms
  ADD COLUMN IF NOT EXISTS inventory_unit_id UUID
    REFERENCES property_inventory_units(id) ON DELETE SET NULL;

ALTER TABLE short_stay_availability
  ADD COLUMN IF NOT EXISTS inventory_unit_id UUID
    REFERENCES property_inventory_units(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_student_rooms_inventory_unit_id
  ON student_rooms (inventory_unit_id);
CREATE INDEX IF NOT EXISTS idx_short_stay_availability_inventory_unit_id
  ON short_stay_availability (inventory_unit_id);