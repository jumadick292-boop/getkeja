CREATE OR REPLACE FUNCTION validate_utility_supplier_provider_period()
RETURNS TRIGGER AS $$
DECLARE
    meter_row utility_meters%ROWTYPE;
    account_row utility_provider_accounts%ROWTYPE;
    provider_status VARCHAR(16);
    provider_type VARCHAR(40);
BEGIN
    SELECT * INTO meter_row FROM utility_meters WHERE id = NEW.meter_id;
    SELECT * INTO account_row FROM utility_provider_accounts WHERE id = NEW.provider_account_id;
    SELECT status, utility_type INTO provider_status, provider_type
      FROM utility_providers WHERE id = account_row.provider_id;

    IF meter_row.id IS NULL OR account_row.id IS NULL
       OR provider_status IS DISTINCT FROM 'active'
       OR account_row.status <> 'active'
       OR account_row.effective_start > NEW.period_start
       OR (account_row.effective_end IS NOT NULL AND account_row.effective_end < NEW.period_end)
       OR account_row.utility_type <> meter_row.utility_type
       OR provider_type <> meter_row.utility_type THEN
        RAISE EXCEPTION 'The active provider account must cover the complete meter billing period'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_validate_utility_supplier_provider_period
    ON utility_supplier_bill_allocations;
CREATE TRIGGER trigger_validate_utility_supplier_provider_period
    BEFORE INSERT ON utility_supplier_bill_allocations
    FOR EACH ROW EXECUTE FUNCTION validate_utility_supplier_provider_period();
