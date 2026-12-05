// Service marketplace repository (Task 13.5).
// Scoped SQL for the unified request + quotation engine. All multi-statement
// writes accept the caller's PoolClient so business change, history trigger and
// outbox event share one transaction boundary.
import { pool } from '../../db/pool.js';
import type { PoolClient } from 'pg';
import type { ProviderContext } from '../provider/provider.types.js';
import type {
  ServiceCategory,
  ServiceDomain,
  ServiceQuotation,
  ServiceQuotationItem,
  ServiceRequest,
  ServiceRequestAttachment,
  ServiceRequestDetails,
  ServiceRequestHistoryEntry,
  ServiceRequestStatus,
  ServiceQuotationStatus,
} from './marketplace.types.js';

// ---------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------
export async function listCategories(domain?: ServiceDomain): Promise<ServiceCategory[]> {
  const params: unknown[] = [];
  const where = ['is_active = TRUE'];
  if (domain) {
    params.push(domain);
    where.push(`domain = $${params.length}::service_domain`);
  }
  const r = await pool.query(
    `SELECT id, domain::text AS domain, name, description, is_active AS "isActive", sort_order AS "sortOrder"
       FROM service_categories WHERE ${where.join(' AND ')}
      ORDER BY domain, sort_order, name`,
    params,
  );
  return r.rows as ServiceCategory[];
}

export async function findCategoryById(id: string): Promise<ServiceCategory | null> {
  const r = await pool.query(
    `SELECT id, domain::text AS domain, name, description, is_active AS "isActive", sort_order AS "sortOrder"
       FROM service_categories WHERE id = $1 AND is_active = TRUE`,
    [id],
  );
  return (r.rows[0] as ServiceCategory) ?? null;
}

// ---------------------------------------------------------------------------
// Requests — create / read
// ---------------------------------------------------------------------------
export interface CreateRequestRow {
  idempotencyKey: string | null;
  idempotencyPayloadHash: string | null;
  categoryId: string;
  domain: ServiceDomain;
  customerUserId: string;
  title: string | null;
  description: string;
  details: ServiceRequestDetails;
  savedLocationId: string | null;
  serviceAddress: string | null;
  serviceCounty: string | null;
  serviceCity: string | null;
  serviceLatitude: string | null;
  serviceLongitude: string | null;
  preferredDateTime: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  targetProviderProfileId?: string | null;
  createdBy: string;
}

