-- ---------------------------------------------------------------------------
-- Task 14.17 — driver compliance documents, availability & assignment readiness.
-- Reuses the shared private S3 document storage (private-document-storage.service)
-- and the existing moving_drivers verification columns. Additive + idempotent.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_driver_availability') THEN
    CREATE TYPE moving_driver_availability AS ENUM ('available', 'unavailable', 'busy', 'suspended');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moving_driver_document_status') THEN
    CREATE TYPE moving_driver_document_status AS ENUM
      ('uploaded', 'under_review', 'approved', 'rejected', 'replacement_uploaded', 'deleted');
  END IF;
END$$;

-- Driver availability (separate from account_status / operational status /
-- verification / assignment).
ALTER TABLE moving_drivers
  ADD COLUMN IF NOT EXISTS availability moving_driver_availability NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS availability_reason TEXT,
  ADD COLUMN IF NOT EXISTS availability_changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS availability_changed_at TIMESTAMPTZ;

-- Configurable per-company mandatory document requirements.
CREATE TABLE IF NOT EXISTS moving_driver_document_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  document_type VARCHAR(80) NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider_profile_id, document_type)
);

-- Driver compliance documents (metadata only; binary in private S3).
CREATE TABLE IF NOT EXISTS moving_driver_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moving_driver_id UUID NOT NULL REFERENCES moving_drivers(id) ON DELETE CASCADE,
  provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE CASCADE,
  document_type VARCHAR(80) NOT NULL,
  storage_key VARCHAR(500) NOT NULL UNIQUE,
  original_file_name VARCHAR(255),
  mime_type VARCHAR(100),
  byte_size BIGINT NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  sha256 CHAR(64),
  status moving_driver_document_status NOT NULL DEFAULT 'uploaded',
  version INT NOT NULL DEFAULT 1,
  supersedes_id UUID REFERENCES moving_driver_documents(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  rejection_reason TEXT,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_driver_documents_driver ON moving_driver_documents (moving_driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moving_driver_documents_type ON moving_driver_documents (moving_driver_id, document_type);
CREATE INDEX IF NOT EXISTS idx_moving_driver_documents_expiry ON moving_driver_documents (expires_at) WHERE status = 'approved';

CREATE TABLE IF NOT EXISTS moving_driver_document_access_log (
  id BIGSERIAL PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES moving_driver_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(40) NOT NULL,
  access_granted BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Availability change history.
CREATE TABLE IF NOT EXISTS moving_driver_availability_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moving_driver_id UUID NOT NULL REFERENCES moving_drivers(id) ON DELETE CASCADE,
  previous moving_driver_availability,
  new moving_driver_availability NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_moving_driver_availability_history ON moving_driver_availability_history (moving_driver_id, created_at DESC);