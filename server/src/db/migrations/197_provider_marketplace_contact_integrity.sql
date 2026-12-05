-- Preserve provider targeting and conversation history when profiles are removed.
ALTER TABLE service_requests
  DROP CONSTRAINT IF EXISTS service_requests_targeted_provider_profile_id_fkey,
  ADD CONSTRAINT service_requests_targeted_provider_profile_id_fkey
    FOREIGN KEY (targeted_provider_profile_id)
    REFERENCES specialized_profiles(id) ON DELETE RESTRICT;

ALTER TABLE conversations
  DROP CONSTRAINT IF EXISTS conversations_provider_profile_id_fkey,
  ADD CONSTRAINT conversations_provider_profile_id_fkey
    FOREIGN KEY (provider_profile_id)
    REFERENCES specialized_profiles(id) ON DELETE RESTRICT;

ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS public_call_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_outbox_recipient
  ON notifications (user_id, event_type, (metadata ->> 'outboxEventId'))
  WHERE metadata ? 'outboxEventId';

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_recipients_notification_user
  ON notification_recipients (notification_id, user_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_initial_delivery_attempt
  ON notification_delivery_attempts (notification_id, recipient_id, channel)
  WHERE recipient_id IS NOT NULL AND attempt_number = 1;
