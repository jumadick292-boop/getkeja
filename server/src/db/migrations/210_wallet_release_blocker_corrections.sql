-- Migration: 210_wallet_release_blocker_corrections
-- Description: Accounting account separation, wallet reversal support, funding lifecycle guards.

INSERT INTO ledger_accounts (code, name, account_type, currency)
VALUES ('MARKETPLACE_AR', 'Marketplace Service Receivables', 'asset', 'KES')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE wallet_funding_attempts
    ALTER COLUMN status TYPE VARCHAR(20);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_wallet_funding_status'
      AND conrelid = 'wallet_funding_attempts'::regclass
  ) THEN
    ALTER TABLE wallet_funding_attempts
      ADD CONSTRAINT chk_wallet_funding_status
      CHECK (status IN ('pending','processing','confirmed','failed','cancelled','unverifiable','mismatched'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION enforce_wallet_ledger_insert()
RETURNS TRIGGER AS $$
DECLARE
  current_balance BIGINT;
BEGIN
  PERFORM 1
  FROM wallet_accounts
  WHERE id = NEW.wallet_account_id
  FOR UPDATE;

  IF NEW.direction = 'debit' THEN
    SELECT COALESCE(SUM(
      CASE WHEN direction='credit' THEN amount
           WHEN direction='debit' THEN -amount
           ELSE 0 END),0)
    INTO current_balance
    FROM wallet_ledger_entries
    WHERE wallet_account_id = NEW.wallet_account_id
      AND balance_class = NEW.balance_class;

    IF current_balance < NEW.amount THEN
      RAISE EXCEPTION 'Insufficient wallet % balance', NEW.balance_class;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wallet_ledger_insert_guard ON wallet_ledger_entries;
CREATE TRIGGER trg_wallet_ledger_insert_guard
  BEFORE INSERT ON wallet_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION enforce_wallet_ledger_insert();