export async function insertRequest(client: PoolClient, row: CreateRequestRow): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO service_requests
       (idempotency_key, idempotency_payload_hash, category_id, domain, customer_user_id, title, description, details,
        saved_location_id, service_address, service_county, service_city,
        service_latitude, service_longitude, preferred_date_time,
        contact_name, contact_phone, contact_email, targeted_provider_profile_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
     RETURNING id`,
    [
      row.idempotencyKey, row.idempotencyPayloadHash, row.categoryId, row.domain,
      row.customerUserId, row.title, row.description,
      JSON.stringify(row.details), row.savedLocationId, row.serviceAddress,
      row.serviceCounty, row.serviceCity, row.serviceLatitude, row.serviceLongitude,
      row.preferredDateTime, row.contactName, row.contactPhone,
      row.contactEmail, row.targetProviderProfileId ?? null, row.createdBy,
    ],
  );
  return r.rows[0]!;
}

export async function findRequestByIdempotencyKey(
  userId: string,
  idempotencyKey: string,
): Promise<{ request: ServiceRequest; payloadHash: string | null } | null> {
  const result = await pool.query(
    `${REQUEST_SELECT} WHERE sr.customer_user_id = $1 AND sr.idempotency_key = $2`,
    [userId, idempotencyKey],
  );
  const row = result.rows[0] as Record<string, unknown> | undefined;
  return row
    ? {
        request: mapRequest(row),
        payloadHash: (row.idempotencyPayloadHash as string | null) ?? null,
      }
    : null;
}

function mapRequest(row: Record<string, unknown>): ServiceRequest {
  return {
    id: row.id as string,
    categoryId: row.categoryId as string,
    categoryName: row.categoryName as string,
    domain: row.domain as ServiceDomain,
    customerUserId: row.customerUserId as string,
    status: row.status as ServiceRequestStatus,
    title: (row.title as string) ?? null,
    description: row.description as string,
    details: (row.details as ServiceRequestDetails) ?? {},
    savedLocationId: (row.savedLocationId as string) ?? null,
    serviceAddress: (row.serviceAddress as string) ?? null,
    serviceCounty: (row.serviceCounty as string) ?? null,
    serviceCity: (row.serviceCity as string) ?? null,
    serviceLatitude: (row.serviceLatitude as string) ?? null,
    serviceLongitude: (row.serviceLongitude as string) ?? null,
    preferredDateTime: (row.preferredDateTime as string) ?? null,
    contactName: (row.contactName as string) ?? null,
    contactPhone: (row.contactPhone as string) ?? null,
    contactEmail: (row.contactEmail as string) ?? null,
    acceptedQuotationId: (row.acceptedQuotationId as string) ?? null,
    assignedProviderId: (row.assignedProviderId as string) ?? null,
    targetedProviderProfileId: (row.targetedProviderProfileId as string) ?? null,
    scheduledAt: (row.scheduledAt as string) ?? null,
    startedAt: (row.startedAt as string) ?? null,
    completedAt: (row.completedAt as string) ?? null,
    cancelledAt: (row.cancelledAt as string) ?? null,
    cancellationReason: (row.cancellationReason as string) ?? null,
    createdBy: row.createdBy as string,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  };
}

const REQUEST_SELECT = `
  SELECT sr.id, sr.category_id AS "categoryId", sc.name AS "categoryName",
         sr.domain::text AS domain, sr.customer_user_id AS "customerUserId",
         sr.idempotency_payload_hash AS "idempotencyPayloadHash",
         sr.status::text AS status, sr.title, sr.description, sr.details,
         sr.saved_location_id AS "savedLocationId", sr.service_address AS "serviceAddress",
         sr.service_county AS "serviceCounty", sr.service_city AS "serviceCity",
         sr.service_latitude AS "serviceLatitude", sr.service_longitude AS "serviceLongitude",
         sr.preferred_date_time AS "preferredDateTime", sr.contact_name AS "contactName",
         sr.contact_phone AS "contactPhone", sr.contact_email AS "contactEmail",
         sr.accepted_quotation_id AS "acceptedQuotationId", sr.assigned_provider_id AS "assignedProviderId",
         sr.targeted_provider_profile_id AS "targetedProviderProfileId",
         sr.scheduled_at AS "scheduledAt", sr.started_at AS "startedAt", sr.completed_at AS "completedAt",
         sr.cancelled_at AS "cancelledAt", sr.cancellation_reason AS "cancellationReason",
         sr.created_by AS "createdBy", sr.created_at AS "createdAt", sr.updated_at AS "updatedAt"
  FROM service_requests sr
  JOIN service_categories sc ON sc.id = sr.category_id`;

export async function findRequestById(id: string): Promise<ServiceRequest | null> {
  const r = await pool.query(`${REQUEST_SELECT} WHERE sr.id = $1`, [id]);
  return r.rows[0] ? mapRequest(r.rows[0]) : null;
}

export interface CustomerListFilters {
  status?: ServiceRequestStatus;
  domain?: ServiceDomain;
  limit: number;
  offset: number;
}

export async function listCustomerRequests(
  userId: string,
  filters: CustomerListFilters,
): Promise<{ rows: ServiceRequest[]; total: number }> {
  const where = [`sr.customer_user_id = $1`];
  const params: unknown[] = [userId];
  if (filters.status) {
    params.push(filters.status);
    where.push(`sr.status = $${params.length}::service_request_status`);
  }
  if (filters.domain) {
    params.push(filters.domain);
    where.push(`sr.domain = $${params.length}::service_domain`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const countR = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM service_requests sr ${whereSql}`,
    params,
  );
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `${REQUEST_SELECT} ${whereSql} ORDER BY sr.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: r.rows.map(mapRequest), total: Number(countR.rows[0]!.count) };
}

export async function listQuotationsForRequest(requestId: string): Promise<ServiceQuotation[]> {
  const r = await pool.query(
    `SELECT q.id, q.service_request_id AS "serviceRequestId", q.provider_profile_id AS "providerProfileId",
            sp.business_name AS "providerName", q.version_number AS "versionNumber", q.status::text AS status,
            q.currency, q.subtotal_amount::text AS "subtotalAmount", q.total_amount::text AS "totalAmount",
            q.estimated_start AS "estimatedStart", q.estimated_completion AS "estimatedCompletion",
            q.valid_until AS "validUntil", q.terms, q.notes, q.supersedes_id AS "supersedesId",
            q.created_by AS "createdBy", q.created_at AS "createdAt", q.updated_at AS "updatedAt"
       FROM service_quotations q
       LEFT JOIN specialized_profiles sp ON sp.id = q.provider_profile_id
      WHERE q.service_request_id = $1
      ORDER BY q.created_at ASC`,
    [requestId],
  );
  const quotations = r.rows as unknown as ServiceQuotation[];
  for (const q of quotations) {
    q.items = await listQuotationItems(q.id);
  }
  return quotations;
}

export async function listQuotationItems(quotationId: string): Promise<ServiceQuotationItem[]> {
  const r = await pool.query(
    `SELECT id, description, quantity::text AS quantity, unit_price::text AS "unitPrice",
            amount::text AS amount, sort_order AS "sortOrder"
       FROM service_quotation_items WHERE quotation_id = $1 ORDER BY sort_order, id`,
    [quotationId],
  );
  return r.rows as ServiceQuotationItem[];
}

export async function listAttachments(requestId: string): Promise<ServiceRequestAttachment[]> {
  const r = await pool.query(
    `SELECT id, document_id AS "documentId", kind, uploaded_by AS "uploadedBy",
            file_name AS "fileName", mime_type AS "mimeType", file_size AS "fileSize",
            created_at AS "createdAt"
       FROM service_request_attachments
      WHERE service_request_id = $1 AND storage_key IS NOT NULL
      ORDER BY created_at`,
    [requestId],
  );
  return r.rows as ServiceRequestAttachment[];
}

export interface MarketplaceAttachment {
  id: string;
  documentId: string;
  serviceRequestId: string;
  uploadedBy: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

export async function insertAttachment(
  client: PoolClient,
  input: Omit<MarketplaceAttachment, 'id' | 'serviceRequestId'> & {
    serviceRequestId: string;
    fileHash: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO service_request_attachments
       (service_request_id, document_id, uploaded_by, storage_key, file_name, mime_type, file_size, file_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      input.serviceRequestId, input.documentId, input.uploadedBy, input.storageKey,
      input.fileName, input.mimeType, input.fileSize, input.fileHash,
    ],
  );
}

export async function findAttachmentById(id: string): Promise<MarketplaceAttachment | null> {
  const result = await pool.query(
    `SELECT id, document_id AS "documentId", service_request_id AS "serviceRequestId",
            uploaded_by AS "uploadedBy", storage_key AS "storageKey",
            file_name AS "fileName", mime_type AS "mimeType", file_size AS "fileSize"
       FROM service_request_attachments WHERE id = $1 AND storage_key IS NOT NULL`,
    [id],
  );
  return (result.rows[0] as MarketplaceAttachment | undefined) ?? null;
}

export async function findAttachmentByHash(
  requestId: string,
  userId: string,
  fileHash: string,
): Promise<ServiceRequestAttachment | null> {
  const result = await pool.query(
    `SELECT id, document_id AS "documentId", kind, uploaded_by AS "uploadedBy",
            file_name AS "fileName", mime_type AS "mimeType", file_size AS "fileSize",
            created_at AS "createdAt"
       FROM service_request_attachments
      WHERE service_request_id = $1 AND uploaded_by = $2 AND file_hash = $3`,
    [requestId, userId, fileHash],
  );
  return (result.rows[0] as ServiceRequestAttachment | undefined) ?? null;
}

export async function getOperationsHandoff(requestId: string) {
  const result = await pool.query<{
    status: 'pending' | 'processing' | 'failed' | 'completed' | 'permanent_failure';
    attempts: number;
    completedAt: Date | null;
  }>(
    `SELECT status, attempts, completed_at AS "completedAt"
       FROM marketplace_operations_handoffs WHERE service_request_id = $1`,
    [requestId],
  );
  return result.rows[0] ?? null;
}

export async function completeOperationsHandoff(requestId: string, jobId: string): Promise<void> {
  await pool.query(
    `UPDATE marketplace_operations_handoffs
        SET status = 'completed', operations_job_id = $2, completed_at = NOW(),
            locked_at = NULL, last_error = NULL, updated_at = NOW()
      WHERE service_request_id = $1`,
    [requestId, jobId],
  );
}

export async function claimOperationsHandoffs(limit: number): Promise<Array<{
  requestId: string;
  providerProfileId: string;
  attempts: number;
}>> {
  const result = await pool.query(
    `WITH ready AS (
       SELECT service_request_id
         FROM marketplace_operations_handoffs
        WHERE (status IN ('pending', 'failed') AND next_attempt_at <= NOW())
           OR (status = 'processing' AND locked_at < NOW() - INTERVAL '5 minutes')
        ORDER BY next_attempt_at, created_at
        FOR UPDATE SKIP LOCKED
        LIMIT $1
     )
     UPDATE marketplace_operations_handoffs h
        SET status = 'processing', attempts = h.attempts + 1,
            locked_at = NOW(), updated_at = NOW()
       FROM ready
      WHERE h.service_request_id = ready.service_request_id
      RETURNING h.service_request_id AS "requestId",
                h.provider_profile_id AS "providerProfileId", h.attempts`,
    [limit],
  );
  return result.rows;
}

export async function failOperationsHandoff(
  requestId: string,
  attempts: number,
  error: string,
  permanent: boolean,
): Promise<void> {
  const delaySeconds = Math.min(300, 2 ** Math.min(attempts, 8));
  await pool.query(
    `UPDATE marketplace_operations_handoffs
        SET status = $4, next_attempt_at = NOW() + ($2 * INTERVAL '1 second'),
            locked_at = NULL, last_error = $3, updated_at = NOW()
      WHERE service_request_id = $1 AND status = 'processing'`,
    [requestId, delaySeconds, error.slice(0, 1000), permanent ? 'permanent_failure' : 'failed'],
  );
}

export async function listFailedOperationsHandoffs(limit: number, offset: number) {
  const result = await pool.query<{
    requestId: string;
    providerProfileId: string;
    status: 'failed' | 'permanent_failure';
    attempts: number;
    lastError: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>(
    `SELECT h.service_request_id AS "requestId",
            h.provider_profile_id AS "providerProfileId", h.status,
            h.attempts, h.last_error AS "lastError",
            h.created_at AS "createdAt", h.updated_at AS "updatedAt"
       FROM marketplace_operations_handoffs h
       JOIN service_requests sr ON sr.id = h.service_request_id
      WHERE h.status IN ('failed', 'permanent_failure')
        AND sr.status = 'accepted'
        AND sr.assigned_provider_id = h.provider_profile_id
        AND EXISTS (
          SELECT 1 FROM service_quotations q
           WHERE q.id = sr.accepted_quotation_id
             AND q.service_request_id = sr.id
             AND q.provider_profile_id = h.provider_profile_id
             AND q.status = 'accepted'
        )
      ORDER BY h.updated_at ASC, h.created_at ASC
      LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return result.rows;
}

