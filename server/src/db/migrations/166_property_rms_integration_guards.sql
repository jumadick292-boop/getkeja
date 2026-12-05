-- Migration: 166_property_rms_integration_guards
-- Description: Task 15.8 property-to-RMS integration hardening.
--   1. Database-level guarantee that a unit can have at most ONE active tenancy.
--      The application-level onboarding flow already serialises on the unit row
--      (SELECT ... FOR UPDATE) and checks for a competing active tenancy, but a
--      partial unique index is the authoritative backstop against any other
--      insert path (direct SQL, future services, manual ops) creating a second
--      concurrent active tenancy on the same rentable unit.
--   2. Audit trigger that records tenancy lifecycle changes into tenancy_history.
--      The tenancy_history table (044) existed but was never written to; this
--      trigger makes status/rent/date/management changes auditable without any
--      application code change. The onboarding INSERT is recorded as 'created'.

-- 1. One active tenancy per unit (RMS is the canonical rentable record).
CREATE UNIQUE INDEX IF NOT EXISTS uq_tenancies_active_unit
    ON tenancies (unit_id)
    WHERE status = 'active';

-- 2. Tenancy audit trail.
CREATE OR REPLACE FUNCTION record_tenancy_history()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO tenancy_history
            (tenancy_id, action, previous_status, new_status,
             new_rent_amount, new_end_date,
             new_managed_by_user_id, new_managed_by_organisation_id, changed_by)
        VALUES
            (NEW.id, 'created', NULL, NEW.status,
             NEW.rent_amount, NEW.end_date,
             NEW.managed_by_user_id, NEW.managed_by_organisation_id, NEW.created_by);
        RETURN NEW;
    END IF;

    -- UPDATE: only record when a tracked field actually changed.
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.rent_amount IS DISTINCT FROM OLD.rent_amount
       OR NEW.end_date IS DISTINCT FROM OLD.end_date
       OR NEW.managed_by_user_id IS DISTINCT FROM OLD.managed_by_user_id
       OR NEW.managed_by_organisation_id IS DISTINCT FROM OLD.managed_by_organisation_id THEN
        INSERT INTO tenancy_history
            (tenancy_id, action, previous_status, previous_rent_amount, previous_end_date,
             previous_managed_by_user_id, previous_managed_by_organisation_id,
             new_status, new_rent_amount, new_end_date,
             new_managed_by_user_id, new_managed_by_organisation_id, changed_by)
        VALUES
            (NEW.id,
             CASE WHEN NEW.status IS DISTINCT FROM OLD.status THEN 'status_changed' ELSE 'updated' END,
             OLD.status, OLD.rent_amount, OLD.end_date,
             OLD.managed_by_user_id, OLD.managed_by_organisation_id,
             NEW.status, NEW.rent_amount, NEW.end_date,
             NEW.managed_by_user_id, NEW.managed_by_organisation_id,
             COALESCE(NEW.updated_by, NEW.created_by));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_record_tenancy_history ON tenancies;
CREATE TRIGGER trigger_record_tenancy_history
    AFTER INSERT OR UPDATE ON tenancies
    FOR EACH ROW
    EXECUTE FUNCTION record_tenancy_history();