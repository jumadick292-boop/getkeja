// Moving & relocation operations repository (Task 13.6).
// All writes accept the caller's PoolClient so job change + history + outbox
// share one transaction. Reads are scoped by the service layer.
import { pool } from '../../db/pool.js';
import type { PoolClient } from 'pg';
import type {
  MovingJob,
  MovingJobAmendment,
  MovingJobAssessment,
  MovingJobAssignment,
  MovingJobAttachment,
  MovingJobDetail,
  MovingJobHistoryEntry,
  MovingJobLocation,
  MovingJobScheduleChange,
  MovingJobScope,
  MovingJobStaffAssignment,
  MovingJobStatus,
  MovingJobChecklist,
  MovingDriver,
  MovingVehicle,
  MovingDriverDocument,
  MovingDriverAvailabilityHistoryEntry,
  MovingDriverAvailability,
} from './moving.types.js';

function mapJob(row: Record<string, unknown>): MovingJob {
  return {
    id: row.id as string,
    serviceRequestId: row.serviceRequestId as string,
    quotationId: row.quotationId as string,
    quotationVersion: (row.quotationVersion as number) ?? 1,
    customerUserId: row.customerUserId as string,
    providerProfileId: row.providerProfileId as string,
    providerOrganisationId: (row.providerOrganisationId as string) ?? null,
    assignedStaffUserId: (row.assignedStaffUserId as string) ?? null,
    status: row.status as MovingJobStatus,
    originLocationId: (row.originLocationId as string) ?? null,
    destinationLocationId: (row.destinationLocationId as string) ?? null,
    originAddress: (row.originAddress as string) ?? null,
    destinationAddress: (row.destinationAddress as string) ?? null,
    originContactInstructions: (row.originContactInstructions as string) ?? null,
    destinationContactInstructions: (row.destinationContactInstructions as string) ?? null,
    originBuildingName: (row.originBuildingName as string) ?? null,
    originFloor: (row.originFloor as string) ?? null,
    originLiftAvailable: (row.originLiftAvailable as boolean) ?? null,
    originAccessNotes: (row.originAccessNotes as string) ?? null,
    destinationBuildingName: (row.destinationBuildingName as string) ?? null,
    destinationFloor: (row.destinationFloor as string) ?? null,
    destinationLiftAvailable: (row.destinationLiftAvailable as boolean) ?? null,
    destinationAccessNotes: (row.destinationAccessNotes as string) ?? null,
    agreedMoveDate: (row.agreedMoveDate as string) ?? null,
    agreedWindowStart: (row.agreedWindowStart as string) ?? null,
    agreedWindowEnd: (row.agreedWindowEnd as string) ?? null,
    scope: (row.scope as MovingJobScope) ?? { serviceCategories: [], capabilities: [] },
    agreedPrice: row.agreedPrice as string,
    currency: row.currency as string,
    checklist: (row.checklist as MovingJobChecklist) ?? {},
    tenancyId: (row.tenancyId as string) ?? null,
    propertyId: (row.propertyId as string) ?? null,
    unitId: (row.unitId as string) ?? null,
    completionNotes: (row.completionNotes as string) ?? null,
    completionSubmittedAt: (row.completionSubmittedAt as string) ?? null,
    completionOutstandingIssue: (row.completionOutstandingIssue as boolean) ?? false,
    customerConfirmationStatus: (row.customerConfirmationStatus as string) ?? 'pending',
    customerConfirmationNotes: (row.customerConfirmationNotes as string) ?? null,
    customerConfirmationAt: (row.customerConfirmationAt as string) ?? null,
    cancelledAt: (row.cancelledAt as string) ?? null,
    cancellationReason: (row.cancellationReason as string) ?? null,
    failedAt: (row.failedAt as string) ?? null,
    failureReason: (row.failureReason as string) ?? null,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  };
}

const JOB_SELECT = `
  SELECT id, service_request_id AS "serviceRequestId", quotation_id AS "quotationId",
         quotation_version AS "quotationVersion", customer_user_id AS "customerUserId",
         provider_profile_id AS "providerProfileId", provider_organisation_id AS "providerOrganisationId",
         assigned_staff_user_id AS "assignedStaffUserId", status::text AS status,
         origin_location_id AS "originLocationId", destination_location_id AS "destinationLocationId",
         origin_address AS "originAddress", destination_address AS "destinationAddress",
         origin_contact_instructions AS "originContactInstructions",
         destination_contact_instructions AS "destinationContactInstructions",
         origin_building_name AS "originBuildingName", origin_floor AS "originFloor",
         origin_lift_available AS "originLiftAvailable", origin_access_notes AS "originAccessNotes",
         destination_building_name AS "destinationBuildingName", destination_floor AS "destinationFloor",
         destination_lift_available AS "destinationLiftAvailable", destination_access_notes AS "destinationAccessNotes",
         agreed_move_date AS "agreedMoveDate", agreed_window_start AS "agreedWindowStart",
         agreed_window_end AS "agreedWindowEnd", scope,
         agreed_price::text AS "agreedPrice", currency, checklist,
         tenancy_id AS "tenancyId", property_id AS "propertyId", unit_id AS "unitId",
         completion_notes AS "completionNotes", completion_submitted_at AS "completionSubmittedAt",
         completion_outstanding_issue AS "completionOutstandingIssue",
         customer_confirmation_status AS "customerConfirmationStatus",
         customer_confirmation_notes AS "customerConfirmationNotes",
         customer_confirmation_at AS "customerConfirmationAt",
         cancelled_at AS "cancelledAt", cancellation_reason AS "cancellationReason",
         failed_at AS "failedAt", failure_reason AS "failureReason",
         created_at AS "createdAt", updated_at AS "updatedAt"
  FROM moving_jobs`;

export async function findJobById(id: string): Promise<MovingJob | null> {
  const r = await pool.query(`${JOB_SELECT} WHERE id = $1`, [id]);
  return r.rows[0] ? mapJob(r.rows[0]) : null;
}

export async function findJobByRequestId(requestId: string): Promise<MovingJob | null> {
  const r = await pool.query(`${JOB_SELECT} WHERE service_request_id = $1`, [requestId]);
  return r.rows[0] ? mapJob(r.rows[0]) : null;
}

// The accepted quotation + exact revision for a request (contractual snapshot).
export async function findAcceptedQuotation(
  requestId: string,
): Promise<{ id: string; versionNumber: number; providerProfileId: string; totalAmount: string; currency: string; status: string } | null> {
  const r = await pool.query(
    `SELECT id, version_number AS "versionNumber", provider_profile_id AS "providerProfileId",
            total_amount::text AS "totalAmount", currency, status::text AS status
       FROM service_quotations
      WHERE service_request_id = $1 AND status = 'accepted'
      ORDER BY version_number DESC
      LIMIT 1`,
    [requestId],
  );
  return (r.rows[0] as never) ?? null;
}

