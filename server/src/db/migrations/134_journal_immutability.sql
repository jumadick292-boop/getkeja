-- Migration: 134_journal_immutability.sql
-- Description: Enforce append-only double-entry journal at the database level
--              (Task 14.2.2). Posted journal entries and their lines may not be
--              silently edited or deleted; corrections must be new reversal or
--              adjustment entries. Additive only.
--
-- Row-level BEFORE UPDATE/DELETE triggers block mutation of existing rows.
-- TRUNCATE is not blocked (it bypasses row triggers) so test/runtime teardown
-- that intentionally resets the ledger still works.

CREATE OR REPLACE FUNCTION reject_journal_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'journal entries are append-only; post a reversal or adjustment instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_entries_immutable ON journal_entries;
CREATE TRIGGER trg_journal_entries_immutable
    BEFORE UPDATE OR DELETE ON journal_entries
    FOR EACH ROW EXECUTE FUNCTION reject_journal_mutation();

DROP TRIGGER IF EXISTS trg_journal_entry_lines_immutable ON journal_entry_lines;
CREATE TRIGGER trg_journal_entry_lines_immutable
    BEFORE UPDATE OR DELETE ON journal_entry_lines
    FOR EACH ROW EXECUTE FUNCTION reject_journal_mutation();