export async function countFailedOperationsHandoffs(): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM marketplace_operations_handoffs h
       JOIN service_requests sr ON sr.id = h.service_request_id
      WHERE h.status IN ('failed', 'permanent_failure')
        AND sr.status = 'accepted'
        AND sr.assigned_provider_id = h.provider_profile_id
        AND EXISTS (
          SELECT 1 FROM service_quotations q
           WHERE q.id = sr.accepted_quotation_id
             AND q.service_request_id = sr.id
             AND q.provider_profile_id = h.provider_profile_id
             AND q.status = 'accepted'
        )`,
  );
  return Number(result.rows[0]!.count);
}

export async function lockOperationsHandoffForRecovery(
  client: PoolClient,
  requestId: string,
): Promise<{
  status: 'failed' | 'permanent_failure' | 'pending' | 'processing' | 'completed';
  attempts: number;
  providerProfileId: string;
  requestStatus: string;
  assignedProviderId: string | null;
  quotationStatus: string | null;
  quotationProviderId: string | null;
} | null> {
  const result = await client.query(
    `SELECT h.status, h.attempts,
            h.provider_profile_id AS "providerProfileId",
            sr.status::text AS "requestStatus",
            sr.assigned_provider_id AS "assignedProviderId",
            q.status::text AS "quotationStatus",
            q.provider_profile_id AS "quotationProviderId"
       FROM marketplace_operations_handoffs h
       JOIN service_requests sr ON sr.id = h.service_request_id
       LEFT JOIN service_quotations q ON q.id = sr.accepted_quotation_id
      WHERE h.service_request_id = $1
      FOR UPDATE OF h, sr`,
    [requestId],
  );
  const handoff = result.rows[0];
  return handoff ?? null;
}

export async function listHistory(requestId: string): Promise<ServiceRequestHistoryEntry[]> {
  const r = await pool.query(
    `SELECT id, action, previous_status AS "previousStatus", new_status::text AS "newStatus",
            changed_by AS "changedBy", change_reason AS "changeReason", metadata, created_at AS "createdAt"
       FROM service_request_history WHERE service_request_id = $1 ORDER BY created_at ASC`,
    [requestId],
  );
  return r.rows as unknown as ServiceRequestHistoryEntry[];
}

export async function getRequestDetail(id: string): Promise<ServiceRequest | null> {
  const request = await findRequestById(id);
  if (!request) return null;
  const [quotations, attachments, history] = await Promise.all([
    listQuotationsForRequest(id),
    listAttachments(id),
    listHistory(id),
  ]);
  return { ...request, quotations, attachments, history };
}

// ---------------------------------------------------------------------------
// Status transitions (concurrency-safe)
// ---------------------------------------------------------------------------
export async function updateRequestStatus(
  client: PoolClient,
  input: {
    requestId: string;
    expectedFrom: ServiceRequestStatus;
    toStatus: ServiceRequestStatus;
    actorUserId: string;
    reason?: string | null;
    extra?: { scheduledAt?: string; startedAt?: string; completedAt?: string };
  },
): Promise<{ id: string; status: ServiceRequestStatus }> {
  const assignments = [`status = $2::service_request_status`, 'updated_by = $3', 'updated_at = NOW()'];
  const values: unknown[] = [input.requestId, input.toStatus, input.actorUserId];
  let idx = 4;
  if (input.reason != null) {
    assignments.push(`cancellation_reason = $${idx++}`);
    values.push(input.reason);
  }
  if (input.toStatus === 'cancelled') {
    assignments.push('cancelled_at = NOW()', 'cancelled_by = $3');
  }
  if (input.extra?.scheduledAt) {
    assignments.push(`scheduled_at = $${idx++}`);
    values.push(input.extra.scheduledAt);
  }
  if (input.extra?.startedAt) {
    assignments.push(`started_at = $${idx++}`);
    values.push(input.extra.startedAt);
  }
  if (input.extra?.completedAt) {
    assignments.push(`completed_at = $${idx++}`);
    values.push(input.extra.completedAt);
  }
  values.push(input.expectedFrom);
  const r = await client.query<{ id: string; status: ServiceRequestStatus }>(
    `UPDATE service_requests SET ${assignments.join(', ')}
      WHERE id = $1 AND status = $${idx}::service_request_status
      RETURNING id, status::text AS status`,
    values,
  );
  if (r.rows.length === 0) {
    const err = new Error('Request status changed concurrently') as Error & { code?: string };
    err.code = 'CONFLICT';
    throw err;
  }
  return r.rows[0]!;
}

export async function insertHistory(
  client: PoolClient,
  input: {
    requestId: string;
    action: string;
    previousStatus: ServiceRequestStatus | null;
    newStatus: ServiceRequestStatus;
    changedBy: string;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO service_request_history
       (service_request_id, action, previous_status, new_status, changed_by, change_reason, metadata)
     VALUES ($1,$2,$3::service_request_status,$4::service_request_status,$5,$6,$7::jsonb)`,
    [
      input.requestId, input.action, input.previousStatus, input.newStatus,
      input.changedBy, input.reason ?? null, JSON.stringify(input.metadata ?? {}),
    ],
  );
}

