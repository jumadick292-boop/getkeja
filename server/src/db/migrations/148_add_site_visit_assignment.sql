-- Migration: 148_add_site_visit_assignment
-- Description: Add assigned_to_user_id to site_visits so individual viewing
-- appointments can be explicitly assigned to an agent or authorized caretaker,
-- with assignment audit history via site_visit_history.

ALTER TABLE site_visits
  ADD COLUMN IF NOT EXISTS assigned_to_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_site_visits_assigned_to_user ON site_visits (assigned_to_user_id);