export interface InsertJobRow {
  serviceRequestId: string;
  quotationId: string;
  quotationVersion: number;
  customerUserId: string;
  providerProfileId: string;
  providerOrganisationId: string | null;
  agreedPrice: string;
  currency: string;
  scope: MovingJobScope;
  originLocationId: string | null;
  destinationLocationId: string | null;
  originAddress: string | null;
  destinationAddress: string | null;
  agreedMoveDate: string | null;
  agreedWindowStart: string | null;
  agreedWindowEnd: string | null;
  checklist: MovingJobChecklist;
  tenancyId: string | null;
  propertyId: string | null;
  unitId: string | null;
  createdBy: string;
}

export async function insertJob(client: PoolClient, row: InsertJobRow): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_jobs
       (service_request_id, quotation_id, quotation_version, customer_user_id,
        provider_profile_id, provider_organisation_id, agreed_price, currency, scope,
        origin_location_id, destination_location_id, origin_address, destination_address,
        agreed_move_date, agreed_window_start, agreed_window_end, checklist,
        tenancy_id, property_id, unit_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20,$21)
     RETURNING id`,
    [
      row.serviceRequestId, row.quotationId, row.quotationVersion, row.customerUserId,
      row.providerProfileId, row.providerOrganisationId, row.agreedPrice, row.currency,
      JSON.stringify(row.scope), row.originLocationId, row.destinationLocationId,
      row.originAddress, row.destinationAddress, row.agreedMoveDate,
      row.agreedWindowStart, row.agreedWindowEnd, JSON.stringify(row.checklist),
      row.tenancyId, row.propertyId, row.unitId, row.createdBy,
    ],
  );
  return r.rows[0]!;
}

export async function listJobsByCustomer(
  userId: string,
  filters: { status?: MovingJobStatus; limit: number; offset: number },
): Promise<{ rows: MovingJob[]; total: number }> {
  const where = [`customer_user_id = $1`];
  const params: unknown[] = [userId];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}::moving_job_status`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const count = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM moving_jobs ${whereSql}`,
    params,
  );
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `${JOB_SELECT} ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: r.rows.map(mapJob), total: Number(count.rows[0]!.count) };
}

// Provider inbox: jobs assigned to the provider's profiles (or org) or to an
// active assigned staff member.
export async function listJobsForProvider(
  profileIds: string[],
  staffUserId: string,
  filters: { status?: MovingJobStatus; limit: number; offset: number },
): Promise<{ rows: MovingJob[]; total: number }> {
  if (profileIds.length === 0) return { rows: [], total: 0 };
  const where = [
    `(provider_profile_id = ANY($1::uuid[])
       OR assigned_staff_user_id = $2
       OR EXISTS (SELECT 1 FROM moving_job_staff_assignments s
                   WHERE s.moving_job_id = moving_jobs.id AND s.user_id = $2 AND s.is_active))`,
  ];
  const params: unknown[] = [profileIds, staffUserId];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}::moving_job_status`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const count = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM moving_jobs ${whereSql}`,
    params,
  );
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `${JOB_SELECT} ${whereSql} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: r.rows.map(mapJob), total: Number(count.rows[0]!.count) };
}

export async function updateJobStatus(
  client: PoolClient,
  input: {
    jobId: string;
    expectedFrom: MovingJobStatus;
    toStatus: MovingJobStatus;
    actorUserId: string;
    reason?: string | null;
    extra?: Record<string, unknown>;
  },
): Promise<{ id: string; status: MovingJobStatus }> {
  const assignments = [`status = $2::moving_job_status`, 'updated_by = $3', 'updated_at = NOW()'];
  const values: unknown[] = [input.jobId, input.toStatus, input.actorUserId];
  let idx = 4;
  if (input.reason != null) {
    assignments.push(`cancellation_reason = $${idx++}`);
    values.push(input.reason);
  }
  if (input.toStatus === 'cancelled') {
    assignments.push('cancelled_at = NOW()', 'cancelled_by = $3');
  }
  if (input.toStatus === 'failed') {
    assignments.push('failed_at = NOW()');
    if (input.reason != null) assignments.push(`failure_reason = $${idx - 1}`);
  }
  for (const [key, value] of Object.entries(input.extra ?? {})) {
    assignments.push(`${key} = $${idx++}`);
    values.push(value);
  }
  values.push(input.expectedFrom);
  const r = await client.query<{ id: string; status: MovingJobStatus }>(
    `UPDATE moving_jobs SET ${assignments.join(', ')}
      WHERE id = $1 AND status = $${idx}::moving_job_status
      RETURNING id, status::text AS status`,
    values,
  );
  if (r.rows.length === 0) {
    const err = new Error('Job status changed concurrently') as Error & { code?: string };
    err.code = 'CONFLICT';
    throw err;
  }
  return r.rows[0]!;
}

export async function insertHistory(
  client: PoolClient,
  input: {
    jobId: string;
    action: string;
    changedBy: string;
    previousStatus?: MovingJobStatus | null;
    newStatus?: MovingJobStatus | null;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO moving_job_history (moving_job_id, action, previous_status, new_status, changed_by, change_reason, metadata)
     VALUES ($1,$2,$3::moving_job_status,$4::moving_job_status,$5,$6,$7::jsonb)`,
    [
      input.jobId, input.action, input.previousStatus ?? null, input.newStatus ?? null,
      input.changedBy, input.reason ?? null, JSON.stringify(input.metadata ?? {}),
    ],
  );
}

// ---- Detail sub-resources ----
export async function listHistory(jobId: string): Promise<MovingJobHistoryEntry[]> {
  const r = await pool.query(
    `SELECT id, action, previous_status AS "previousStatus", new_status::text AS "newStatus",
            changed_by AS "changedBy", change_reason AS "changeReason", metadata, created_at AS "createdAt"
       FROM moving_job_history WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobHistoryEntry[];
}

export async function listStaff(jobId: string): Promise<MovingJobStaffAssignment[]> {
  const r = await pool.query(
    `SELECT id, user_id AS "userId", label, is_active AS "isActive", assigned_by AS "assignedBy",
            created_at AS "createdAt", revoked_at AS "revokedAt"
       FROM moving_job_staff_assignments WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobStaffAssignment[];
}

export async function listAssessments(jobId: string): Promise<MovingJobAssessment[]> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", requested_by AS "requestedBy",
            assigned_staff_user_id AS "assignedStaffUserId", status::text AS status,
            proposed_at AS "proposedAt", location_id AS "locationId", location_address AS "locationAddress",
            provider_notes AS "providerNotes", customer_notes AS "customerNotes", outcome,
            created_at AS "createdAt", updated_at AS "updatedAt"
       FROM moving_job_assessments WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobAssessment[];
}