// ---------------------------------------------------------------------------
// Quotations
// ---------------------------------------------------------------------------
export async function findLiveQuotation(
  requestId: string,
  providerProfileId: string,
): Promise<{ id: string; versionNumber: number } | null> {
  const r = await pool.query<{ id: string; versionNumber: number }>(
    `SELECT id, version_number AS "versionNumber" FROM service_quotations
      WHERE service_request_id = $1 AND provider_profile_id = $2
        AND status IN ('submitted','revised')`,
    [requestId, providerProfileId],
  );
  return r.rows[0] ?? null;
}

export async function maxQuotationVersion(
  client: PoolClient,
  requestId: string,
  providerProfileId: string,
): Promise<number> {
  const r = await client.query<{ v: string }>(
    `SELECT COALESCE(MAX(version_number), 0)::text AS v FROM service_quotations
      WHERE service_request_id = $1 AND provider_profile_id = $2`,
    [requestId, providerProfileId],
  );
  return Number(r.rows[0]!.v);
}

export interface InsertQuotationRow {
  serviceRequestId: string;
  providerProfileId: string;
  versionNumber: number;
  currency: string;
  subtotalAmount: string;
  totalAmount: string;
  estimatedStart: string | null;
  estimatedCompletion: string | null;
  validUntil: string;
  terms: string | null;
  notes: string | null;
  supersedesId: string | null;
  createdBy: string;
}

