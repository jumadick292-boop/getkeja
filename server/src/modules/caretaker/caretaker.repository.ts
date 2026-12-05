// Caretaker operations repository (Task 14.10). Read-only, scoped by caretaker assignments.
import { pool } from '../../db/pool.js';

export interface Summary {
  assignedProperties: number;
  openMaintenance: number;
  completedMaintenance: number;
  meterReadingsPending: number;
}

export async function assignedPropertyIds(userId: string): Promise<string[]> {
  const r = await pool.query<{ property_id: string }>(
    `SELECT property_id FROM property_assignments
     WHERE user_id=$1 AND assignment_type='caretaker' AND status='active'
       AND (effective_from IS NULL OR effective_from <= NOW())
       AND (effective_to IS NULL OR effective_to > NOW())`,
    [userId],
  );
  return r.rows.map(x => x.property_id);
}

export async function getSummary(userId: string, propertyIds: string[]): Promise<Summary> {
  if (propertyIds.length === 0) {
    return { assignedProperties: 0, openMaintenance: 0, completedMaintenance: 0, meterReadingsPending: 0 };
  }
  const r = await pool.query<Summary>(
    `SELECT
       (SELECT COUNT(*)::int FROM properties WHERE id = ANY($2::uuid[])) AS "assignedProperties",
       (SELECT COUNT(*)::int FROM maintenance_requests
          WHERE property_id = ANY($2::uuid[]) AND assigned_to_user_id = $1
            AND completed_at IS NULL AND status NOT IN ('resolved','closed','rejected','cancelled')) AS "openMaintenance",
       (SELECT COUNT(*)::int FROM maintenance_requests
          WHERE property_id = ANY($2::uuid[]) AND assigned_to_user_id = $1
            AND completed_at IS NOT NULL) AS "completedMaintenance",
       (SELECT COUNT(*)::int FROM meter_readings mr
          JOIN utility_meters m ON m.id = mr.meter_id
          WHERE m.property_id = ANY($2::uuid[]) AND mr.status='submitted') AS "meterReadingsPending"`,
    [userId, propertyIds],
  );
  return r.rows[0]!;
}

export interface PropertyRow { id: string; title: string; status: string; }
export async function listProperties(propertyIds: string[]): Promise<PropertyRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<PropertyRow>(
    `SELECT id, title, status FROM properties WHERE id = ANY($1::uuid[]) ORDER BY title`,
    [propertyIds],
  );
  return r.rows;
}

export interface MaintenanceRow { id: string; propertyId: string; status: string; maintenanceType: string; scheduledDate: string | null; }
export async function listMaintenance(userId: string, propertyIds: string[]): Promise<MaintenanceRow[]> {
  const r = await pool.query<MaintenanceRow>(
    `SELECT id, property_id AS "propertyId", status, maintenance_type AS "maintenanceType", scheduled_date AS "scheduledDate"
     FROM maintenance_requests
     WHERE property_id = ANY($1::uuid[]) AND assigned_to_user_id = $2
     ORDER BY created_at DESC LIMIT 100`,
    [propertyIds, userId],
  );
  return r.rows;
}

export interface MaintenanceDetailRow extends MaintenanceRow {
  description: string;
  unitId: string | null;
  issueId: string;
  resolutionNotes: string | null;
  assignedToUserId: string | null;
  assignedAt: string | null;
}

export async function findMaintenanceForCaretaker(
  maintenanceRequestId: string,
  caretakerId: string,
  propertyIds: string[],
): Promise<MaintenanceDetailRow | null> {
  const r = await pool.query<MaintenanceDetailRow>(
    `SELECT mr.id, mr.property_id AS "propertyId", mr.status, mr.maintenance_type AS "maintenanceType",
            mr.scheduled_date AS "scheduledDate", mr.description, mr.unit_id AS "unitId",
            mr.issue_id AS "issueId", mr.resolution_notes AS "resolutionNotes",
            mr.assigned_to_user_id AS "assignedToUserId",
            ma.assigned_at AS "assignedAt"
     FROM maintenance_requests mr
     LEFT JOIN LATERAL (
       SELECT assigned_at FROM maintenance_assignments
       WHERE maintenance_request_id = mr.id AND revoked_at IS NULL
       ORDER BY assigned_at DESC LIMIT 1
     ) ma ON TRUE
     WHERE mr.id = $1
       AND mr.property_id = ANY($2::uuid[])
       AND mr.assigned_to_user_id = $3
     LIMIT 1`,
    [maintenanceRequestId, propertyIds, caretakerId],
  );
  return r.rows[0] ?? null;
}

