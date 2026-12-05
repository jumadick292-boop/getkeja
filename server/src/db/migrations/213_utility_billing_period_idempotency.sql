-- A corrected reading must not create a second charge for an already-posted meter period.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
          FROM utility_billing_runs
         WHERE status = 'posted'
         GROUP BY meter_id, period_start, period_end
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Duplicate posted utility billing periods require reconciliation before migration 213';
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_utility_billing_run_meter_period_posted
    ON utility_billing_runs (meter_id, period_start, period_end)
    WHERE status = 'posted';
