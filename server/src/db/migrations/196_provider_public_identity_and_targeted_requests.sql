-- Explicit, opt-in public contact and provider-targeted marketplace requests.
ALTER TABLE specialized_profiles
  ADD COLUMN IF NOT EXISTS public_call_phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS public_call_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS targeted_provider_profile_id UUID
    REFERENCES specialized_profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_targeted_provider
  ON service_requests (targeted_provider_profile_id, status)
  WHERE targeted_provider_profile_id IS NOT NULL;

ALTER TYPE conversation_type ADD VALUE IF NOT EXISTS 'provider_profile';

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS provider_profile_id UUID
    REFERENCES specialized_profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_conversations_provider_profile
  ON conversations (provider_profile_id)
  WHERE provider_profile_id IS NOT NULL AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_conversations_provider_profile
  ON conversations (provider_profile_id)
  WHERE provider_profile_id IS NOT NULL;
