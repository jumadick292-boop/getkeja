-- Migration: 141_create_financial_statements.sql
-- Task 14.6 Landlord Statements & Financial Reporting.
--   Additive only. Statements are DERIVED from authoritative records
--   (invoices, verified payments, allocations, ledger, expenses, arrears) and
--   stored as immutable, versioned snapshots for reproducibility. No second
--   ledger, no duplicate invoice/payment/expense tables.

CREATE TABLE IF NOT EXISTS financial_statements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference VARCHAR(64) NOT NULL UNIQUE,
    scope VARCHAR(16) NOT NULL,                 -- property | portfolio
    property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
    property_ids UUID[] NOT NULL DEFAULT '{}',  -- resolved membership at generation
    organisation_id UUID REFERENCES organisations(id) ON DELETE SET NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,                    -- exclusive
    currencies JSONB NOT NULL DEFAULT '[]'::jsonb,
    snapshot JSONB NOT NULL,                     -- full computed statement (immutable)
    reconciliation_status VARCHAR(16) NOT NULL DEFAULT 'balanced', -- balanced | differences
    status VARCHAR(16) NOT NULL DEFAULT 'issued',-- issued | superseded | void
    version INTEGER NOT NULL DEFAULT 1,
    supersedes_id UUID REFERENCES financial_statements(id) ON DELETE SET NULL,
    correction_reason TEXT,
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_statement_scope CHECK (scope IN ('property','portfolio')),
    CONSTRAINT chk_statement_status CHECK (status IN ('issued','superseded','void')),
    CONSTRAINT chk_statement_period CHECK (period_end > period_start)
);
CREATE INDEX IF NOT EXISTS idx_financial_statements_property ON financial_statements (property_id);
CREATE INDEX IF NOT EXISTS idx_financial_statements_status ON financial_statements (status);
CREATE INDEX IF NOT EXISTS idx_financial_statements_generated_by ON financial_statements (generated_by);
CREATE INDEX IF NOT EXISTS idx_financial_statements_supersedes ON financial_statements (supersedes_id);

-- Rendered export artifacts (CSV text / PDF base64). Reproducible per version.
CREATE TABLE IF NOT EXISTS financial_statement_exports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    statement_id UUID NOT NULL REFERENCES financial_statements(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    format VARCHAR(8) NOT NULL,                  -- pdf | csv
    mime VARCHAR(64) NOT NULL,
    content TEXT NOT NULL,                        -- CSV text, or base64 for PDF
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_statement_export_format CHECK (format IN ('pdf','csv'))
);
CREATE INDEX IF NOT EXISTS idx_financial_statement_exports_stmt ON financial_statement_exports (statement_id, version);

-- Access / generation audit trail (append-only).
CREATE TABLE IF NOT EXISTS financial_statement_access (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    statement_id UUID REFERENCES financial_statements(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(32) NOT NULL,                 -- generate | view | export | reissue
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_financial_statement_access_stmt ON financial_statement_access (statement_id);