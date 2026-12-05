-- Migration: 135_journal_posted_by_no_cascade.sql
-- Description: The append-only journal (migration 134) blocks UPDATE/DELETE on
--              journal_entries. A user delete that triggers ON DELETE SET NULL on
--              journal_entries.posted_by would be blocked by that guard. The
--              posted_by column is an informational audit field, so drop the FK
--              (no cascade) to keep the journal immutable while allowing user
--              deletion. Additive; no data loss.

ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_posted_by_fkey;