-- Migration: 207_wallet_correction_constraint
-- Description: Require wallet corrections to use explicit debit/credit compensating entries.

ALTER TABLE wallet_ledger_entries
    DROP CONSTRAINT IF EXISTS chk_wallet_entry_correction;

ALTER TABLE wallet_ledger_entries
    ADD CONSTRAINT chk_wallet_entry_no_correction
    CHECK (direction IN ('credit', 'debit'));
