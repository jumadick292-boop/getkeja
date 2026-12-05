ALTER TABLE marketplace_operations_handoffs
    DROP CONSTRAINT IF EXISTS marketplace_operations_handoffs_status_check;

ALTER TABLE marketplace_operations_handoffs
    ADD CONSTRAINT marketplace_operations_handoffs_status_check
    CHECK (status IN ('pending', 'processing', 'failed', 'completed', 'permanent_failure'));