export async function updateMaintenanceForCaretaker(
  maintenanceRequestId: string,
  caretakerId: string,
  status: string,
  resolutionNotes: string | null,
): Promise<MaintenanceDetailRow | null> {
  const fields = [
    'status = $1',
    'updated_by = $2',
    'updated_at = NOW()',
  ];
  const values: unknown[] = [status, caretakerId];
  if (resolutionNotes !== null) {
    fields.push('resolution_notes = $3');
    values.push(resolutionNotes);
  }
  values.push(maintenanceRequestId);
  const r = await pool.query<MaintenanceDetailRow>(
    `UPDATE maintenance_requests SET ${fields.join(', ')}
     WHERE id = $${values.length}
       AND assigned_to_user_id = $2
     RETURNING id, property_id AS "propertyId", status,
       maintenance_type AS "maintenanceType", scheduled_date AS "scheduledDate",
       description, unit_id AS "unitId", issue_id AS "issueId",
       resolution_notes AS "resolutionNotes",
       assigned_to_user_id AS "assignedToUserId", updated_at AS "assignedAt"`,
    values,
  );
  if (r.rows[0]) {
    await pool.query(
      `UPDATE property_issues pi
       SET status = $1::issue_status, updated_at = NOW(),
           resolution_notes = CASE WHEN $2::text IS NULL THEN pi.resolution_notes ELSE $2::text END,
           resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE pi.resolved_at END
       FROM maintenance_requests mr
       WHERE mr.id = $3 AND mr.issue_id = pi.id`,
      [status, resolutionNotes, maintenanceRequestId],
    );
  }
  return r.rows[0] ?? null;
}

export interface ReadingRow { id: string; meterId: string; propertyId: string; readingValue: string; readingUnit: string; status: string; readingAt: string; }
export async function listPendingReadings(propertyIds: string[]): Promise<ReadingRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ReadingRow>(
    `SELECT mr.id, mr.meter_id AS "meterId", mr.property_id AS "propertyId", mr.reading_value::text AS "readingValue",
            mr.reading_unit AS "readingUnit", mr.status, mr.reading_at AS "readingAt"
     FROM meter_readings mr JOIN utility_meters m ON m.id = mr.meter_id
     WHERE m.property_id = ANY($1::uuid[]) AND mr.status='submitted'
     ORDER BY mr.reading_at DESC LIMIT 100`,
    [propertyIds],
  );
  return r.rows;
}

export interface CaretakerProfile { id: string; profileCategory: string; verificationStatus: string; completionPercentage: number; }
export async function getProfile(userId: string): Promise<CaretakerProfile | null> {
  const r = await pool.query<CaretakerProfile>(
    `SELECT id, profile_category AS "profileCategory", verification_status AS "verificationStatus", completion_percentage AS "completionPercentage"
     FROM specialized_profiles WHERE user_id=$1 AND profile_category='caretaker' ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return r.rows[0] ?? null;
}

export interface CaretakerAssignedViewing {
  id: string;
  propertyId: string;
  unitId: string | null;
  visitorName: string | null;
  visitorPhone: string | null;
  visitorEmail: string | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  status: string;
  outcome: string | null;
  assignedToUserId: string | null;
  createdAt: string | null;
}
export async function listAssignedViewings(userId: string): Promise<CaretakerAssignedViewing[]> {
  const r = await pool.query<CaretakerAssignedViewing>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId",
            visitor_name AS "visitorName", visitor_phone AS "visitorPhone",
            visitor_email AS "visitorEmail", scheduled_at AS "scheduledAt",
            duration_minutes AS "durationMinutes", status,
            outcome, assigned_to_user_id AS "assignedToUserId",
            created_at AS "createdAt"
     FROM site_visits
     WHERE assigned_to_user_id = $1
     ORDER BY created_at DESC LIMIT 100`,
    [userId],
  );
  return r.rows;
}

export interface CaretakerViewingDetail {
  id: string;
  propertyId: string;
  unitId: string | null;
  visitorName: string | null;
  visitorPhone: string | null;
  visitorEmail: string | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  status: string;
  outcome: string | null;
  hostNotes: string | null;
  visitorNotes: string | null;
  assignedToUserId: string | null;
  createdAt: string | null;
}
export async function findViewingByIdForCaretaker(visitId: string): Promise<CaretakerViewingDetail | null> {
  const r = await pool.query<CaretakerViewingDetail>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId",
            visitor_name AS "visitorName", visitor_phone AS "visitorPhone",
            visitor_email AS "visitorEmail", scheduled_at AS "scheduledAt",
            duration_minutes AS "durationMinutes", status,
            outcome, host_notes AS "hostNotes", visitor_notes AS "visitorNotes",
            assigned_to_user_id AS "assignedToUserId",
            created_at AS "createdAt"
     FROM site_visits WHERE id = $1`,
    [visitId],
  );
  return r.rows[0] ?? null;
}

export async function recordViewingCoordination(
  visitId: string,
  caretakerId: string,
  data: {
    attended: boolean;
    coordinationOutcome: string | null;
    notes: string | null;
  },
) {
  const fields: string[] = ['status = $1', 'updated_by = $2', 'updated_at = NOW()'];
  const values: unknown[] = [data.attended ? 'completed' : 'no_show', caretakerId];
  let index = 3;
  if (data.coordinationOutcome !== undefined) {
    fields.push(`outcome = $${index++}`);
    values.push(data.coordinationOutcome);
  }
  if (data.notes !== undefined) {
    fields.push(`host_notes = $${index++}`);
    values.push(data.notes);
  }
  values.push(visitId);
  const r = await pool.query(
    `UPDATE site_visits SET ${fields.join(', ')} WHERE id = $${index} RETURNING id, status, outcome, host_notes AS "hostNotes", updated_by AS "updatedBy", updated_at AS "updatedAt"`,
    values,
  );
  return r.rows[0];
}