-- ---------------------------------------------------------------------------
-- Task 14.18 — Moving company marketplace: public profiles, coverage routes,
-- flexible pricing, add-ons, surcharges and immutable estimate snapshots.
-- Additive + idempotent. Reuses specialized_profiles, provider_service_offerings,
-- provider_service_areas, service_requests/quotations and moving_jobs.
-- No new location tables, no PostGIS, no duplicate marketplace/payment systems.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_profile_publication_status') THEN
    CREATE TYPE moving_profile_publication_status AS ENUM
      ('draft', 'pending_review', 'published', 'suspended', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_route_kind') THEN
    CREATE TYPE moving_route_kind AS ENUM ('local', 'inter_county', 'long_distance');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_pricing_rule_type') THEN
    CREATE TYPE moving_pricing_rule_type AS ENUM
      ('fixed', 'starting', 'per_km', 'per_hour', 'per_vehicle', 'per_room',
       'per_bedroom', 'load_volume', 'load_weight', 'zone_to_zone', 'quotation_only');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_tax_treatment') THEN
    CREATE TYPE moving_tax_treatment AS ENUM ('taxable', 'non_taxable', 'not_configured');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_surcharge_type') THEN
    CREATE TYPE moving_surcharge_type AS ENUM
      ('weekend', 'after_hours', 'waiting', 'additional_stop', 'parking', 'toll', 'remote');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_estimate_status') THEN
    CREATE TYPE moving_estimate_status AS ENUM ('estimate', 'quotation_required');
  END IF;
END$$;

-- Public marketplace profile (one per specialized moving provider profile).
CREATE TABLE IF NOT EXISTS moving_company_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL UNIQUE REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  display_name VARCHAR(200),
  tagline VARCHAR(300),
  description TEXT,
  logo_url TEXT,
  cover_image_url TEXT,
  portfolio_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  years_operating INTEGER CHECK (years_operating IS NULL OR (years_operating >= 0 AND years_operating <= 200)),
  publication_status moving_profile_publication_status NOT NULL DEFAULT 'draft',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_company_profiles_status
  ON moving_company_profiles (publication_status);

-- Inter-county / long-distance accepted routes (local moves use provider_service_areas).
CREATE TABLE IF NOT EXISTS moving_coverage_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  offering_id UUID REFERENCES provider_service_offerings(id) ON DELETE CASCADE,
  origin_county VARCHAR(120),
  origin_city VARCHAR(120),
  origin_latitude DOUBLE PRECISION,
  origin_longitude DOUBLE PRECISION,
  destination_county VARCHAR(120),
  destination_city VARCHAR(120),
  destination_latitude DOUBLE PRECISION,
  destination_longitude DOUBLE PRECISION,
  route_kind moving_route_kind NOT NULL DEFAULT 'inter_county',
  return_journey BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_coverage_routes_provider
  ON moving_coverage_routes (provider_profile_id) WHERE is_active;

-- Flexible pricing rules (per offering or per profile).
CREATE TABLE IF NOT EXISTS moving_pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  offering_id UUID REFERENCES provider_service_offerings(id) ON DELETE CASCADE,
  rule_type moving_pricing_rule_type NOT NULL,
  base_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (base_amount >= 0),
  per_unit_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (per_unit_amount >= 0),
  minimum_charge NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (minimum_charge >= 0),
  unit_label VARCHAR(80),
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  tax_treatment moving_tax_treatment NOT NULL DEFAULT 'not_configured',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_pricing_rules_provider
  ON moving_pricing_rules (provider_profile_id) WHERE is_active;

-- Optional add-ons.
CREATE TABLE IF NOT EXISTS moving_add_ons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  offering_id UUID REFERENCES provider_service_offerings(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  quotation_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_add_ons_provider
  ON moving_add_ons (provider_profile_id) WHERE is_active;

-- Additional fees / surcharges.
CREATE TABLE IF NOT EXISTS moving_surcharges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  surcharge_type moving_surcharge_type NOT NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_surcharges_provider
  ON moving_surcharges (provider_profile_id) WHERE is_active;

-- Immutable estimate snapshots (line items frozen at calculation time).
CREATE TABLE IF NOT EXISTS moving_estimates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  offering_id UUID REFERENCES provider_service_offerings(id) ON DELETE SET NULL,
  distance_meters INTEGER CHECK (distance_meters IS NULL OR distance_meters >= 0),
  duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  taxes_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (taxes_amount >= 0),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  tax_treatment moving_tax_treatment NOT NULL DEFAULT 'not_configured',
  status moving_estimate_status NOT NULL DEFAULT 'estimate',
  requires_confirmation JSONB NOT NULL DEFAULT '[]'::jsonb,
  valid_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_estimates_request
  ON moving_estimates (service_request_id, created_at DESC);

-- Payment linkage (additive, nullable) so accepted moving jobs can be invoiced
-- through the existing billing infrastructure without a parallel payment system.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS moving_job_id UUID REFERENCES moving_jobs(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_request_id UUID REFERENCES service_requests(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_moving_job ON invoices (moving_job_id) WHERE moving_job_id IS NOT NULL;

ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS moving_job_id UUID REFERENCES moving_jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_payment_transactions_moving_job ON payment_transactions (moving_job_id) WHERE moving_job_id IS NOT NULL;

-- Keep updated_at fresh.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_moving_company_profiles_updated ON moving_company_profiles;
CREATE TRIGGER trg_moving_company_profiles_updated BEFORE UPDATE ON moving_company_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_moving_pricing_rules_updated ON moving_pricing_rules;
CREATE TRIGGER trg_moving_pricing_rules_updated BEFORE UPDATE ON moving_pricing_rules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();