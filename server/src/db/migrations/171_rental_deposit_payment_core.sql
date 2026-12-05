-- Rental deposit payment foundation. Deposits remain liabilities; this does not
-- represent escrow, segregated custody, or proof of a provider payout.

ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS deposit_id UUID REFERENCES tenant_deposits(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_deposit
  ON payment_transactions (deposit_id) WHERE deposit_id IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM tenant_deposits
     WHERE tenancy_id IS NOT NULL
     GROUP BY tenancy_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add unique deposit obligation per tenancy: duplicates exist';
  END IF;
END$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_deposits_tenancy
  ON tenant_deposits (tenancy_id) WHERE tenancy_id IS NOT NULL;

ALTER TABLE deposit_transactions
  ADD COLUMN IF NOT EXISTS payment_transaction_id UUID
    REFERENCES payment_transactions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(255),
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS evidence_reference TEXT,
  ADD COLUMN IF NOT EXISTS authorized_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_deposit_transactions_idempotency
  ON deposit_transactions (idempotency_key) WHERE idempotency_key IS NOT NULL;

INSERT INTO ledger_accounts (code, name, account_type, currency) VALUES
  ('DEPOSIT_LIABILITY', 'Rental Deposit Liability', 'liability', 'KES')
ON CONFLICT (code) DO NOTHING;
