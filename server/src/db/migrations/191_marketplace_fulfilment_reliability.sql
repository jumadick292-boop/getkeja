-- Durable Marketplace handoff, request idempotency, and private attachments.

ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);

CREATE UNIQUE INDEX IF NOT EXISTS uq_service_requests_customer_idempotency
    ON service_requests (customer_user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS marketplace_operations_handoffs (
    service_request_id UUID PRIMARY KEY REFERENCES service_requests(id) ON DELETE CASCADE,
    provider_profile_id UUID NOT NULL REFERENCES specialized_profiles(id) ON DELETE RESTRICT,
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'failed', 'completed')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMPTZ,
    last_error TEXT,
    operations_job_id UUID,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_handoffs_ready
    ON marketplace_operations_handoffs (next_attempt_at, created_at)
    WHERE status IN ('pending', 'failed', 'processing');

ALTER TABLE service_request_attachments
    ADD COLUMN IF NOT EXISTS storage_key VARCHAR(500),
    ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS mime_type VARCHAR(100),
    ADD COLUMN IF NOT EXISTS file_size BIGINT,
    ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_marketplace_attachments_document
    ON service_request_attachments (document_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_attachments_request_uploader_hash
    ON service_request_attachments (service_request_id, uploaded_by, file_hash)
    WHERE file_hash IS NOT NULL;
