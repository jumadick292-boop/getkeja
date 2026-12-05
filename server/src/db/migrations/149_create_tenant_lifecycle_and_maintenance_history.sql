-- Migration: 149_create_tenant_lifecycle_and_maintenance_history.sql
-- Description: Tenant lifecycle request layer (renewal / non-renewal / notice to
-- vacate / move-out inspection) plus property_issue comments and status history.
-- This extends the existing tenancy architecture with a *request* layer only.
-- It intentionally does NOT mutate tenancies.status: final tenancy transitions
-- remain landlord/RMS-controlled. No second tenancy state machine is introduced.

-- ============================================================================
-- Tenant lifecycle requests
-- ============================================================================

CREATE TYPE tenant_lifecycle_request_type AS ENUM (
    'renewal',
    'non_renewal',
    'notice_to_vacate',
    'move_out_inspection'
);

CREATE TYPE tenant_lifecycle_request_status AS ENUM (
    'submitted',
    'under_review',
    'approved',
    'rejected',
    'withdrawn',
    'completed'
);

CREATE TABLE IF NOT EXISTS tenant_lifecycle_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenancy_id UUID NOT NULL REFERENCES tenancies(id) ON DELETE CASCADE,
    property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    unit_id UUID REFERENCES units(id) ON DELETE SET NULL,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    request_type tenant_lifecycle_request_type NOT NULL,
    status tenant_lifecycle_request_status NOT NULL DEFAULT 'submitted',
    -- Tenant-supplied proposed dates (never auto-applied to the tenancy).
    proposed_move_out_date DATE,
    preferred_inspection_date DATE,
    message TEXT,
    -- A tenant may only submit against a tenancy they currently control.
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    -- Landlord / RMS decision (out of scope for tenant submission).
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    decision_notes TEXT,
    withdrawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_lifecycle_move_out_date
        CHECK (proposed_move_out_date IS NULL OR proposed_move_out_date >= CURRENT_DATE)
);

CREATE INDEX IF NOT EXISTS idx_tenant_lifecycle_requests_tenancy
    ON tenant_lifecycle_requests (tenancy_id);
CREATE INDEX IF NOT EXISTS idx_tenant_lifecycle_requests_tenant
    ON tenant_lifecycle_requests (tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_lifecycle_requests_type_status
    ON tenant_lifecycle_requests (request_type, status);

-- Duplicate protection: at most one *active* (submitted/under_review) request of
-- a given type per tenancy. Resubmission after a decision is permitted.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_lifecycle_requests_active
    ON tenant_lifecycle_requests (tenancy_id, request_type)
    WHERE status IN ('submitted', 'under_review');

CREATE TABLE IF NOT EXISTS tenant_lifecycle_request_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES tenant_lifecycle_requests(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    previous_status tenant_lifecycle_request_status,
    new_status tenant_lifecycle_request_status NOT NULL,
    changed_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    change_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_lifecycle_request_history_request
    ON tenant_lifecycle_request_history (request_id, created_at);

CREATE OR REPLACE FUNCTION record_tenant_lifecycle_request_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_tenant_lifecycle_request_updated_at ON tenant_lifecycle_requests;
CREATE TRIGGER trigger_tenant_lifecycle_request_updated_at
    BEFORE UPDATE ON tenant_lifecycle_requests
    FOR EACH ROW
    EXECUTE FUNCTION record_tenant_lifecycle_request_updated_at();

-- ============================================================================
-- Property issue comments (additional information / resolution feedback)
-- ============================================================================

CREATE TABLE IF NOT EXISTS property_issue_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES property_issues(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    author_role VARCHAR(30) NOT NULL,
    -- 'note' | 'additional_info' | 'resolution_confirmation' | 'reopen_request'
    comment_type VARCHAR(30) NOT NULL DEFAULT 'note',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_issue_comments_issue
    ON property_issue_comments (issue_id, created_at);

-- ============================================================================
-- Property issue status history (timeline) — populated by trigger so every
-- status change on property_issues is traceable with actor + timestamp.
-- ============================================================================

CREATE TABLE IF NOT EXISTS property_issue_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES property_issues(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL DEFAULT 'status_change',
    previous_status issue_status,
    new_status issue_status NOT NULL,
    changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    change_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_issue_status_history_issue
    ON property_issue_status_history (issue_id, created_at);

CREATE OR REPLACE FUNCTION record_property_issue_status_history()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO property_issue_status_history
            (issue_id, action, previous_status, new_status, changed_by, change_reason)
        VALUES
            (OLD.id, 'status_change', OLD.status, NEW.status, NULL,
             'Status changed via API');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_record_property_issue_status_history ON property_issues;
CREATE TRIGGER trigger_record_property_issue_status_history
    AFTER UPDATE ON property_issues
    FOR EACH ROW
    EXECUTE FUNCTION record_property_issue_status_history();