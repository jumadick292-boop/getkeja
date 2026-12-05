-- Migration: 140_expense_schedule_occurrence_unique.sql
-- Task 14.5.2 — guarantee idempotency of recurring expense generation at the
--   database level (not solely via application checks). A generated expense is
--   tagged with reference_number = 'schedule:<scheduleId>:<periodDate>' and
--   recurrence_schedule_id. This unique partial index makes a second generation
--   of the same schedule occurrence impossible even under concurrent workers,
--   duplicate job delivery, or a retry after a partial failure.
--   Additive only. No change to the accounting model.

CREATE UNIQUE INDEX IF NOT EXISTS uq_property_expenses_schedule_occurrence
    ON property_expenses (recurrence_schedule_id, reference_number)
    WHERE recurrence_schedule_id IS NOT NULL;