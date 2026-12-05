-- Migration: 142_financial_statements_active_scope_unique.sql
-- Task 14.6.1 — guarantee at most ONE issued statement per (scope membership,
--   period) at the database level. Combined with a transaction-scoped advisory
--   lock in the service, concurrent initial generation / reissue cannot create
--   conflicting active versions or duplicate/skipped version numbers.
--   Additive only; no change to the accounting model or snapshots.

CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_statements_active_scope
    ON financial_statements (property_ids, period_start, period_end)
    WHERE status = 'issued';