export async function insertQuotation(
  client: PoolClient,
  row: InsertQuotationRow,
): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO service_quotations
       (service_request_id, provider_profile_id, version_number, currency,
        subtotal_amount, total_amount, estimated_start, estimated_completion,
        valid_until, terms, notes, supersedes_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id`,
    [
      row.serviceRequestId, row.providerProfileId, row.versionNumber, row.currency,
      row.subtotalAmount, row.totalAmount, row.estimatedStart, row.estimatedCompletion,
      row.validUntil, row.terms, row.notes, row.supersedesId, row.createdBy,
    ],
  );
  return r.rows[0]!;
}

export async function insertQuotationItems(
  client: PoolClient,
  quotationId: string,
  items: Array<{ description: string; quantity: string; unitPrice: string; amount: string; sortOrder: number }>,
): Promise<void> {
  for (const it of items) {
    await client.query(
      `INSERT INTO service_quotation_items (quotation_id, description, quantity, unit_price, amount, sort_order)
       VALUES ($1,$2,$3::numeric,$4::numeric,$5::numeric,$6)`,
      [quotationId, it.description, it.quantity, it.unitPrice, it.amount, it.sortOrder],
    );
  }
}

export async function findQuotationById(
  id: string,
): Promise<{ id: string; serviceRequestId: string; providerProfileId: string; status: ServiceQuotationStatus; versionNumber: number } | null> {
  const r = await pool.query(
    `SELECT id, service_request_id AS "serviceRequestId", provider_profile_id AS "providerProfileId",
            status::text AS status, version_number AS "versionNumber"
       FROM service_quotations WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

// Provider inbox: open/quoted requests matching an offered category and service area.
export async function listProviderInbox(
  context: ProviderContext,
  filters: { domain?: ServiceDomain; limit: number; offset: number },
): Promise<{ rows: ServiceRequest[]; total: number }> {
  const profileIds = context.effectiveProfileIds;
  if (profileIds.length === 0) return { rows: [], total: 0 };

  const params: unknown[] = [profileIds];
  const conditions = [
    `(sr.assigned_provider_id = ANY($1::uuid[]) OR (
      sr.status IN ('open','quoted')
      AND (sr.targeted_provider_profile_id IS NULL
           OR sr.targeted_provider_profile_id = ANY($1::uuid[]))
      AND EXISTS (
        SELECT 1 FROM provider_service_offerings o
         WHERE o.specialized_profile_id = ANY($1::uuid[])
           AND o.category_id = sr.category_id
           AND o.domain = sr.domain
           AND (o.status = 'active'
                OR (o.status = 'unavailable' AND o.temporary_unavailable_to IS NOT NULL
                    AND o.temporary_unavailable_to < CURRENT_DATE))
      )
      AND (
        NOT EXISTS (
          SELECT 1 FROM provider_service_areas psa
           WHERE psa.specialized_profile_id = ANY($1::uuid[]) AND psa.is_active
        )
        OR EXISTS (
          SELECT 1 FROM provider_service_areas psa
           WHERE psa.specialized_profile_id = ANY($1::uuid[]) AND psa.is_active
             AND ((psa.county IS NOT NULL AND psa.county = sr.service_county)
                  OR (psa.city IS NOT NULL AND psa.city = sr.service_city))
        )
      )
    ))`,
  ];
  if (filters.domain) {
    params.push(filters.domain);
    conditions.push(`sr.domain = $${params.length}::service_domain`);
  }
  const whereSql = `WHERE ${conditions.join(' AND ')}`;
  const countR = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM service_requests sr ${whereSql}`,
    params,
  );
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `${REQUEST_SELECT} ${whereSql} ORDER BY sr.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows: r.rows.map(mapRequest), total: Number(countR.rows[0]!.count) };
}

