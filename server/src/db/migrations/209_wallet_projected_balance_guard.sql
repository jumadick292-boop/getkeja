-- Migration: 209_wallet_projected_balance_guard
-- Description: Replace deferred wallet balance calculation with projected balance checks.

DROP TRIGGER IF EXISTS trg_wallet_projected_balance_guard ON wallet_ledger_entries;
DROP TRIGGER IF EXISTS trg_wallet_balance_not_negative ON wallet_ledger_entries;
DROP FUNCTION IF EXISTS enforce_wallet_projected_balance();
