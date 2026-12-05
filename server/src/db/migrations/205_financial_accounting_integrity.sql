-- Migration: 205_financial_accounting_integrity
-- Description: Enforce balanced journal entries and deduplicate provider reversal references.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM journal_entries je
      LEFT JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
     GROUP BY je.id
    HAVING COUNT(jel.id) = 0
        OR COALESCE(SUM(jel.debit), 0) <> COALESCE(SUM(jel.credit), 0)
        OR COUNT(*) FILTER (WHERE jel.currency IS DISTINCT FROM je.currency) > 0
  ) THEN
    RAISE EXCEPTION 'Existing journal entries contain missing, unbalanced, or mixed-currency lines';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION enforce_journal_entry_balance()
RETURNS TRIGGER AS $$
DECLARE
  target_entry_id UUID;
  entry_currency CHAR(3);
  line_count BIGINT;
  debit_total NUMERIC;
  credit_total NUMERIC;
  mismatched_currency_count BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    target_entry_id := NEW.id;
  ELSE
    target_entry_id := NEW.journal_entry_id;
  END IF;

  SELECT currency
    INTO entry_currency
    FROM journal_entries
   WHERE id = target_entry_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COUNT(*),
         COALESCE(SUM(debit), 0),
         COALESCE(SUM(credit), 0),
         COUNT(*) FILTER (WHERE currency IS DISTINCT FROM entry_currency)
    INTO line_count, debit_total, credit_total, mismatched_currency_count
    FROM journal_entry_lines
   WHERE journal_entry_id = target_entry_id;

  IF line_count = 0
     OR debit_total <> credit_total
     OR mismatched_currency_count <> 0 THEN
    RAISE EXCEPTION
      'Journal entry % must have non-empty, balanced lines in its declared currency',
      target_entry_id;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_journal_entries_balanced
  AFTER INSERT ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION enforce_journal_entry_balance();

CREATE CONSTRAINT TRIGGER trg_journal_entry_lines_balanced
  AFTER INSERT ON journal_entry_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION enforce_journal_entry_balance();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM payment_reversals
     WHERE provider_reversal_id IS NOT NULL
     GROUP BY payment_transaction_id, provider_reversal_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate provider reversal references exist for a payment';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_reversals_provider_reference
  ON payment_reversals (payment_transaction_id, provider_reversal_id)
  WHERE provider_reversal_id IS NOT NULL;
