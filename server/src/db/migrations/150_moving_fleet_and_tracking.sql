-- Migration: 150_moving_fleet_and_tracking
-- Description: Task 14.14 — moving-services fleet (vehicles + drivers), driver/
--   vehicle job assignment, and live driver location tracking. Additive and
--   idempotent. Reuses moving_jobs, specialised_profiles, organisation_members,
--   users and the existing transactional outbox. No new request/quotation engine.
-- NOTE: enum ADD VALUE runs inside this migration's transaction (PG16 allows it);
--   the new moving_job_status values are only referenced at runtime after commit.

-- ---------------------------------------------------------------------------
-- Finer pickup-side lifecycle states (Uber/Bolt-style granularity).
-- ---------------------------------------------------------------------------
ALTER TYPE moving_job_status ADD VALUE IF NOT EXISTS 'heading_to_pickup';
ALTER TYPE moving_job_status ADD VALUE IF NOT EXISTS 'arrived_at_pickup';
ALTER TYPE moving_job_status ADD VALUE IF NOT EXISTS 'loading';
ALTER TYPE moving_job_status ADD VALUE IF NOT EXISTS 'en_route_to_destination';

-- ---------------------------------------------------------------------------
-- moving_vehicles — a provider's fleet.
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE moving_vehicle_status AS ENUM ('available', 'on_job', 'maintenance', 'off_duty');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS moving_vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    registration_number VARCHAR(40) NOT NULL,
    vehicle_type VARCHAR(60) NOT NULL,
    photo_url VARCHAR(500),
    capacity_kg INTEGER,
    capacity_volume_cbm NUMERIC(8, 2),
    status moving_vehicle_status NOT NULL DEFAULT 'available',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_moving_vehicle_reg UNIQUE (provider_profile_id, registration_number),
    CONSTRAINT chk_moving_vehicle_capacity CHECK (capacity_kg IS NULL OR capacity_kg > 0)
);
CREATE INDEX IF NOT EXISTS idx_moving_vehicles_provider ON moving_vehicles (provider_profile_id, is_active);

CREATE OR REPLACE FUNCTION update_moving_vehicles_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_update_moving_vehicles_updated_at ON moving_vehicles;
CREATE TRIGGER trigger_update_moving_vehicles_updated_at
    BEFORE UPDATE ON moving_vehicles FOR EACH ROW EXECUTE FUNCTION update_moving_vehicles_updated_at();

-- ---------------------------------------------------------------------------
-- moving_drivers — a provider's drivers (verified people). A driver may be
--   linked to a users row so they can log in and update assigned jobs.
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE moving_driver_status AS ENUM ('available', 'on_job', 'off_duty');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE moving_driver_verification AS ENUM ('draft', 'submitted', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS moving_drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    full_name VARCHAR(200) NOT NULL,
    phone VARCHAR(50),
    photo_url VARCHAR(500),
    status moving_driver_status NOT NULL DEFAULT 'available',
    verification_status moving_driver_verification NOT NULL DEFAULT 'draft',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_drivers_provider ON moving_drivers (provider_profile_id, is_active);
CREATE INDEX IF NOT EXISTS idx_moving_drivers_user ON moving_drivers (user_id);

CREATE OR REPLACE FUNCTION update_moving_drivers_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trigger_update_moving_drivers_updated_at ON moving_drivers;
CREATE TRIGGER trigger_update_moving_drivers_updated_at
    BEFORE UPDATE ON moving_drivers FOR EACH ROW EXECUTE FUNCTION update_moving_drivers_updated_at();

-- ---------------------------------------------------------------------------
-- moving_job_assignments — one active driver + vehicle per job (history kept).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS moving_job_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moving_job_id UUID NOT NULL REFERENCES moving_jobs(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL REFERENCES moving_drivers(id) ON DELETE RESTRICT,
    vehicle_id UUID NOT NULL REFERENCES moving_vehicles(id) ON DELETE RESTRICT,
    assigned_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    revoked_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_moving_job_active_assignment
    ON moving_job_assignments (moving_job_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_moving_job_assignments_job ON moving_job_assignments (moving_job_id, is_active);
CREATE INDEX IF NOT EXISTS idx_moving_job_assignments_driver ON moving_job_assignments (driver_id, is_active);
CREATE INDEX IF NOT EXISTS idx_moving_job_assignments_vehicle ON moving_job_assignments (vehicle_id, is_active);

-- ---------------------------------------------------------------------------
-- moving_job_locations — live driver location for an active assigned job.
--   Only the latest point is served to the customer; older points are purged.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS moving_job_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moving_job_id UUID NOT NULL REFERENCES moving_jobs(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL REFERENCES moving_drivers(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    accuracy_meters DOUBLE PRECISION,
    speed_mps DOUBLE PRECISION,
    heading DOUBLE PRECISION,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_job_locations_job ON moving_job_locations (moving_job_id, recorded_at DESC);

-- ---------------------------------------------------------------------------
-- Provider moving fleet + tracking permissions (additive, idempotent).
-- ---------------------------------------------------------------------------
INSERT INTO permissions (id, name, description, category, is_system) VALUES
    ('provider.moving.manage_fleet', 'Manage Moving Fleet', 'Create and manage vehicles and drivers', 'provider', FALSE),
    ('provider.moving.assign_driver', 'Assign Driver and Vehicle', 'Assign a driver and vehicle to a moving job', 'provider', FALSE),
    ('provider.moving.share_location', 'Share Driver Location', 'Share live location for an assigned moving job', 'provider', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM roles r
  CROSS JOIN permissions p
 WHERE r.id IN ('moving_company', 'individual_mover', 'service_provider')
   AND p.id IN ('provider.moving.manage_fleet', 'provider.moving.assign_driver', 'provider.moving.share_location')
ON CONFLICT (role_id, permission_id) DO NOTHING;