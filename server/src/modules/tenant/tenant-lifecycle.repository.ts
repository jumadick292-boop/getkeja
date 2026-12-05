// Tenant lifecycle request repository — persistence for the tenant-facing
// renewal / non-renewal / notice-to-vacate / move-out-inspection request layer.
// Reuses the existing pg pool. This layer never mutates tenancies.status.
import { pool } from '../../db/pool.js';

export type LifecycleRequestType =
  | 'renewal'
  | 'non_renewal'
  | 'notice_to_vacate'
  | 'move_out_inspection';

export type LifecycleRequestStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'withdrawn'
  | 'completed';

export type LifecycleRequestRecord = {
  id: string;
  tenancyId: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string;
  requestType: LifecycleRequestType;
  status: LifecycleRequestStatus;
  proposedMoveOutDate: string | null;
  preferredInspectionDate: string | null;
  message: string | null;
  requestedBy: string;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  decisionNotes: string | null;
  withdrawnAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type LifecycleHistoryRecord = {
  id: string;
  requestId: string;
  action: string;
  previousStatus: LifecycleRequestStatus | null;
  newStatus: LifecycleRequestStatus;
  changedBy: string;
  changeReason: string | null;
  createdAt: Date;
};

const SELECT_COLUMNS = `
    id, tenancy_id AS "tenancyId", property_id AS "propertyId",
    unit_id AS "unitId", tenant_id AS "tenantId",
    request_type AS "requestType", status,
    proposed_move_out_date AS "proposedMoveOutDate",
    preferred_inspection_date AS "preferredInspectionDate",
    message, requested_by AS "requestedBy",
    reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
    decision_notes AS "decisionNotes", withdrawn_at AS "withdrawnAt",
    created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function findActiveRequestByType(
  tenancyId: string,
  requestType: LifecycleRequestType,
): Promise<LifecycleRequestRecord | undefined> {
  const result = await pool.query<LifecycleRequestRecord>(
    `SELECT ${SELECT_COLUMNS}
       FROM tenant_lifecycle_requests
      WHERE tenancy_id = $1 AND request_type = $2
        AND status IN ('submitted', 'under_review')
      ORDER BY created_at DESC
      LIMIT 1`,
    [tenancyId, requestType],
  );
  return result.rows[0];
}

export async function createRequest(data: {
  tenancyId: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string;
  requestType: LifecycleRequestType;
  proposedMoveOutDate: string | null;
  preferredInspectionDate: string | null;
  message: string | null;
  requestedBy: string;
}): Promise<LifecycleRequestRecord> {
  const result = await pool.query<LifecycleRequestRecord>(
    `INSERT INTO tenant_lifecycle_requests (
       tenancy_id, property_id, unit_id, tenant_id, request_type,
       status, proposed_move_out_date, preferred_inspection_date,
       message, requested_by
     ) VALUES (
       $1, $2, $3, $4, $5, 'submitted', $6, $7, $8, $9
     )
     RETURNING ${SELECT_COLUMNS}`,
    [
      data.tenancyId, data.propertyId, data.unitId, data.tenantId,
      data.requestType, data.proposedMoveOutDate,
      data.preferredInspectionDate, data.message, data.requestedBy,
    ],
  );
  const created = result.rows[0]!;
  await insertHistory({
    requestId: created.id,
    action: 'submitted',
    previousStatus: null,
    newStatus: created.status,
    changedBy: data.requestedBy,
    changeReason: 'Tenant submitted request',
  });
  return created;
}

export async function findRequestById(
  requestId: string,
): Promise<LifecycleRequestRecord | undefined> {
  const result = await pool.query<LifecycleRequestRecord>(
    `SELECT ${SELECT_COLUMNS}
       FROM tenant_lifecycle_requests WHERE id = $1`,
    [requestId],
  );
  return result.rows[0];
}

export async function listRequestsByTenancy(
  tenancyId: string,
): Promise<LifecycleRequestRecord[]> {
  const result = await pool.query<LifecycleRequestRecord>(
    `SELECT ${SELECT_COLUMNS}
       FROM tenant_lifecycle_requests
      WHERE tenancy_id = $1
      ORDER BY created_at DESC`,
    [tenancyId],
  );
  return result.rows;
}

export async function listHistory(
  requestId: string,
): Promise<LifecycleHistoryRecord[]> {
  const result = await pool.query<LifecycleHistoryRecord>(
    `SELECT id, request_id AS "requestId", action,
            previous_status AS "previousStatus", new_status AS "newStatus",
            changed_by AS "changedBy", change_reason AS "changeReason",
            created_at AS "createdAt"
       FROM tenant_lifecycle_request_history
      WHERE request_id = $1
      ORDER BY created_at ASC`,
    [requestId],
  );
  return result.rows;
}

export async function withdrawRequest(
  requestId: string,
  withdrawnBy: string,
): Promise<LifecycleRequestRecord | undefined> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<LifecycleRequestRecord>(
      `UPDATE tenant_lifecycle_requests
          SET status = 'withdrawn', withdrawn_at = NOW()
        WHERE id = $1 AND requested_by = $2
          AND status IN ('submitted', 'under_review')
        RETURNING ${SELECT_COLUMNS}`,
      [requestId, withdrawnBy],
    );
    const row = updated.rows[0];
    if (row) {
      await client.query(
        `INSERT INTO tenant_lifecycle_request_history
           (request_id, action, previous_status, new_status, changed_by, change_reason)
         VALUES ($1, 'withdrawn', 'submitted', 'withdrawn', $2, 'Withdrawn by tenant')`,
        [requestId, withdrawnBy],
      );
    }
    await client.query('COMMIT');
    return row;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function insertHistory(data: {
  requestId: string;
  action: string;
  previousStatus: LifecycleRequestStatus | null;
  newStatus: LifecycleRequestStatus;
  changedBy: string;
  changeReason: string | null;
}): Promise<void> {
  await pool.query(
    `INSERT INTO tenant_lifecycle_request_history
       (request_id, action, previous_status, new_status, changed_by, change_reason)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      data.requestId, data.action, data.previousStatus,
      data.newStatus, data.changedBy, data.changeReason,
    ],
  );
}

export type DepositSettlementInfo = {
  depositAmount: number;
  depositPaid: boolean;
  depositHeldBy: string | null;
  depositSchemeReference: string | null;
  currency: string | null;
};

// Authoritative, tenant-permitted deposit information. Exposes only the
// tenant's own deposit terms — never landlord-private accounting.
export async function findDepositSettlement(
  tenancyId: string,
): Promise<DepositSettlementInfo | null> {
  const result = await pool.query<DepositSettlementInfo>(
    `SELECT deposit_amount AS "depositAmount",
            deposit_paid AS "depositPaid",
            deposit_held_by AS "depositHeldBy",
            deposit_scheme_reference AS "depositSchemeReference",
            NULL AS currency
       FROM tenancies WHERE id = $1`,
    [tenancyId],
  );
  return result.rows[0] ?? null;
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === '23505'
  );
}