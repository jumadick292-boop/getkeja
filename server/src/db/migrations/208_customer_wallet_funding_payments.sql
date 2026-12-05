-- Migration: 208_customer_wallet_funding_payments
-- Description: Customer wallet funding attempts and wallet-funded invoice payments.

ALTER TABLE payment_transactions ALTER COLUMN property_id DROP NOT NULL;
ALTER TYPE payment_provider ADD VALUE IF NOT EXISTS 'wallet';

INSERT INTO ledger_accounts (code, name, account_type, currency)
VALUES ('WALLET_FUNDS', 'Customer Wallet Funds', 'liability', 'KES')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS wallet_funding_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_account_id UUID NOT NULL REFERENCES wallet_accounts(id) ON DELETE RESTRICT,
    customer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    provider payment_provider NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    payment_transaction_id UUID REFERENCES payment_transactions(id) ON DELETE SET NULL,
    idempotency_key VARCHAR(255) NOT NULL,
    provider_transaction_id VARCHAR(255),
    merchant_request_id VARCHAR(255),
    checkout_url TEXT,
    phone_number VARCHAR(15),
    callback_payload JSONB,
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    CONSTRAINT chk_wallet_funding_amount CHECK (amount > 0),
    CONSTRAINT chk_wallet_funding_currency CHECK (currency = 'KES'),
    UNIQUE (idempotency_key),
    UNIQUE (payment_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_wallet_funding_customer
    ON wallet_funding_attempts(customer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_funding_provider_tx
    ON wallet_funding_attempts(provider, provider_transaction_id)
    WHERE provider_transaction_id IS NOT NULL;