export async function listScheduleChanges(jobId: string): Promise<MovingJobScheduleChange[]> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", requested_by AS "requestedBy",
            previous_date AS "previousDate", proposed_date AS "proposedDate",
            proposed_window_start AS "proposedWindowStart", proposed_window_end AS "proposedWindowEnd",
            reason, status::text AS status, decided_by AS "decidedBy", decided_at AS "decidedAt",
            created_at AS "createdAt"
       FROM moving_job_schedule_changes WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobScheduleChange[];
}

export async function listAmendments(jobId: string): Promise<MovingJobAmendment[]> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", proposed_by AS "proposedBy", reason,
            revised_scope AS "revisedScope", additional_cost::text AS "additionalCost", currency,
            status::text AS status, decided_by AS "decidedBy", decided_at AS "decidedAt", created_at AS "createdAt"
       FROM moving_job_amendments WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobAmendment[];
}

export async function listAttachments(jobId: string): Promise<MovingJobAttachment[]> {
  const r = await pool.query(
    `SELECT id, document_id AS "documentId", kind, uploaded_by AS "uploadedBy", created_at AS "createdAt"
       FROM moving_job_attachments WHERE moving_job_id = $1 ORDER BY created_at ASC`,
    [jobId],
  );
  return r.rows as unknown as MovingJobAttachment[];
}

export async function getJobDetail(id: string): Promise<MovingJobDetail | null> {
  const job = await findJobById(id);
  if (!job) return null;
  const [history, staff, assessments, scheduleChanges, amendments, attachments, assignment, latest, contacts] = await Promise.all([
    listHistory(id),
    listStaff(id),
    listAssessments(id),
    listScheduleChanges(id),
    listAmendments(id),
    listAttachments(id),
    findActiveAssignment(id),
    latestLocation(id),
    getJobContacts(id, job),
  ]);
  return { ...job, history, staff, assessments, scheduleChanges, amendments, attachments, assignment, latestLocation: latest, ...contacts };
}

async function getJobContacts(
  id: string,
  job: MovingJob,
): Promise<Pick<MovingJobDetail, 'customer' | 'provider' | 'originCoordinates' | 'destinationCoordinates'>> {
  const [customer, provider, origin, destination] = await Promise.all([
    pool.query<{ name: string | null; phone: string | null; email: string | null }>(
      `SELECT u.name, u.email,
              (SELECT li.identifier FROM user_login_identities li
                WHERE li.user_id = u.id AND li.provider = 'phone' AND li.is_primary
                LIMIT 1) AS phone
         FROM users u WHERE u.id = $1`,
      [job.customerUserId],
    ),
    pool.query<{ business_name: string | null; contact_phone: string | null; contact_email: string | null }>(
      `SELECT business_name, contact_phone, contact_email FROM specialized_profiles WHERE id = $1`,
      [job.providerProfileId],
    ),
    job.originLocationId
      ? pool.query<{ latitude: string; longitude: string }>(
          `SELECT latitude, longitude FROM saved_locations WHERE id = $1`,
          [job.originLocationId],
        )
      : Promise.resolve({ rows: [] as { latitude: string; longitude: string }[] }),
    job.destinationLocationId
      ? pool.query<{ latitude: string; longitude: string }>(
          `SELECT latitude, longitude FROM saved_locations WHERE id = $1`,
          [job.destinationLocationId],
        )
      : Promise.resolve({ rows: [] as { latitude: string; longitude: string }[] }),
  ]);
  const c = customer.rows[0];
  const p = provider.rows[0];
  const o = origin.rows[0];
  const d = destination.rows[0];
  return {
    customer: c ? { name: c.name, phone: c.phone, email: c.email } : null,
    provider: p ? { name: p.business_name, phone: p.contact_phone, email: p.contact_email } : null,
    originCoordinates: o ? { latitude: Number(o.latitude), longitude: Number(o.longitude) } : null,
    destinationCoordinates: d ? { latitude: Number(d.latitude), longitude: Number(d.longitude) } : null,
  };
}

// ---- Assessments ----
export async function insertAssessment(
  client: PoolClient,
  input: {
    jobId: string;
    requestedBy: string;
    proposedAt: string | null;
    locationId: string | null;
    locationAddress: string | null;
    providerNotes: string | null;
  },
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_job_assessments (moving_job_id, requested_by, proposed_at, location_id, location_address, provider_notes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [input.jobId, input.requestedBy, input.proposedAt, input.locationId, input.locationAddress, input.providerNotes],
  );
  return r.rows[0]!;
}

export async function findAssessment(id: string): Promise<{ id: string; movingJobId: string; status: string } | null> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", status::text AS status FROM moving_job_assessments WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

export async function updateAssessment(
  client: PoolClient,
  id: string,
  fields: { status: string; customerNotes?: string | null; outcome?: string | null; providerNotes?: string | null },
): Promise<void> {
  await client.query(
    `UPDATE moving_job_assessments
        SET status = $2::moving_assessment_status,
            customer_notes = COALESCE($3, customer_notes),
            outcome = COALESCE($4, outcome),
            provider_notes = COALESCE($5, provider_notes)
      WHERE id = $1`,
    [id, fields.status, fields.customerNotes ?? null, fields.outcome ?? null, fields.providerNotes ?? null],
  );
}

// ---- Schedule changes ----
export async function insertScheduleChange(
  client: PoolClient,
  input: {
    jobId: string;
    requestedBy: string;
    previousDate: string | null;
    previousWindowStart: string | null;
    previousWindowEnd: string | null;
    proposedDate: string;
    proposedWindowStart: string | null;
    proposedWindowEnd: string | null;
    reason: string | null;
  },
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_job_schedule_changes
       (moving_job_id, requested_by, previous_date, previous_window_start, previous_window_end,
        proposed_date, proposed_window_start, proposed_window_end, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      input.jobId, input.requestedBy, input.previousDate, input.previousWindowStart,
      input.previousWindowEnd, input.proposedDate, input.proposedWindowStart,
      input.proposedWindowEnd, input.reason,
    ],
  );
  return r.rows[0]!;
}

export async function findScheduleChange(id: string): Promise<{ id: string; movingJobId: string; status: string; proposedDate: string; proposedWindowStart: string | null; proposedWindowEnd: string | null } | null> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", status::text AS status, proposed_date AS "proposedDate",
            proposed_window_start AS "proposedWindowStart", proposed_window_end AS "proposedWindowEnd"
       FROM moving_job_schedule_changes WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

export async function resolveScheduleChange(
  client: PoolClient,
  id: string,
  accept: boolean,
  decidedBy: string,
): Promise<void> {
  await client.query(
    `UPDATE moving_job_schedule_changes
        SET status = $2::moving_change_status, decided_by = $3, decided_at = NOW()
      WHERE id = $1 AND status = 'pending'`,
    [id, accept ? 'accepted' : 'rejected', decidedBy],
  );
  if (accept) {
    // Apply the new agreed schedule (previous schedule is preserved in history row).
    const sc = await findScheduleChange(id);
    if (sc) {
      await client.query(
        `UPDATE moving_jobs SET agreed_move_date = $2, agreed_window_start = $3, agreed_window_end = $4 WHERE id = $1`,
        [sc.movingJobId, sc.proposedDate, sc.proposedWindowStart, sc.proposedWindowEnd],
      );
    }
  }
}

