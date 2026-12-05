-- Migration: 136_create_payment_reconciliation.sql
-- Description: Payment reconciliation & receipt integrity foundation (Task 14.3).
--   Reuses existing payment_transactions / invoices / payment_allocations /
--   journal_entries (Task 14.2) and the receipts table (102). Adds:
--     - reconciliation_batches
--     - provider_transactions (imported EVIDENCE, never a second payment source)
--     - reconciliation_matches (idempotent, one match per provider record)
--     - reconciliation_exceptions + reconciliation_exception_actions (audit)
--     - receipt status / correction / supersession columns + immutability guard
--   Additive only. Provider settlement is NOT fabricated; settlement
--   reconciliation is pending external evidence (no provider settlement API).

-- ---------------------------------------------------------------------------
-- Reconciliation batches
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reconciliation_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source VARCHAR(40) NOT NULL,            -- csv_import | manual | provider_api
    provider VARCHAR(40) NOT NULL,          -- mpesa | pesapal | all
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending|processing|completed|failed
    import_reference VARCHAR(120),
    total_records INTEGER NOT NULL DEFAULT 0,
    matched_records INTEGER NOT NULL DEFAULT 0,
    unmatched_records INTEGER NOT NULL DEFAULT 0,
    exception_records INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reconciliation_batches_status ON reconciliation_batches (status);
CREATE INDEX IF NOT EXISTS idx_reconciliation_batches_created ON reconciliation_batches (created_at DESC);

-- ---------------------------------------------------------------------------
-- Imported provider transaction evidence (normalized). NOT a payment source.
-- Idempotent on (provider, provider_transaction_id).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS provider_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES reconciliation_batches(id) ON DELETE CASCADE,
    provider VARCHAR(40) NOT NULL,
    provider_transaction_id VARCHAR(255) NOT NULL,
    provider_order_ref VARCHAR(255),
    amount DECIMAL(12, 2) NOT NULL,
    currency CHAR(3) NOT NULL,
    provider_status VARCHAR(40),
    provider_time TIMESTAMPTZ,
    payer_reference VARCHAR(255),           -- masked/redacted payer hint
    raw JSONB NOT NULL DEFAULT '{}'::jsonb, -- redacted provider payload
    import_reference VARCHAR(120),
    source VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_provider_tx_amount CHECK (amount > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_provider_transactions_ref
    ON provider_transactions (provider, provider_transaction_id);
CREATE INDEX IF NOT EXISTS idx_provider_transactions_batch ON provider_transactions (batch_id);
CREATE INDEX IF NOT EXISTS idx_provider_transactions_order ON provider_transactions (provider_order_ref);

-- ---------------------------------------------------------------------------
-- Matches (one per provider record; idempotent)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reconciliation_matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES reconciliation_batches(id) ON DELETE CASCADE,
    provider_transaction_id UUID NOT NULL REFERENCES provider_transactions(id) ON DELETE CASCADE,
    payment_transaction_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
    match_method VARCHAR(40) NOT NULL,      -- provider_reference | order_reference | amount_context
    confidence VARCHAR(20) NOT NULL,        -- exact | high | review
    amount_compared DECIMAL(12, 2),
    currency CHAR(3),
    matched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    matched_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_reconciliation_matches_provider
    ON reconciliation_matches (provider_transaction_id);
CREATE INDEX IF NOT EXISTS idx_reconciliation_matches_payment ON reconciliation_matches (payment_transaction_id);
CREATE INDEX IF NOT EXISTS idx_reconciliation_matches_batch ON reconciliation_matches (batch_id);

-- ---------------------------------------------------------------------------
-- Exceptions (auditable) + action log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reconciliation_exceptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID REFERENCES reconciliation_batches(id) ON DELETE CASCADE,
    type VARCHAR(60) NOT NULL,              -- provider_success_no_internal | internal_no_provider |
                                            -- amount_mismatch | currency_mismatch | duplicate_reference |
                                            -- missing_ledger_posting | duplicate_ledger_posting |
                                            -- unallocated_payment | settlement_discrepancy
    severity VARCHAR(20) NOT NULL DEFAULT 'medium', -- low|medium|high|critical
    status VARCHAR(20) NOT NULL DEFAULT 'open',     -- open|under_review|resolved|rejected
    provider VARCHAR(40),
    provider_transaction_id VARCHAR(255),
    payment_transaction_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
    expected_amount DECIMAL(12, 2),
    observed_amount DECIMAL(12, 2),
    currency CHAR(3),
    reason TEXT,
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    resolution VARCHAR(40),
    resolution_reason TEXT,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reconciliation_exceptions_status ON reconciliation_exceptions (status);
CREATE INDEX IF NOT EXISTS idx_reconciliation_exceptions_batch ON reconciliation_exceptions (batch_id);
CREATE INDEX IF NOT EXISTS idx_reconciliation_exceptions_type ON reconciliation_exceptions (type);

CREATE TABLE IF NOT EXISTS reconciliation_exception_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exception_id UUID NOT NULL REFERENCES reconciliation_exceptions(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL,            -- assigned | resolved | rejected | retried | escalated
    actor UUID REFERENCES users(id) ON DELETE SET NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reconciliation_exception_actions_exc ON reconciliation_exception_actions (exception_id);

-- ---------------------------------------------------------------------------
-- Receipt integrity: status + correction/supersession (102 receipts are immutable
-- once issued). A correction creates a NEW receipt that supersedes the old one.
-- ---------------------------------------------------------------------------
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'issued'; -- issued|superseded|void
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS superseded_by UUID REFERENCES receipts(id) ON DELETE SET NULL;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS correction_of UUID REFERENCES receipts(id) ON DELETE SET NULL;

-- Block silent edits to issued receipt financial content. Status/supersession
-- transitions are allowed (correction/void); all financial fields are frozen.
CREATE OR REPLACE FUNCTION reject_receipt_content_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.amount IS DISTINCT FROM OLD.amount
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.payment_transaction_id IS DISTINCT FROM OLD.payment_transaction_id
       OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
       OR NEW.transaction_reference IS DISTINCT FROM OLD.transaction_reference
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.property_id IS DISTINCT FROM OLD.property_id
       OR NEW.payment_date IS DISTINCT FROM OLD.payment_date THEN
        RAISE EXCEPTION 'receipt financial content is immutable; issue a corrected receipt instead';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_receipts_immutable ON receipts;
CREATE TRIGGER trg_receipts_immutable
    BEFORE UPDATE ON receipts
    FOR EACH ROW EXECUTE FUNCTION reject_receipt_content_mutation();