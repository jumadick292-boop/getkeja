-- Explicitly links approved utility supplier expenses to the meter periods and
-- billing runs they fund. Supplier expenses remain the accounting source of truth.

ALTER TABLE property_expenses
    ADD COLUMN IF NOT EXISTS utility_provider_id UUID
        REFERENCES utility_providers(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_property_expenses_utility_provider
    ON property_expenses (utility_provider_id, property_id)
    WHERE utility_provider_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_property_expenses_utility_bill_reference
    ON property_expenses (supplier_id, property_id, utility_provider_id, reference_number)
    WHERE utility_provider_id IS NOT NULL
      AND supplier_id IS NOT NULL
      AND reference_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS utility_supplier_bill_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id UUID NOT NULL REFERENCES property_expenses(id) ON DELETE RESTRICT,
    billing_run_id UUID NOT NULL REFERENCES utility_billing_runs(id) ON DELETE RESTRICT,
    provider_account_id UUID NOT NULL REFERENCES utility_provider_accounts(id) ON DELETE RESTRICT,
    meter_id UUID NOT NULL REFERENCES utility_meters(id) ON DELETE RESTRICT,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    allocated_amount DECIMAL(12,2) NOT NULL,
    unreconciled_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    unreconciled_reason TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reversed_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    reversed_at TIMESTAMPTZ,
    reversal_reason TEXT,
    CONSTRAINT chk_utility_supplier_bill_period CHECK (period_end >= period_start),
    CONSTRAINT chk_utility_supplier_bill_amounts CHECK (
        allocated_amount >= 0 AND unreconciled_amount >= 0
        AND allocated_amount + unreconciled_amount > 0
    ),
    CONSTRAINT chk_utility_supplier_bill_unreconciled_reason CHECK (
        (unreconciled_amount = 0 AND unreconciled_reason IS NULL)
        OR (unreconciled_amount > 0 AND NULLIF(BTRIM(unreconciled_reason), '') IS NOT NULL)
    ),
    CONSTRAINT chk_utility_supplier_bill_status CHECK (
        (status = 'active' AND reversed_by IS NULL AND reversed_at IS NULL AND reversal_reason IS NULL)
        OR (status = 'reversed' AND reversed_by IS NOT NULL AND reversed_at IS NOT NULL
            AND NULLIF(BTRIM(reversal_reason), '') IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_utility_supplier_bill_expense
    ON utility_supplier_bill_allocations (expense_id, status);
CREATE INDEX IF NOT EXISTS idx_utility_supplier_bill_property_period
    ON utility_supplier_bill_allocations (property_id, period_start, period_end);
CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_supplier_bill_meter_period_active
    ON utility_supplier_bill_allocations (meter_id, period_start, period_end)
    WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_supplier_bill_run_active
    ON utility_supplier_bill_allocations (billing_run_id)
    WHERE status = 'active';

CREATE TABLE IF NOT EXISTS utility_supplier_bill_allocation_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    allocation_id UUID NOT NULL REFERENCES utility_supplier_bill_allocations(id) ON DELETE RESTRICT,
    action VARCHAR(16) NOT NULL CHECK (action IN ('created', 'reversed')),
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reason TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_utility_supplier_bill_allocation_history
    ON utility_supplier_bill_allocation_history (allocation_id, created_at);

CREATE OR REPLACE FUNCTION validate_utility_supplier_bill_allocation()
RETURNS TRIGGER AS $$
DECLARE
    expense_row property_expenses%ROWTYPE;
    run_row utility_billing_runs%ROWTYPE;
    meter_row utility_meters%ROWTYPE;
    account_row utility_provider_accounts%ROWTYPE;
    already_allocated NUMERIC(12,2);
    posted_debits NUMERIC(12,2);
    posted_credits NUMERIC(12,2);
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.status <> 'active' OR NEW.status <> 'reversed'
           OR NEW.id IS DISTINCT FROM OLD.id
           OR NEW.expense_id IS DISTINCT FROM OLD.expense_id
           OR NEW.billing_run_id IS DISTINCT FROM OLD.billing_run_id
           OR NEW.provider_account_id IS DISTINCT FROM OLD.provider_account_id
           OR NEW.meter_id IS DISTINCT FROM OLD.meter_id
           OR NEW.property_id IS DISTINCT FROM OLD.property_id
           OR NEW.period_start IS DISTINCT FROM OLD.period_start
           OR NEW.period_end IS DISTINCT FROM OLD.period_end
           OR NEW.allocated_amount IS DISTINCT FROM OLD.allocated_amount
           OR NEW.unreconciled_amount IS DISTINCT FROM OLD.unreconciled_amount
           OR NEW.unreconciled_reason IS DISTINCT FROM OLD.unreconciled_reason
           OR NEW.created_by IS DISTINCT FROM OLD.created_by
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.reversed_by IS NULL OR NEW.reversed_at IS NULL
           OR NULLIF(BTRIM(NEW.reversal_reason), '') IS NULL THEN
            RAISE EXCEPTION 'Supplier bill allocations are immutable; only an audited reversal is allowed'
                USING ERRCODE = '23514';
        END IF;
        SELECT * INTO run_row FROM utility_billing_runs WHERE id = OLD.billing_run_id FOR UPDATE;
        IF run_row.status = 'posted' THEN
            RAISE EXCEPTION 'A supplier bill allocation for a posted utility run cannot be reversed'
                USING ERRCODE = '23514';
        END IF;
        INSERT INTO utility_supplier_bill_allocation_history
            (allocation_id, action, actor_id, reason, details)
        VALUES (OLD.id, 'reversed', NEW.reversed_by, NEW.reversal_reason,
                jsonb_build_object('allocatedAmount', OLD.allocated_amount,
                                   'unreconciledAmount', OLD.unreconciled_amount));
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Supplier bill allocations are immutable; reverse the allocation with a reason'
            USING ERRCODE = '23514';
    END IF;

    SELECT * INTO expense_row FROM property_expenses WHERE id = NEW.expense_id FOR UPDATE;
    IF NOT FOUND OR expense_row.status NOT IN ('approved', 'partially_paid', 'paid')
       OR expense_row.utility_provider_id IS NULL
       OR expense_row.supplier_id IS NULL
       OR NULLIF(BTRIM(expense_row.reference_number), '') IS NULL
       OR (expense_row.attachment_document_id IS NULL AND expense_row.receipt_document_url IS NULL) THEN
        RAISE EXCEPTION 'Utility supplier bill requires an approved evidenced expense, supplier, provider, and invoice reference'
            USING ERRCODE = '23514';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.meter_id::text, 0));
    IF EXISTS (
        SELECT 1 FROM utility_supplier_bill_allocations a
         WHERE a.meter_id = NEW.meter_id
           AND a.status = 'active'
           AND a.period_start <= NEW.period_end
           AND a.period_end >= NEW.period_start
    ) THEN
        RAISE EXCEPTION 'A supplier bill is already allocated to an overlapping period for this meter'
            USING ERRCODE = '23505';
    END IF;

    SELECT * INTO run_row FROM utility_billing_runs WHERE id = NEW.billing_run_id FOR UPDATE;
    SELECT * INTO meter_row FROM utility_meters WHERE id = NEW.meter_id FOR SHARE;
    SELECT * INTO account_row FROM utility_provider_accounts WHERE id = NEW.provider_account_id FOR SHARE;
    IF run_row.id IS NULL OR meter_row.id IS NULL OR account_row.id IS NULL
       OR run_row.status <> 'held'
       OR run_row.meter_id <> NEW.meter_id
       OR run_row.property_id <> NEW.property_id
       OR run_row.period_start <> NEW.period_start
       OR run_row.period_end <> NEW.period_end
       OR meter_row.property_id <> NEW.property_id
       OR meter_row.provider_account_id <> NEW.provider_account_id
       OR account_row.provider_id <> expense_row.utility_provider_id
       OR account_row.property_id <> NEW.property_id
       OR account_row.utility_type <> meter_row.utility_type
       OR account_row.status <> 'active'
       OR expense_row.utility_provider_id <> account_row.provider_id
       OR expense_row.property_id <> NEW.property_id
       OR expense_row.currency <> run_row.currency THEN
        RAISE EXCEPTION 'Supplier bill, provider account, meter, property, currency, and held period must match'
            USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(je.debit), 0), COALESCE(SUM(je.credit), 0)
      INTO posted_debits, posted_credits
      FROM journal_entries j
      JOIN journal_entry_lines je ON je.journal_entry_id = j.id
     WHERE j.source_type = 'expense'
       AND j.source_event_id = 'expense:' || expense_row.id::text;
    IF NOT EXISTS (
        SELECT 1 FROM journal_entries
         WHERE source_type = 'expense'
           AND source_event_id = 'expense:' || expense_row.id::text
    ) OR posted_debits <> expense_row.amount OR posted_credits <> expense_row.amount THEN
        RAISE EXCEPTION 'Approved utility expense must have a balanced posted payable journal'
            USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(allocated_amount + unreconciled_amount), 0)
      INTO already_allocated
      FROM utility_supplier_bill_allocations
     WHERE expense_id = NEW.expense_id AND status = 'active';
    IF already_allocated + NEW.allocated_amount + NEW.unreconciled_amount > expense_row.amount THEN
        RAISE EXCEPTION 'Supplier bill allocations cannot exceed the approved expense amount'
            USING ERRCODE = '23514';
    END IF;

    INSERT INTO utility_supplier_bill_allocation_history
        (allocation_id, action, actor_id, details)
    VALUES (NEW.id, 'created', NEW.created_by,
            jsonb_build_object('expenseId', NEW.expense_id,
                               'billingRunId', NEW.billing_run_id,
                               'allocatedAmount', NEW.allocated_amount,
                               'unreconciledAmount', NEW.unreconciled_amount));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_validate_utility_supplier_bill_allocation
    ON utility_supplier_bill_allocations;
CREATE TRIGGER trigger_validate_utility_supplier_bill_allocation
    BEFORE INSERT OR UPDATE OR DELETE ON utility_supplier_bill_allocations
    FOR EACH ROW EXECUTE FUNCTION validate_utility_supplier_bill_allocation();
