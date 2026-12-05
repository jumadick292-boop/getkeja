INSERT INTO ledger_accounts (code, name, account_type, currency, is_system)
VALUES ('UTILITY_CREDITS', 'Utility Customer Credits', 'liability', 'KES', TRUE)
ON CONFLICT (code) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM ledger_accounts
         WHERE code = 'UTILITY_CREDITS' AND account_type = 'liability'
    ) THEN
        RAISE EXCEPTION 'UTILITY_CREDITS exists with a non-liability account type';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS utility_billing_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_run_id UUID NOT NULL REFERENCES utility_billing_runs(id) ON DELETE RESTRICT,
    corrected_run_id UUID NOT NULL REFERENCES utility_billing_runs(id) ON DELETE RESTRICT,
    corrected_reading_id UUID NOT NULL UNIQUE REFERENCES meter_readings(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    original_consumption DECIMAL(18,6) NOT NULL,
    corrected_consumption DECIMAL(18,6) NOT NULL,
    currency CHAR(3) NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_utility_billing_adjustment_consumption CHECK (
        original_consumption >= 0 AND corrected_consumption >= 0
    ),
    CONSTRAINT chk_utility_billing_adjustment_runs CHECK (original_run_id <> corrected_run_id)
);

CREATE TABLE IF NOT EXISTS utility_billing_adjustment_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adjustment_id UUID NOT NULL REFERENCES utility_billing_adjustments(id) ON DELETE RESTRICT,
    original_allocation_id UUID NOT NULL REFERENCES utility_billing_allocations(id) ON DELETE RESTRICT,
    original_invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    tenancy_id UUID NOT NULL REFERENCES tenancies(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
    adjustment_type VARCHAR(8) NOT NULL CHECK (adjustment_type IN ('debit', 'credit')),
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    debit_invoice_id UUID REFERENCES invoices(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_utility_adjustment_original_allocation UNIQUE (adjustment_id, original_allocation_id),
    CONSTRAINT chk_utility_adjustment_line_debit CHECK (
        (adjustment_type = 'debit' AND debit_invoice_id IS NOT NULL)
        OR (adjustment_type = 'credit' AND debit_invoice_id IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS utility_customer_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adjustment_line_id UUID NOT NULL UNIQUE REFERENCES utility_billing_adjustment_lines(id) ON DELETE RESTRICT,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    currency CHAR(3) NOT NULL,
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS utility_credit_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credit_id UUID NOT NULL REFERENCES utility_customer_credits(id) ON DELETE RESTRICT,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    applied_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_utility_credit_application_invoice UNIQUE (credit_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_utility_adjustments_property_created
    ON utility_billing_adjustments (property_id, created_at);
CREATE INDEX IF NOT EXISTS idx_utility_adjustment_lines_invoice
    ON utility_billing_adjustment_lines (original_invoice_id, created_at);
CREATE INDEX IF NOT EXISTS idx_utility_customer_credits_tenant
    ON utility_customer_credits (tenant_id, property_id, currency, created_at);
CREATE INDEX IF NOT EXISTS idx_utility_credit_applications_invoice
    ON utility_credit_applications (invoice_id, created_at);

CREATE OR REPLACE FUNCTION guard_utility_credit_application()
RETURNS TRIGGER AS $$
DECLARE
    credit_row utility_customer_credits%ROWTYPE;
    invoice_row invoices%ROWTYPE;
    previously_applied NUMERIC(12,2);
BEGIN
    SELECT * INTO credit_row
      FROM utility_customer_credits
     WHERE id = NEW.credit_id
     FOR UPDATE;
    SELECT * INTO invoice_row
      FROM invoices
     WHERE id = NEW.invoice_id
     FOR UPDATE;

    IF credit_row.id IS NULL OR invoice_row.id IS NULL
       OR invoice_row.source <> 'utility'
       OR invoice_row.tenant_id <> credit_row.tenant_id
       OR invoice_row.property_id <> credit_row.property_id
       OR invoice_row.currency <> credit_row.currency
       OR invoice_row.status IN ('cancelled', 'void', 'refunded') THEN
        RAISE EXCEPTION 'Utility credits may only be applied to an eligible utility invoice for the same tenant, property, and currency'
            USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(amount), 0) INTO previously_applied
      FROM utility_credit_applications
     WHERE credit_id = NEW.credit_id;
    IF NEW.amount > credit_row.amount - previously_applied
       OR NEW.amount > invoice_row.amount_outstanding THEN
        RAISE EXCEPTION 'Utility credit application exceeds available credit or invoice balance'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION apply_utility_credit_to_invoice()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE invoices
       SET amount_outstanding = amount_outstanding - NEW.amount,
           status = CASE
             WHEN amount_outstanding - NEW.amount <= 0 THEN 'paid'::invoice_status
             WHEN amount_paid > 0 THEN 'partially_paid'::invoice_status
             WHEN status = 'overdue' THEN 'overdue'::invoice_status
             ELSE 'issued'::invoice_status
           END,
           updated_at = NOW()
     WHERE id = NEW.invoice_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_guard_utility_credit_application ON utility_credit_applications;
CREATE TRIGGER trigger_guard_utility_credit_application
    BEFORE INSERT ON utility_credit_applications
    FOR EACH ROW EXECUTE FUNCTION guard_utility_credit_application();

DROP TRIGGER IF EXISTS trigger_apply_utility_credit_to_invoice ON utility_credit_applications;
CREATE TRIGGER trigger_apply_utility_credit_to_invoice
    AFTER INSERT ON utility_credit_applications
    FOR EACH ROW EXECUTE FUNCTION apply_utility_credit_to_invoice();

CREATE OR REPLACE FUNCTION prevent_utility_adjustment_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Posted utility adjustment records are append-only'
        USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_utility_billing_adjustment_immutable ON utility_billing_adjustments;
CREATE TRIGGER trigger_utility_billing_adjustment_immutable
    BEFORE UPDATE OR DELETE ON utility_billing_adjustments
    FOR EACH ROW EXECUTE FUNCTION prevent_utility_adjustment_mutation();

DROP TRIGGER IF EXISTS trigger_utility_billing_adjustment_line_immutable ON utility_billing_adjustment_lines;
CREATE TRIGGER trigger_utility_billing_adjustment_line_immutable
    BEFORE UPDATE OR DELETE ON utility_billing_adjustment_lines
    FOR EACH ROW EXECUTE FUNCTION prevent_utility_adjustment_mutation();

DROP TRIGGER IF EXISTS trigger_utility_customer_credit_immutable ON utility_customer_credits;
CREATE TRIGGER trigger_utility_customer_credit_immutable
    BEFORE UPDATE OR DELETE ON utility_customer_credits
    FOR EACH ROW EXECUTE FUNCTION prevent_utility_adjustment_mutation();

DROP TRIGGER IF EXISTS trigger_utility_credit_application_immutable ON utility_credit_applications;
CREATE TRIGGER trigger_utility_credit_application_immutable
    BEFORE UPDATE OR DELETE ON utility_credit_applications
    FOR EACH ROW EXECUTE FUNCTION prevent_utility_adjustment_mutation();
