-- Task 16.8 — publication lifecycle + category-aware moderation.
-- Additive and safe: existing published listings are untouched. New status
-- values are added to the existing enum (never reordered), and an append-only
-- moderation audit table records reviewer decisions.

ALTER TYPE listing_status ADD VALUE IF NOT EXISTS 'pending_review';
ALTER TYPE listing_status ADD VALUE IF NOT EXISTS 'rejected';

CREATE TABLE IF NOT EXISTS listing_moderation_reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id   UUID NOT NULL REFERENCES property_listings(id) ON DELETE CASCADE,
  reviewer_id  UUID NOT NULL REFERENCES users(id),
  decision     VARCHAR(16) NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listing_moderation_listing
  ON listing_moderation_reviews (listing_id, created_at DESC);

-- Immutable audit: moderation history is append-only.
CREATE OR REPLACE FUNCTION prevent_moderation_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'listing_moderation_reviews is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_listing_moderation_immutable ON listing_moderation_reviews;
CREATE TRIGGER trg_listing_moderation_immutable
  BEFORE UPDATE OR DELETE ON listing_moderation_reviews
  FOR EACH ROW EXECUTE FUNCTION prevent_moderation_mutation();

-- Moderation permission, granted to the existing `moderator` platform role.
INSERT INTO permissions (id, name, description, category, is_system) VALUES
  ('property.moderate', 'Moderate Listings', 'Review, approve and reject property listings', 'property', FALSE)
  ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
  SELECT 'moderator', 'property.moderate'
  ON CONFLICT (role_id, permission_id) DO NOTHING;