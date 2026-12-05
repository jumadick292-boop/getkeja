ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS idempotency_payload_hash VARCHAR(64);
