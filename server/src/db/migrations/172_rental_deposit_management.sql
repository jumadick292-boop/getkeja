-- Deposit deductions and manually evidenced settlement records.
-- These tables do not represent escrow or a provider refund capability.

CREATE TABLE deposit_deductions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deposit_id UUID NOT NULL REFERENCES tenant_deposits(id) ON DELETE CASCADE,
  amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL,
  reason VARCHAR(300) NOT NULL CHECK (length(trim(reason)) > 0),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  evidence_reference TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'approved', 'disputed', 'rejected', 'applied')),
  idempotency_key VARCHAR(255) NOT NULL,
  tenant_response TEXT,
  responded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_deposit_deduction_idempotency UNIQUE (deposit_id, idempotency_key)
);

CREATE INDEX idx_deposit_deductions_deposit_status
  ON deposit_deductions (deposit_id, status, created_at DESC);

CREATE TABLE deposit_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deposit_id UUID NOT NULL REFERENCES tenant_deposits(id) ON DELETE CASCADE,
  amount DECIMAL(12, 2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  method VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (method = 'manual'),
  evidence_reference TEXT,
  provider_transaction_reference VARCHAR(255),
  idempotency_key VARCHAR(255) NOT NULL,
  failure_reason TEXT,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  evidence_submitted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  evidence_submitted_at TIMESTAMPTZ,
  confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_deposit_settlement_idempotency UNIQUE (deposit_id, idempotency_key)
);

CREATE UNIQUE INDEX uq_deposit_settlement_active
  ON deposit_settlements (deposit_id)
  WHERE status IN ('pending', 'processing');
CREATE INDEX idx_deposit_settlements_deposit_status
  ON deposit_settlements (deposit_id, status, created_at DESC);

CREATE TABLE deposit_eligibility_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deposit_id UUID NOT NULL REFERENCES tenant_deposits(id) ON DELETE CASCADE,
  eligible BOOLEAN NOT NULL,
  reason TEXT NOT NULL,
  tenancy_status VARCHAR(30),
  outstanding_rent DECIMAL(12, 2) NOT NULL DEFAULT 0,
  inspection_id UUID,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deposit_eligibility_deposit_created
  ON deposit_eligibility_checks (deposit_id, created_at DESC);

CREATE TABLE deposit_workflow_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deposit_id UUID NOT NULL REFERENCES tenant_deposits(id) ON DELETE CASCADE,
  entity_type VARCHAR(20) NOT NULL
    CHECK (entity_type IN ('deposit', 'deduction', 'settlement')),
  entity_id UUID NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deposit_workflow_events_deposit_created
  ON deposit_workflow_events (deposit_id, created_at DESC);

INSERT INTO ledger_accounts (code, name, account_type, currency) VALUES
  ('DEPOSIT_DED_CLEARING', 'Rental Deposit Deduction Clearing', 'liability', 'KES')
ON CONFLICT (code) DO NOTHING;