// ---- Amendments ----
export async function insertAmendment(
  client: PoolClient,
  input: {
    jobId: string;
    proposedBy: string;
    reason: string;
    revisedScope: Record<string, unknown>;
    additionalCost: string;
    currency: string;
  },
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_job_amendments (moving_job_id, proposed_by, reason, revised_scope, additional_cost, currency)
     VALUES ($1,$2,$3,$4::jsonb,$5,$6) RETURNING id`,
    [input.jobId, input.proposedBy, input.reason, JSON.stringify(input.revisedScope), input.additionalCost, input.currency],
  );
  return r.rows[0]!;
}

export async function findAmendment(id: string): Promise<{ id: string; movingJobId: string; status: string; revisedScope: Record<string, unknown>; additionalCost: string; currency: string } | null> {
  const r = await pool.query(
    `SELECT id, moving_job_id AS "movingJobId", status::text AS status, revised_scope AS "revisedScope",
            additional_cost::text AS "additionalCost", currency
       FROM moving_job_amendments WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

export async function resolveAmendment(
  client: PoolClient,
  id: string,
  accept: boolean,
  decidedBy: string,
): Promise<void> {
  await client.query(
    `UPDATE moving_job_amendments
        SET status = $2::moving_change_status, decided_by = $3, decided_at = NOW()
      WHERE id = $1 AND status = 'pending'`,
    [id, accept ? 'accepted' : 'rejected', decidedBy],
  );
  if (accept) {
    const am = await findAmendment(id);
    if (am) {
      const current = await client.query<{ scope: Record<string, unknown>; price: string }>(
        `SELECT scope, agreed_price::text AS price FROM moving_jobs WHERE id = $1`,
        [am.movingJobId],
      );
      const mergedScope = { ...(current.rows[0]?.scope ?? {}), ...am.revisedScope };
      const newPrice = (Number(current.rows[0]?.price ?? 0) + Number(am.additionalCost)).toFixed(2);
      await client.query(`UPDATE moving_jobs SET scope = $2::jsonb, agreed_price = $3 WHERE id = $1`, [
        am.movingJobId,
        JSON.stringify(mergedScope),
        newPrice,
      ]);
    }
  }
}

// ---- Checklist ----
export async function mergeChecklist(client: PoolClient, jobId: string, items: Record<string, boolean>): Promise<void> {
  await client.query(
    `UPDATE moving_jobs SET checklist = (COALESCE(checklist, '{}'::jsonb) || $2::jsonb) WHERE id = $1`,
    [jobId, JSON.stringify(items)],
  );
}

// ---- Attachments ----
export async function insertAttachments(
  client: PoolClient,
  jobId: string,
  documentIds: string[],
  kind: string,
  uploadedBy: string,
): Promise<void> {
  for (const docId of documentIds) {
    await client.query(
      `INSERT INTO moving_job_attachments (moving_job_id, document_id, kind, uploaded_by)
       VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
      [jobId, docId, kind, uploadedBy],
    );
  }
}

// ---- Completion ----
export async function submitCompletion(
  client: PoolClient,
  jobId: string,
  input: { notes: string | null; outstandingIssue: boolean; checklist?: Record<string, boolean> },
): Promise<void> {
  await client.query(
    `UPDATE moving_jobs
        SET completion_notes = $2, completion_outstanding_issue = $3,
            completion_submitted_at = NOW(),
            checklist = COALESCE(checklist, '{}'::jsonb) || $4::jsonb
      WHERE id = $1`,
    [jobId, input.notes, input.outstandingIssue, JSON.stringify(input.checklist ?? {})],
  );
}

export async function recordCustomerConfirmation(
  client: PoolClient,
  jobId: string,
  input: { confirm: boolean; notes: string | null },
): Promise<void> {
  await client.query(
    `UPDATE moving_jobs
        SET customer_confirmation_status = $2,
            customer_confirmation_notes = $3,
            customer_confirmation_at = NOW()
      WHERE id = $1`,
    [jobId, input.confirm ? 'confirmed' : 'exception', input.notes],
  );
}

// ---------------------------------------------------------------------------
// Fleet — vehicles
// ---------------------------------------------------------------------------
function mapVehicle(row: Record<string, unknown>): MovingVehicle {
  return {
    id: row.id as string,
    providerProfileId: row.providerProfileId as string,
    organisationId: (row.organisationId as string) ?? null,
    registrationNumber: row.registrationNumber as string,
    vehicleType: row.vehicleType as string,
    photoUrl: (row.photoUrl as string) ?? null,
    capacityKg: row.capacityKg === null || row.capacityKg === undefined ? null : Number(row.capacityKg),
    capacityVolumeCbm: (row.capacityVolumeCbm as string) ?? null,
    status: row.status as MovingVehicle['status'],
    isActive: row.isActive as boolean,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  };
}

const VEHICLE_SELECT = `
  SELECT id, provider_profile_id AS "providerProfileId", organisation_id AS "organisationId",
         registration_number AS "registrationNumber", vehicle_type AS "vehicleType",
         photo_url AS "photoUrl", capacity_kg AS "capacityKg",
         capacity_volume_cbm::text AS "capacityVolumeCbm", status::text AS status,
         is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
  FROM moving_vehicles`;

export async function listVehicles(providerProfileId: string): Promise<MovingVehicle[]> {
  const r = await pool.query(
    `${VEHICLE_SELECT} WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows.map(mapVehicle);
}

export async function findVehicle(id: string): Promise<MovingVehicle | null> {
  const r = await pool.query(`${VEHICLE_SELECT} WHERE id = $1`, [id]);
  return r.rows[0] ? mapVehicle(r.rows[0]) : null;
}

export async function insertVehicle(
  client: PoolClient,
  row: {
    providerProfileId: string;
    organisationId: string | null;
    registrationNumber: string;
    vehicleType: string;
    photoUrl: string | null;
    capacityKg: number | null;
    capacityVolumeCbm: string | null;
    status: string;
    createdBy: string;
  },
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_vehicles
       (provider_profile_id, organisation_id, registration_number, vehicle_type,
        photo_url, capacity_kg, capacity_volume_cbm, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::moving_vehicle_status,$9)
     RETURNING id`,
    [
      row.providerProfileId, row.organisationId, row.registrationNumber, row.vehicleType,
      row.photoUrl, row.capacityKg, row.capacityVolumeCbm, row.status, row.createdBy,
    ],
  );
  return r.rows[0]!;
}

export async function updateVehicle(
  client: PoolClient,
  id: string,
  fields: Partial<{
    registrationNumber: string;
    vehicleType: string;
    photoUrl: string | null;
    capacityKg: number | null;
    capacityVolumeCbm: string | null;
    status: string;
    isActive: boolean;
  }>,
  updatedBy: string,
): Promise<void> {
  const sets: string[] = ['updated_by = $2'];
  const values: unknown[] = [id, updatedBy];
  let i = 3;
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    const col = key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
    sets.push(`${col} = $${i++}`);
    values.push(value);
  }
  if (sets.length === 1) return;
  await client.query(`UPDATE moving_vehicles SET ${sets.join(', ')} WHERE id = $1`, values);
}

// ---------------------------------------------------------------------------
// Fleet — drivers
// ---------------------------------------------------------------------------
function mapDriver(row: Record<string, unknown>): MovingDriver {
  return {
    id: row.id as string,
    providerProfileId: row.providerProfileId as string,
    organisationId: (row.organisationId as string) ?? null,
    userId: (row.userId as string) ?? null,
    fullName: row.fullName as string,
    phone: (row.phone as string) ?? null,
    photoUrl: (row.photoUrl as string) ?? null,
    status: row.status as MovingDriver['status'],
    verificationStatus: row.verificationStatus as MovingDriver['verificationStatus'],
    verificationReason: (row.verificationReason as string) ?? null,
    availability: row.availability as MovingDriver['availability'],
    availabilityReason: (row.availabilityReason as string) ?? null,
    isActive: row.isActive as boolean,
    email: (row.email as string) ?? null,
    driverCode: (row.driverCode as string) ?? null,
    accountStatus: row.accountStatus as MovingDriver['accountStatus'],
    invitationExpiresAt: (row.invitationExpiresAt as string) ?? null,
    invitationAcceptedAt: (row.invitationAcceptedAt as string) ?? null,
    invitationDeliveryStatus: (row.invitationDeliveryStatus as string) ?? 'pending',
    invitationDeliveryError: (row.invitationDeliveryError as string) ?? null,
    mustChangePassword: row.mustChangePassword as boolean,
    tempPasswordExpiresAt: (row.tempPasswordExpiresAt as string) ?? null,
    passwordChangedAt: (row.passwordChangedAt as string) ?? null,
    suspendedAt: (row.suspendedAt as string) ?? null,
    revokedAt: (row.revokedAt as string) ?? null,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  };
}

const DRIVER_SELECT = `
  SELECT id, provider_profile_id AS "providerProfileId", organisation_id AS "organisationId",
         user_id AS "userId", full_name AS "fullName", phone, photo_url AS "photoUrl",
         status::text AS status, verification_status::text AS "verificationStatus",
         verification_reason AS "verificationReason",
         availability::text AS availability, availability_reason AS "availabilityReason",
         is_active AS "isActive", email, driver_code AS "driverCode",
         account_status::text AS "accountStatus",
         invitation_expires_at AS "invitationExpiresAt",
         invitation_accepted_at AS "invitationAcceptedAt",
         invitation_delivery_status AS "invitationDeliveryStatus",
         invitation_delivery_error AS "invitationDeliveryError",
         must_change_password AS "mustChangePassword",
         temp_password_expires_at AS "tempPasswordExpiresAt",
         password_changed_at AS "passwordChangedAt",
         suspended_at AS "suspendedAt", revoked_at AS "revokedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"
  FROM moving_drivers`;

export async function listDrivers(providerProfileId: string): Promise<MovingDriver[]> {
  const r = await pool.query(
    `${DRIVER_SELECT} WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows.map(mapDriver);
}

export async function findDriver(id: string): Promise<MovingDriver | null> {
  const r = await pool.query(`${DRIVER_SELECT} WHERE id = $1`, [id]);
  return r.rows[0] ? mapDriver(r.rows[0]) : null;
}

export async function insertDriver(
  client: PoolClient,
  row: {
    providerProfileId: string;
    organisationId: string | null;
    userId: string | null;
    fullName: string;
    phone: string | null;
    photoUrl: string | null;
    status: string;
    createdBy: string;
    email?: string | null;
    driverCode?: string | null;
    accountStatus?: string;
    invitationTokenHash?: string | null;
    invitationExpiresAt?: Date | null;
    mustChangePassword?: boolean;
    tempPasswordExpiresAt?: Date | null;
  },
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_drivers
       (provider_profile_id, organisation_id, user_id, full_name, phone, photo_url, status,
        created_by, email, driver_code, account_status, invitation_token_hash,
        invitation_expires_at, must_change_password, temp_password_expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::moving_driver_status,$8,$9,$10,$11::moving_driver_account_status,
             $12,$13,$14,$15)
     RETURNING id`,
    [
      row.providerProfileId, row.organisationId, row.userId, row.fullName,
      row.phone, row.photoUrl, row.status, row.createdBy,
      row.email ?? null, row.driverCode ?? null, row.accountStatus ?? 'uninvited',
      row.invitationTokenHash ?? null, row.invitationExpiresAt ?? null,
      row.mustChangePassword ?? false, row.tempPasswordExpiresAt ?? null,
    ],
  );
  return r.rows[0]!;
}

export async function updateDriver(
  client: PoolClient,
  id: string,
  fields: Partial<{
    fullName: string;
    phone: string | null;
    photoUrl: string | null;
    userId: string | null;
    status: string;
    verificationStatus: string;
    verificationReason: string | null;
    isActive: boolean;
  }>,
  updatedBy: string,
): Promise<void> {
  const sets: string[] = ['updated_by = $2'];
  const values: unknown[] = [id, updatedBy];
  let i = 3;
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    const col = key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
    sets.push(`${col} = $${i++}`);
    values.push(value);
  }
  if (sets.length === 1) return;
  await client.query(`UPDATE moving_drivers SET ${sets.join(', ')} WHERE id = $1`, values);
}

// ---------------------------------------------------------------------------
// Assignment (driver + vehicle) — one active per job.
// ---------------------------------------------------------------------------
export async function findActiveAssignment(jobId: string): Promise<MovingJobAssignment | null> {
  const r = await pool.query(
    `SELECT a.id, a.moving_job_id AS "movingJobId", a.driver_id AS "driverId", a.vehicle_id AS "vehicleId",
            d.full_name AS "driverName", d.phone AS "driverPhone", d.photo_url AS "driverPhotoUrl",
            v.registration_number AS "vehicleRegistration", v.vehicle_type AS "vehicleType",
            v.photo_url AS "vehiclePhotoUrl", a.assigned_by AS "assignedBy", a.is_active AS "isActive",
            a.created_at AS "createdAt", a.revoked_at AS "revokedAt"
       FROM moving_job_assignments a
       JOIN moving_drivers d ON d.id = a.driver_id
       JOIN moving_vehicles v ON v.id = a.vehicle_id
      WHERE a.moving_job_id = $1 AND a.is_active
      LIMIT 1`,
    [jobId],
  );
  return (r.rows[0] as unknown as MovingJobAssignment) ?? null;
}

// Overlap check: is the vehicle already committed to another active job that is
// not terminal and whose move window overlaps? Uses agreed_move_date as the
// scheduling anchor (same-day granularity).
export async function findVehicleConflict(
  vehicleId: string,
  jobId: string,
): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1
       FROM moving_job_assignments a
       JOIN moving_jobs mj ON mj.id = a.moving_job_id
      WHERE a.vehicle_id = $1 AND a.is_active AND a.moving_job_id <> $2
        AND mj.status NOT IN ('completed', 'cancelled', 'failed')
        AND mj.agreed_move_date IS NOT NULL
        AND mj.agreed_move_date = (SELECT agreed_move_date FROM moving_jobs WHERE id = $2)
      LIMIT 1`,
    [vehicleId, jobId],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function insertAssignment(
  client: PoolClient,
  row: { jobId: string; driverId: string; vehicleId: string; assignedBy: string },
): Promise<void> {
  await client.query(
    `INSERT INTO moving_job_assignments (moving_job_id, driver_id, vehicle_id, assigned_by)
     VALUES ($1,$2,$3,$4)`,
    [row.jobId, row.driverId, row.vehicleId, row.assignedBy],
  );
}

export async function revokeAssignment(client: PoolClient, jobId: string, revokedBy: string): Promise<void> {
  await client.query(
    `UPDATE moving_job_assignments SET is_active = FALSE, revoked_at = NOW(), revoked_by = $2
      WHERE moving_job_id = $1 AND is_active`,
    [jobId, revokedBy],
  );
}

// ---------------------------------------------------------------------------
// Live location
// ---------------------------------------------------------------------------
export async function insertLocation(
  client: PoolClient,
  row: {
    jobId: string;
    driverId: string;
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    speedMps: number | null;
    heading: number | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO moving_job_locations
       (moving_job_id, driver_id, latitude, longitude, accuracy_meters, speed_mps, heading)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      row.jobId, row.driverId, row.latitude, row.longitude,
      row.accuracyMeters, row.speedMps, row.heading,
    ],
  );
  // Retention: keep only the most recent 500 points per job.
  await client.query(
    `DELETE FROM moving_job_locations
      WHERE moving_job_id = $1
        AND id NOT IN (
          SELECT id FROM moving_job_locations WHERE moving_job_id = $1
          ORDER BY recorded_at DESC LIMIT 500
        )`,
    [row.jobId],
  );
}

export async function latestLocation(jobId: string): Promise<MovingJobLocation | null> {
  const r = await pool.query(
    `SELECT moving_job_id AS "movingJobId", driver_id AS "driverId", latitude, longitude,
            accuracy_meters AS "accuracyMeters", speed_mps AS "speedMps", heading,
            recorded_at AS "recordedAt"
       FROM moving_job_locations WHERE moving_job_id = $1
      ORDER BY recorded_at DESC LIMIT 1`,
    [jobId],
  );
  if (!r.rows[0]) return null;
  const row = r.rows[0];
  return {
    movingJobId: row.movingJobId as string,
    driverId: row.driverId as string,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    accuracyMeters: row.accuracyMeters === null ? null : Number(row.accuracyMeters),
    speedMps: row.speedMps === null ? null : Number(row.speedMps),
    heading: row.heading === null ? null : Number(row.heading),
    recordedAt: (row.recordedAt as Date).toISOString(),
  };
}

export async function clearLocations(client: PoolClient, jobId: string): Promise<void> {
  await client.query(`DELETE FROM moving_job_locations WHERE moving_job_id = $1`, [jobId]);
}
// ---------------------------------------------------------------------------
// Driver accounts (Task 14.15) — invitation / activation lifecycle.
// ---------------------------------------------------------------------------
export async function findDriverByEmail(providerProfileId: string, email: string): Promise<MovingDriver | null> {
  const r = await pool.query(
    `${DRIVER_SELECT} WHERE provider_profile_id = $1 AND lower(email) = lower($2)`,
    [providerProfileId, email],
  );
  return r.rows[0] ? mapDriver(r.rows[0]) : null;
}

export async function findDriverByCode(driverCode: string): Promise<MovingDriver | null> {
  const r = await pool.query(`${DRIVER_SELECT} WHERE driver_code = $1`, [driverCode]);
  return r.rows[0] ? mapDriver(r.rows[0]) : null;
}

export async function findDriverByInvitationToken(tokenHash: string): Promise<MovingDriver | null> {
  const r = await pool.query(
    `${DRIVER_SELECT} WHERE invitation_token_hash = $1`,
    [tokenHash],
  );
  return r.rows[0] ? mapDriver(r.rows[0]) : null;
}

export async function findDriverByUserId(userId: string): Promise<MovingDriver | null> {
  const r = await pool.query(
    `${DRIVER_SELECT} WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return r.rows[0] ? mapDriver(r.rows[0]) : null;
}

export async function updateDriverAccount(
  client: PoolClient,
  id: string,
  fields: Partial<{
    accountStatus: string;
    invitationTokenHash: string | null;
    invitationExpiresAt: Date | null;
    invitationAcceptedAt: Date | null;
    invitationResentAt: Date | null;
    invitationDeliveryStatus: string;
    invitationDeliveryError: string | null;
    mustChangePassword: boolean;
    tempPasswordExpiresAt: Date | null;
    passwordChangedAt: Date | null;
    userId: string | null;
    suspendedAt: Date | null;
    suspendedBy: string | null;
    revokedAt: Date | null;
    revokedBy: string | null;
  }>,
  updatedBy: string | null,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [id];
  let i = 2;
  const push = (col: string, value: unknown, cast?: string) => {
    sets.push(`${col} = $${i++}${cast ? `::${cast}` : ''}`);
    values.push(value);
  };
  if (fields.accountStatus !== undefined) push('account_status', fields.accountStatus, 'moving_driver_account_status');
  if (fields.invitationTokenHash !== undefined) push('invitation_token_hash', fields.invitationTokenHash);
  if (fields.invitationExpiresAt !== undefined) push('invitation_expires_at', fields.invitationExpiresAt);
  if (fields.invitationAcceptedAt !== undefined) push('invitation_accepted_at', fields.invitationAcceptedAt);
  if (fields.invitationResentAt !== undefined) push('invitation_resent_at', fields.invitationResentAt);
  if (fields.invitationDeliveryStatus !== undefined) push('invitation_delivery_status', fields.invitationDeliveryStatus);
  if (fields.invitationDeliveryError !== undefined) push('invitation_delivery_error', fields.invitationDeliveryError);
  if (fields.mustChangePassword !== undefined) push('must_change_password', fields.mustChangePassword);
  if (fields.tempPasswordExpiresAt !== undefined) push('temp_password_expires_at', fields.tempPasswordExpiresAt);
  if (fields.passwordChangedAt !== undefined) push('password_changed_at', fields.passwordChangedAt);
  if (fields.userId !== undefined) push('user_id', fields.userId);
  if (fields.suspendedAt !== undefined) push('suspended_at', fields.suspendedAt);
  if (fields.suspendedBy !== undefined) push('suspended_by', fields.suspendedBy);
  if (fields.revokedAt !== undefined) push('revoked_at', fields.revokedAt);
  if (fields.revokedBy !== undefined) push('revoked_by', fields.revokedBy);
  if (updatedBy !== null) push('updated_by', updatedBy);
  if (sets.length === 0) return;
  await client.query(`UPDATE moving_drivers SET ${sets.join(', ')} WHERE id = $1`, values);
}

// Jobs currently assigned to the driver behind `userId` (active assignment only).
export async function listJobsForDriverUser(userId: string): Promise<MovingJob[]> {
  const r = await pool.query(
    `SELECT j.* FROM moving_jobs j
       JOIN moving_job_assignments a ON a.moving_job_id = j.id AND a.is_active
       JOIN moving_drivers d ON d.id = a.driver_id
      WHERE d.user_id = $1
      ORDER BY j.created_at DESC`,
    [userId],
  );
  return r.rows.map(mapJob);
}

// Assignment history for a job (active + revoked), newest first (Task 14.16).
export async function listJobAssignments(jobId: string): Promise<MovingJobAssignment[]> {
  const r = await pool.query(
    `SELECT a.id, a.moving_job_id AS "movingJobId", a.driver_id AS "driverId",
            a.vehicle_id AS "vehicleId",
            d.full_name AS "driverName", d.phone AS "driverPhone", d.photo_url AS "driverPhotoUrl",
            v.registration_number AS "vehicleRegistration", v.vehicle_type AS "vehicleType", v.photo_url AS "vehiclePhotoUrl",
            a.assigned_by AS "assignedBy", a.is_active AS "isActive", a.created_at AS "createdAt", a.revoked_at AS "revokedAt"
       FROM moving_job_assignments a
       JOIN moving_drivers d ON d.id = a.driver_id
       JOIN moving_vehicles v ON v.id = a.vehicle_id
      WHERE a.moving_job_id = $1
      ORDER BY a.created_at DESC`,
    [jobId],
  );
  return r.rows.map((row) => ({
    id: row.id as string,
    movingJobId: row.movingJobId as string,
    driverId: row.driverId as string,
    vehicleId: row.vehicleId as string,
    driverName: (row.driverName as string) ?? null,
    driverPhone: (row.driverPhone as string) ?? null,
    driverPhotoUrl: (row.driverPhotoUrl as string) ?? null,
    vehicleRegistration: (row.vehicleRegistration as string) ?? null,
    vehicleType: (row.vehicleType as string) ?? null,
    vehiclePhotoUrl: (row.vehiclePhotoUrl as string) ?? null,
    assignedBy: row.assignedBy as string,
    isActive: row.isActive as boolean,
    createdAt: row.createdAt as Date,
    revokedAt: row.revokedAt ? (row.revokedAt as Date).toISOString() : null,
  }));
}

// ===========================================================================
// Task 14.17 — driver compliance documents, availability, readiness.
// ===========================================================================
function mapDocument(row: Record<string, unknown>): MovingDriverDocument {
  return {
    id: row.id as string,
    movingDriverId: row.movingDriverId as string,
    providerProfileId: row.providerProfileId as string,
    documentType: row.documentType as string,
    storageKey: row.storageKey as string,
    originalFileName: (row.originalFileName as string) ?? null,
    mimeType: (row.mimeType as string) ?? null,
    byteSize: Number(row.byteSize),
    sha256: (row.sha256 as string) ?? null,
    status: row.status as MovingDriverDocument['status'],
    version: (row.version as number) ?? 1,
    supersedesId: (row.supersedesId as string) ?? null,
    expiresAt: (row.expiresAt as string) ?? null,
    rejectionReason: (row.rejectionReason as string) ?? null,
    uploadedBy: row.uploadedBy as string,
    reviewedBy: (row.reviewedBy as string) ?? null,
    reviewedAt: (row.reviewedAt as string) ?? null,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  };
}

const DOC_SELECT = `
  SELECT id, moving_driver_id AS "movingDriverId", provider_profile_id AS "providerProfileId",
         document_type AS "documentType", storage_key AS "storageKey",
         original_file_name AS "originalFileName", mime_type AS "mimeType", byte_size AS "byteSize",
         sha256, status::text AS status, version, supersedes_id AS "supersedesId",
         expires_at AS "expiresAt", rejection_reason AS "rejectionReason",
         uploaded_by AS "uploadedBy", reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"
  FROM moving_driver_documents`;

export async function listDriverDocuments(driverId: string): Promise<MovingDriverDocument[]> {
  const r = await pool.query(`${DOC_SELECT} WHERE moving_driver_id = $1 ORDER BY created_at DESC`, [driverId]);
  return r.rows.map(mapDocument);
}

export async function findDriverDocument(id: string): Promise<MovingDriverDocument | null> {
  const r = await pool.query(`${DOC_SELECT} WHERE id = $1`, [id]);
  return r.rows[0] ? mapDocument(r.rows[0]) : null;
}

export async function insertDriverDocument(client: PoolClient, row: {
  movingDriverId: string;
  providerProfileId: string;
  documentType: string;
  storageKey: string;
  originalFileName: string | null;
  mimeType: string | null;
  byteSize: number;
  sha256: string | null;
  expiresAt: Date | null;
  uploadedBy: string;
  supersedesId: string | null;
}): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO moving_driver_documents
       (moving_driver_id, provider_profile_id, document_type, storage_key, original_file_name,
        mime_type, byte_size, sha256, status, version, supersedes_id, expires_at, uploaded_by)
     VALUES ($1,$2,$3::text,$4,$5,$6,$7,$8,'uploaded',
       (SELECT COALESCE(MAX(version),0)+1 FROM moving_driver_documents WHERE moving_driver_id=$1 AND document_type=$3::text),
       $9,$10,$11)
     RETURNING id`,
    [row.movingDriverId, row.providerProfileId, row.documentType, row.storageKey, row.originalFileName,
     row.mimeType, row.byteSize, row.sha256, row.supersedesId, row.expiresAt, row.uploadedBy],
  );
  return r.rows[0]!;
}

export async function reviewDriverDocument(client: PoolClient, id: string, fields: {
  status: string;
  rejectionReason: string | null;
  reviewedBy: string;
}): Promise<void> {
  await client.query(
    `UPDATE moving_driver_documents
        SET status = $2::moving_driver_document_status, rejection_reason = $3,
            reviewed_by = $4, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = $1`,
    [id, fields.status, fields.rejectionReason, fields.reviewedBy],
  );
}

export async function logDocumentAccess(documentId: string, userId: string, action: string, granted: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO moving_driver_document_access_log (document_id, user_id, action, access_granted) VALUES ($1,$2,$3,$4)`,
    [documentId, userId, action, granted],
  ).catch(() => undefined);
}

// ---- Document requirements (configurable per company) ----
export async function listDocumentRequirements(providerProfileId: string): Promise<{ documentType: string; isMandatory: boolean }[]> {
  const r = await pool.query<{ document_type: string; is_mandatory: boolean }>(
    `SELECT document_type, is_mandatory FROM moving_driver_document_requirements WHERE provider_profile_id = $1`,
    [providerProfileId],
  );
  return r.rows.map((x) => ({ documentType: x.document_type, isMandatory: x.is_mandatory }));
}

export async function upsertDocumentRequirement(client: PoolClient, providerProfileId: string, documentType: string, isMandatory: boolean): Promise<void> {
  await client.query(
    `INSERT INTO moving_driver_document_requirements (provider_profile_id, document_type, is_mandatory)
     VALUES ($1,$2,$3)
     ON CONFLICT (provider_profile_id, document_type) DO UPDATE SET is_mandatory = EXCLUDED.is_mandatory, updated_at = NOW()`,
    [providerProfileId, documentType, isMandatory],
  );
}

// Approved, non-expired documents of a given type for a driver.
export async function hasValidDocument(driverId: string, documentType: string): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM moving_driver_documents
      WHERE moving_driver_id = $1 AND document_type = $2 AND status = 'approved'
        AND (expires_at IS NULL OR expires_at > NOW())
      LIMIT 1`,
    [driverId, documentType],
  );
  return r.rowCount != null && r.rowCount > 0;
}

// ---- Availability ----
export async function updateDriverAvailability(client: PoolClient, id: string, fields: {
  availability: string;
  availabilityReason: string | null;
  changedBy: string | null;
}): Promise<void> {
  await client.query(
    `UPDATE moving_drivers
        SET availability = $2::moving_driver_availability, availability_reason = $3,
            availability_changed_by = $4, availability_changed_at = NOW()
      WHERE id = $1`,
    [id, fields.availability, fields.availabilityReason, fields.changedBy],
  );
  await client.query(
    `INSERT INTO moving_driver_availability_history (moving_driver_id, previous, new, changed_by, reason)
     SELECT id, availability, $2::moving_driver_availability, $4, $3
       FROM moving_drivers WHERE id = $1`,
    [id, fields.availability, fields.availabilityReason, fields.changedBy],
  );
}

export async function listDriverAvailabilityHistory(driverId: string): Promise<MovingDriverAvailabilityHistoryEntry[]> {
  const r = await pool.query(
    `SELECT id, moving_driver_id AS "movingDriverId", previous::text AS previous, new::text AS new,
            changed_by AS "changedBy", reason, created_at AS "createdAt"
       FROM moving_driver_availability_history WHERE moving_driver_id = $1 ORDER BY created_at DESC`,
    [driverId],
  );
  return r.rows.map((row) => ({
    id: row.id as string,
    movingDriverId: row.movingDriverId as string,
    previous: (row.previous as MovingDriverAvailability) ?? null,
    new: row.new as MovingDriverAvailability,
    changedBy: (row.changedBy as string) ?? null,
    reason: (row.reason as string) ?? null,
    createdAt: row.createdAt as Date,
  }));
}

// ---- Conflict detection + concurrency locks ----
export async function findDriverConflict(driverId: string, jobId: string): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM moving_job_assignments a
       JOIN moving_jobs j ON j.id = a.moving_job_id
      WHERE a.driver_id = $1 AND a.is_active = TRUE AND a.moving_job_id <> $2
        AND j.agreed_move_date = (SELECT agreed_move_date FROM moving_jobs WHERE id = $2)
        AND j.status NOT IN ('completed','cancelled','failed')
      LIMIT 1`,
    [driverId, jobId],
  );
  return r.rowCount != null && r.rowCount > 0;
}

export async function lockDriverForUpdate(client: PoolClient, id: string): Promise<void> {
  await client.query(`SELECT id FROM moving_drivers WHERE id = $1 FOR UPDATE`, [id]);
}

export async function lockVehicleForUpdate(client: PoolClient, id: string): Promise<void> {
  await client.query(`SELECT id FROM moving_vehicles WHERE id = $1 FOR UPDATE`, [id]);
}

// Expiring / expired approved documents for the reminder sweep.
export async function listDocumentsForExpirySweep(): Promise<{ id: string; movingDriverId: string; providerProfileId: string; documentType: string; expiresAt: string; status: string }[]> {
  const r = await pool.query(
    `SELECT id, moving_driver_id AS "movingDriverId", provider_profile_id AS "providerProfileId",
            document_type AS "documentType", expires_at AS "expiresAt", status::text AS status
       FROM moving_driver_documents
      WHERE status = 'approved' AND expires_at IS NOT NULL
        AND expires_at <= NOW() + INTERVAL '7 days'`,
  );
  return r.rows as never;
}

export async function findActiveAssignmentByDriver(driverId: string): Promise<MovingJobAssignment | null> {
  const r = await pool.query(
    `SELECT a.id, a.moving_job_id AS "movingJobId", a.driver_id AS "driverId", a.vehicle_id AS "vehicleId",
            d.full_name AS "driverName", d.phone AS "driverPhone", d.photo_url AS "driverPhotoUrl",
            v.registration_number AS "vehicleRegistration", v.vehicle_type AS "vehicleType", v.photo_url AS "vehiclePhotoUrl",
            a.assigned_by AS "assignedBy", a.is_active AS "isActive", a.created_at AS "createdAt", a.revoked_at AS "revokedAt"
       FROM moving_job_assignments a
       JOIN moving_drivers d ON d.id = a.driver_id
       JOIN moving_vehicles v ON v.id = a.vehicle_id
      WHERE a.driver_id = $1 AND a.is_active = TRUE
      ORDER BY a.created_at DESC LIMIT 1`,
    [driverId],
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    id: row.id as string,
    movingJobId: row.movingJobId as string,
    driverId: row.driverId as string,
    vehicleId: row.vehicleId as string,
    driverName: (row.driverName as string) ?? null,
    driverPhone: (row.driverPhone as string) ?? null,
    driverPhotoUrl: (row.driverPhotoUrl as string) ?? null,
    vehicleRegistration: (row.vehicleRegistration as string) ?? null,
    vehicleType: (row.vehicleType as string) ?? null,
    vehiclePhotoUrl: (row.vehiclePhotoUrl as string) ?? null,
    assignedBy: row.assignedBy as string,
    isActive: row.isActive as boolean,
    createdAt: row.createdAt as Date,
    revokedAt: row.revokedAt ? (row.revokedAt as Date).toISOString() : null,
  };
}