export async function providerCanReceiveTargetedRequest(
  client: PoolClient,
  input: {
    profileId: string;
    categoryId: string;
    domain: ServiceDomain;
    county: string | null;
    city: string | null;
    latitude: string | null;
    longitude: string | null;
  },
): Promise<boolean> {
  const result = await client.query<{ eligible: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM specialized_profiles sp
         JOIN users u ON u.id = sp.user_id
         JOIN provider_service_offerings o
           ON o.specialized_profile_id = sp.id
          AND o.category_id = $2 AND o.domain = $3::service_domain
          AND o.status = 'active'
         JOIN service_categories sc
           ON sc.id = o.category_id AND sc.is_active = TRUE
        WHERE sp.id = $1 AND sp.verification_status = 'approved'
          AND u.is_active = TRUE AND u.account_status = 'active'
          AND EXISTS (
            SELECT 1
              FROM provider_service_areas psa
             WHERE psa.specialized_profile_id = sp.id
               AND psa.is_active = TRUE
               AND (psa.offering_id IS NULL OR psa.offering_id = o.id)
               AND (
                 ($5::text IS NOT NULL AND $6::text IS NOT NULL
                   AND psa.latitude IS NOT NULL AND psa.longitude IS NOT NULL
                   AND psa.radius_km IS NOT NULL
                   AND 6371 * acos(LEAST(1, GREATEST(-1,
                     cos(radians($5::double precision)) *
                     cos(radians(psa.latitude::double precision)) *
                     cos(radians(psa.longitude::double precision) - radians($6::double precision)) +
                     sin(radians($5::double precision)) *
                     sin(radians(psa.latitude::double precision))
                   ))) <= psa.radius_km)
                 OR (($4::text IS NOT NULL AND psa.county ILIKE $4)
                   OR ($7::text IS NOT NULL AND psa.city ILIKE $7))
               )
          )
     ) AS eligible`,
    [
      input.profileId,
      input.categoryId,
      input.domain,
      input.county ? `%${input.county}%` : null,
      input.latitude,
      input.longitude,
      input.city ? `%${input.city}%` : null,
    ],
  );
  return result.rows[0]?.eligible === true;
}

export async function providerCanServeRequest(
  profileIds: string[],
  request: Pick<ServiceRequest, 'categoryId' | 'domain' | 'serviceCounty' | 'serviceCity'> &
    Partial<Pick<ServiceRequest, 'targetedProviderProfileId'>>,
): Promise<boolean> {
  if (profileIds.length === 0) return false;
  const result = await pool.query<{ eligible: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM provider_service_offerings o
        WHERE o.specialized_profile_id = ANY($1::uuid[])
          AND ($6::uuid IS NULL OR o.specialized_profile_id = $6)
          AND o.category_id = $2
          AND o.domain = $3::service_domain
          AND (o.status = 'active'
               OR (o.status = 'unavailable' AND o.temporary_unavailable_to IS NOT NULL
                   AND o.temporary_unavailable_to < CURRENT_DATE))
          AND (
            NOT EXISTS (
              SELECT 1 FROM provider_service_areas psa
               WHERE psa.specialized_profile_id = ANY($1::uuid[]) AND psa.is_active
            )
            OR EXISTS (
              SELECT 1 FROM provider_service_areas psa
               WHERE psa.specialized_profile_id = ANY($1::uuid[]) AND psa.is_active
                 AND ((psa.county IS NOT NULL AND psa.county = $4)
                      OR (psa.city IS NOT NULL AND psa.city = $5))
            )
          )
     ) AS eligible`,
    [
      profileIds,
      request.categoryId,
      request.domain,
      request.serviceCounty,
      request.serviceCity,
      request.targetedProviderProfileId ?? null,
    ],
  );
  return result.rows[0]?.eligible === true;
}
