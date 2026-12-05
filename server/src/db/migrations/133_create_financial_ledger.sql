-- Migration: 133_create_financial_ledger.sql
-- Description: Double-entry financial ledger + payment allocation foundation
--              (Task 14.2). Additive only. Evolves the existing
--              payment_allocations table (078) rather than replacing it, and
--              adds journal entries/lines, allocation reversals and ledger
--              accounts. All money DECIMAL(12,2) + explicit currency.
--              FKs on dependent rows use ON DELETE CASCADE / SET NULL so that
--              existing test/runtime teardown that deletes invoices/payments/
--              users is not blocked.

-- ---------------------------------------------------------------------------
-- Ledger accounts (chart of accounts). Seeded idempotently.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ledger_accounts (
    code VARCHAR(20) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    account_type VARCHAR(20) NOT NULL, -- asset | liability | equity | income | expense
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    is_system BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO ledger_accounts (code, name, account_type) VALUES
    ('CASH', 'Cash / Provider Clearing', 'asset'),
    ('RENTAL_RECEIVABLE', 'Rental Receivables', 'asset'),
    ('CUSTOMER_FUNDS', 'Customer Funds (unapplied liability)', 'liability'),
    ('RENTAL_INCOME', 'Rental Income', 'income'),
    ('REFUNDS', 'Refunds', 'liability'),
    ('ADJUSTMENTS', 'Adjustments', 'equity')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Journal entries (append-only; corrections use reversal/adjustment entries).
-- source_event_id uniquely identifies the originating event so reprocessing the
-- same event never creates a duplicate entry.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_number BIGSERIAL,
    source_type VARCHAR(40) NOT NULL, -- payment | allocation | allocation_reversal | refund | adjustment | manual
    source_event_id VARCHAR(120) NOT NULL,
    currency CHAR(3) NOT NULL,
    description TEXT,
    posted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_journal_entries_source_event
    ON journal_entries (source_type, source_event_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_currency ON journal_entries (currency);
CREATE INDEX IF NOT EXISTS idx_journal_entries_posted_at ON journal_entries (posted_at);

CREATE TABLE IF NOT EXISTS journal_entry_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_code VARCHAR(20) NOT NULL REFERENCES ledger_accounts(code),
    debit DECIMAL(12, 2) NOT NULL DEFAULT 0,
    credit DECIMAL(12, 2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL,
    memo TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_journal_line_amounts CHECK (debit >= 0 AND credit >= 0),
    CONSTRAINT chk_journal_line_one_sided CHECK (NOT (debit > 0 AND credit > 0))
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_entry_lines (journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_entry_lines (account_code);

-- ---------------------------------------------------------------------------
-- Evolve payment_allocations (078): add currency, status, reversal linkage and
-- an idempotency key; relax invoice/payment FKs to CASCADE so dependent cleanup
-- is not blocked.
-- ---------------------------------------------------------------------------
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'KES';
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMPTZ;
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS reversal_of_id UUID REFERENCES payment_allocations(id) ON DELETE SET NULL;
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120);
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS source_event VARCHAR(120);
ALTER TABLE payment_allocations ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_allocations_idempotency
    ON payment_allocations (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_allocations_invoice ON payment_allocations (invoice_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment ON payment_allocations (payment_transaction_id);

ALTER TABLE payment_allocations DROP CONSTRAINT IF EXISTS payment_allocations_invoice_id_fkey;
ALTER TABLE payment_allocations ADD CONSTRAINT payment_allocations_invoice_id_fkey
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE;
ALTER TABLE payment_allocations DROP CONSTRAINT IF EXISTS payment_allocations_payment_transaction_id_fkey;
ALTER TABLE payment_allocations ADD CONSTRAINT payment_allocations_payment_transaction_id_fkey
    FOREIGN KEY (payment_transaction_id) REFERENCES payment_transactions(id) ON DELETE CASCADE;

-- ---------------------------------------------------------------------------
-- Allocation reversals (audit of reversals; the original allocation row is
-- retained with status='reversed' and reversed_at set).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS allocation_reversals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    allocation_id UUID NOT NULL REFERENCES payment_allocations(id) ON DELETE CASCADE,
    amount DECIMAL(12, 2) NOT NULL,
    currency CHAR(3) NOT NULL,
    reason TEXT NOT NULL,
    reversed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reversed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    provider_payload JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT chk_allocation_reversal_amount CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_allocation_reversals_allocation ON allocation_reversals (allocation_id);