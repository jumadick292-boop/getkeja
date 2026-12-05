-- Provider public visual identity and portfolio media.
ALTER TABLE specialized_profiles
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_id TEXT;

ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_public_id TEXT;

CREATE TABLE IF NOT EXISTS provider_portfolio_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  specialized_profile_id UUID REFERENCES specialized_profiles(id) ON DELETE RESTRICT,
  organization_id UUID REFERENCES organisations(id) ON DELETE RESTRICT,
  media_type TEXT NOT NULL CHECK (media_type IN ('cover', 'photo', 'video')),
  url TEXT NOT NULL,
  public_id TEXT NOT NULL,
  thumbnail_url TEXT,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  width INTEGER,
  height INTEGER,
  duration_seconds INTEGER,
  caption TEXT,
  category_id TEXT REFERENCES service_categories(id) ON DELETE SET NULL,
  publish_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publish_status IN ('draft', 'published', 'rejected')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT provider_portfolio_exact_owner CHECK (
    CASE WHEN specialized_profile_id IS NOT NULL THEN 1 ELSE 0 END +
    CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END = 1
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_provider_portfolio_one_cover_profile
  ON provider_portfolio_media (specialized_profile_id)
  WHERE media_type = 'cover';

CREATE UNIQUE INDEX IF NOT EXISTS uq_provider_portfolio_one_cover_organization
  ON provider_portfolio_media (organization_id)
  WHERE media_type = 'cover';

CREATE INDEX IF NOT EXISTS idx_provider_portfolio_profile_public
  ON provider_portfolio_media (specialized_profile_id, publish_status, sort_order)
  WHERE publish_status = 'published';

CREATE INDEX IF NOT EXISTS idx_provider_portfolio_organization_public
  ON provider_portfolio_media (organization_id, publish_status, sort_order)
  WHERE publish_status = 'published';
