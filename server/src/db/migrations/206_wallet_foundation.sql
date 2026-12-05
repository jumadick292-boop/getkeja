-- Migration: 206_wallet_foundation
-- Description: Additive wallet account and immutable ledger foundation.

CREATE TYPE wallet_owner_type AS ENUM ('user', 'organisation');
CREATE TYPE wallet_purpose AS ENUM ('customer', 'provider', 'property_owner');
CREATE TYPE wallet_status AS ENUM ('active', 'frozen', 'closed');
CREATE TYPE wallet_entry_direction AS ENUM ('credit', 'debit', 'correction');
CREATE TYPE wallet_balance_class AS ENUM ('pending', 'available');

CREATE TABLE IF NOT EXISTS wallet_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type wallet_owner_type NOT NULL,
    owner_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    owner_organisation_id UUID REFERENCES organisations(id) ON DELETE RESTRICT,
    purpose wallet_purpose NOT NULL,
    property_id UUID REFERENCES properties(id) ON DELETE RESTRICT,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    status wallet_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_wallet_owner_combo CHECK (
        (owner_type = 'user' AND owner_user_id IS NOT NULL AND owner_organisation_id IS NULL)
        OR
        (owner_type = 'organisation' AND owner_organisation_id IS NOT NULL AND owner_user_id IS NULL)
    ),
    CONSTRAINT chk_wallet_currency CHECK (currency = 'KES'),
    CONSTRAINT chk_wallet_purpose_property CHECK (
        (purpose = 'property_owner' AND property_id IS NOT NULL)
        OR
        (purpose IN ('customer', 'provider') AND property_id IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_customer_active
    ON wallet_accounts(owner_user_id, purpose, currency)
    WHERE status = 'active' AND purpose = 'customer';
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_provider_user_active
    ON wallet_accounts(owner_user_id, purpose, currency)
    WHERE status = 'active' AND purpose = 'provider';
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_provider_org_active
    ON wallet_accounts(owner_organisation_id, purpose, currency)
    WHERE status = 'active' AND purpose = 'provider';
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_property_owner_active
    ON wallet_accounts(owner_type, owner_user_id, owner_organisation_id, property_id, purpose, currency)
    WHERE status = 'active' AND purpose = 'property_owner';

CREATE TABLE IF NOT EXISTS wallet_ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_account_id UUID NOT NULL REFERENCES wallet_accounts(id) ON DELETE RESTRICT,
    direction wallet_entry_direction NOT NULL,
    balance_class wallet_balance_class NOT NULL DEFAULT 'available',
    amount BIGINT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    transaction_type VARCHAR(80) NOT NULL,
    source_type VARCHAR(80) NOT NULL,
    source_event_id VARCHAR(160) NOT NULL,
    reversal_of_entry_id UUID REFERENCES wallet_ledger_entries(id) ON DELETE RESTRICT,
    general_ledger_entry_id UUID REFERENCES journal_entries(id) ON DELETE RESTRICT,
    invoice_id UUID REFERENCES invoices(id) ON DELETE RESTRICT,
    payment_transaction_id UUID REFERENCES payment_transactions(id) ON DELETE RESTRICT,
    service_request_id UUID REFERENCES service_requests(id) ON DELETE RESTRICT,
    property_id UUID REFERENCES properties(id) ON DELETE RESTRICT,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_wallet_entry_amount CHECK (amount > 0),
    CONSTRAINT chk_wallet_entry_currency CHECK (currency = 'KES'),
    CONSTRAINT chk_wallet_entry_correction CHECK (
        direction <> 'correction' OR reversal_of_entry_id IS NOT NULL
    ),
    CONSTRAINT uq_wallet_entry_source UNIQUE (wallet_account_id, source_type, source_event_id)
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_account_created
    ON wallet_ledger_entries(wallet_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_property
    ON wallet_ledger_entries(property_id) WHERE property_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_source
    ON wallet_ledger_entries(source_type, source_event_id);

CREATE OR REPLACE FUNCTION reject_wallet_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'wallet ledger entries are append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wallet_ledger_entries_immutable ON wallet_ledger_entries;
CREATE TRIGGER trg_wallet_ledger_entries_immutable
    BEFORE UPDATE OR DELETE ON wallet_ledger_entries
    FOR EACH ROW EXECUTE FUNCTION reject_wallet_ledger_mutation();

CREATE OR REPLACE FUNCTION enforce_wallet_balance_not_negative()
RETURNS TRIGGER AS $$
DECLARE
    available_balance BIGINT;
    pending_balance BIGINT;
BEGIN
    SELECT
        COALESCE(SUM(CASE WHEN balance_class = 'available' AND direction IN ('credit','correction') THEN amount
                          WHEN balance_class = 'available' AND direction = 'debit' THEN -amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN balance_class = 'pending' AND direction IN ('credit','correction') THEN amount
                          WHEN balance_class = 'pending' AND direction = 'debit' THEN -amount ELSE 0 END), 0)
    INTO available_balance, pending_balance
    FROM wallet_ledger_entries
    WHERE wallet_account_id = NEW.wallet_account_id;

    IF available_balance < 0 THEN
        RAISE EXCEPTION 'wallet available balance cannot be negative';
    END IF;
    IF pending_balance < 0 THEN
        RAISE EXCEPTION 'wallet pending balance cannot be negative';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_wallet_balance_not_negative
    AFTER INSERT ON wallet_ledger_entries
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION enforce_wallet_balance_not_negative();

INSERT INTO permissions (id, name, description, category, is_system)
VALUES
    ('wallet.provider.view', 'View Provider Wallet', 'View the authoritative provider wallet', 'wallet', FALSE),
    ('wallet.property.view', 'View Property Owner Wallet', 'View an owned property wallet', 'wallet', FALSE),
    ('wallet.organisation.view', 'View Organisation Wallet', 'View financial information for an organisation-owned wallet', 'wallet', FALSE),
    ('wallet.admin.view', 'View Wallet Administration', 'Inspect wallet accounts and balances', 'wallet', TRUE),
    ('wallet.admin.transactions.view', 'View Wallet Transactions', 'Inspect wallet ledger transactions', 'wallet', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role_id, permission_id
FROM (
    SELECT seed.role_id, seed.permission_id
    FROM (VALUES
    ('landlord', 'wallet.property.view'),
    ('organization_owner', 'wallet.property.view'),
    ('organization_admin', 'wallet.property.view'),
    ('organization_owner', 'wallet.organisation.view'),
    ('organization_admin', 'wallet.organisation.view'),
    ('moving_company', 'wallet.provider.view'),
    ('individual_mover', 'wallet.provider.view'),
    ('garbage_provider', 'wallet.provider.view'),
    ('laundry_provider', 'wallet.provider.view'),
    ('financial_admin', 'wallet.admin.view'),
    ('financial_admin', 'wallet.admin.transactions.view'),
    ('super_admin', 'wallet.admin.view'),
    ('super_admin', 'wallet.admin.transactions.view')
) AS seed(role_id, permission_id)
    JOIN roles ON roles.id = seed.role_id
) AS existing_seed
ON CONFLICT (role_id, permission_id) DO NOTHING;
