// Service marketplace service (Task 13.5).
// Customer request lifecycle + provider quotation engine with atomic,
// row-locked quotation acceptance. Business change, history and outbox events
// share one transaction. Catalogue prices are indicative only; the accepted
// quotation is the binding commercial artefact.
import type { PoolClient } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { transaction } from '../../db/tx.js';
import { pool } from '../../db/pool.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors.js';
import * as authorization from '../auth/authorization.service.js';
import { resolveProviderContext } from '../provider/provider.authorization.js';
import * as cleaningOperations from '../cleaning-operations/cleaning-operations.service.js';
import * as finishingOperations from '../finishing-operations/finishing-operations.service.js';
import * as garbageOperations from '../garbage/garbage.service.js';
import * as homeMaintenanceOperations from '../home-maintenance/home-maintenance.service.js';
import * as installationOperations from '../installation-operations/installation-operations.service.js';
import * as laundryOperations from '../laundry/laundry.service.js';
import * as movingOperations from '../moving/moving.service.js';
import {
  enqueueOutboxEventTransactional,
  classifyEventType,
} from '../auth/transactional-outbox.service.js';
import type {
  AcceptQuotationInput,
  CreateServiceRequestInput,
  ServiceRequestListQuery,
  SubmitQuotationInput,
} from './marketplace.schemas.js';
import type {
  ServiceDomain,
  ServiceQuotationStatus,
  ServiceRequestAttachment,
  ServiceRequest,
  ServiceRequestStatus,
} from './marketplace.types.js';
import { assertQuotable } from './marketplace.lifecycle.js';
import { isHouseSeekerPersonalRequest } from './marketplace.authorization.js';
import * as repo from './marketplace.repository.js';
import {
  deletePrivateDocument,
  putPrivateDocument,
  signedPrivateDocumentUrl,
} from '../profile/private-document-storage.service.js';

function money(value: number): string {
  return value.toFixed(2);
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalizeJson(entry)]),
    );
  }
  return value;
}

function requestPayloadFingerprint(input: CreateServiceRequestInput): string {
  const payload = {
    categoryId: input.categoryId,
    targetProviderProfileId: input.targetProviderProfileId ?? null,
    title: input.title ?? null,
    description: input.description,
    details: input.details,
    savedLocationId: input.savedLocationId ?? null,
    serviceAddress: input.serviceAddress ?? null,
    serviceCounty: input.serviceCounty ?? null,
    serviceCity: input.serviceCity ?? null,
    serviceLatitude: input.serviceLatitude ?? null,
    serviceLongitude: input.serviceLongitude ?? null,
    preferredDateTime: input.preferredDateTime ?? null,
    contactName: input.contactName ?? null,
    contactPhone: input.contactPhone ?? null,
    contactEmail: input.contactEmail ?? null,
  };
  return createHash('sha256')
    .update(JSON.stringify(canonicalizeJson(payload)))
    .digest('hex');
}

type OperationsWorkflow =
  | 'cleaning'
  | 'finishing'
  | 'garbage'
  | 'home_maintenance'
  | 'installation'
  | 'laundry'
  | 'moving';

function operationsTableForDomain(domain: string): {
  workflow: OperationsWorkflow;
  table: string;
} | null {
  switch (domain) {
    case 'cleaning':
    case 'landscaping':
    case 'pest_control':
      return { workflow: 'cleaning', table: 'cleaning_jobs' };
    case 'finishing':
    case 'painting':
    case 'roofing':
    case 'flooring':
    case 'tiling':
      return { workflow: 'finishing', table: 'finishing_jobs' };
    case 'garbage':
      return { workflow: 'garbage', table: 'garbage_jobs' };
    case 'plumbing':
    case 'electrical':
    case 'hvac':
    case 'carpentry':
    case 'appliances':
    case 'general':
      return { workflow: 'home_maintenance', table: 'home_maintenance_jobs' };
    case 'networking':
    case 'solar':
    case 'technical_installation':
      return { workflow: 'installation', table: 'installation_jobs' };
    case 'laundry':
      return { workflow: 'laundry', table: 'laundry_orders' };
    case 'moving':
      return { workflow: 'moving', table: 'moving_jobs' };
    default:
      return null;
  }
}

async function findOperationsJobReference(
  request: ServiceRequest,
): Promise<{
  id: string;
  status: string;
  customerConfirmationStatus: string;
  workflow: OperationsWorkflow;
} | null> {
  const operations = operationsTableForDomain(request.domain);
  if (!operations) return null;
  const result = await pool.query<{
    id: string;
    status: string;
    customerConfirmationStatus: string;
  }>(
    `SELECT id, status::text AS status,
            customer_confirmation_status AS "customerConfirmationStatus"
       FROM ${operations.table} WHERE service_request_id = $1 LIMIT 1`,
    [request.id],
  );
  const job = result.rows[0];
  return job ? { ...job, workflow: operations.workflow } : null;
}

// ---------------------------------------------------------------------------
// Catalogue (customer browse)
// ---------------------------------------------------------------------------
export async function browseCategories(domain?: ServiceDomain) {
  const categories = await repo.listCategories(domain);
  return { categories };
}

// ---------------------------------------------------------------------------
// Customer request lifecycle
// ---------------------------------------------------------------------------
export async function createRequest(userId: string, input: CreateServiceRequestInput): Promise<ServiceRequest> {
  const category = await repo.findCategoryById(input.categoryId);
  if (!category) throw new ValidationError('Unknown or inactive service category');
  if (!(await authorization.hasPlatformRole(userId, 'house_seeker'))) {
    throw new ForbiddenError(
      'Marketplace requests need an active tenancy or authorized property context, which is not linked to requests yet',
    );
  }
  const payloadHash = requestPayloadFingerprint(input);
  const findIdempotentRequest = async () => {
    if (!input.idempotencyKey) return null;
    const previous = await repo.findRequestByIdempotencyKey(userId, input.idempotencyKey);
    if (!previous) return null;
    if (previous.payloadHash && previous.payloadHash !== payloadHash) {
      throw new ConflictError('This idempotency key was already used for a different request');
    }
    const detail = await repo.getRequestDetail(previous.request.id);
    if (!detail) throw new NotFoundError('Previously created request not found');
    return detail;
  };
  if (input.idempotencyKey) {
    const previous = await findIdempotentRequest();
    if (previous) return previous;
  }
  if (
    !isHouseSeekerPersonalRequest(
      category.id,
      category.domain,
      input.details,
    )
  ) {
    throw new ForbiddenError(
      'This service requires an authorized property or landlord approval workflow',
    );
  }
  if (!input.savedLocationId) {
    throw new ForbiddenError(
      'Select a saved personal residential location for this request',
    );
  }

  let id: string;
  try {
    id = await transaction(async (client) => {
      let savedLocation: {
        id: string;
        formatted_address: string | null;
        county: string | null;
        city: string | null;
        latitude: string | null;
        longitude: string | null;
      } | null = null;
      if (input.savedLocationId) {
        const locationResult = await client.query<{
          id: string;
          formatted_address: string | null;
          county: string | null;
          city: string | null;
          latitude: string | null;
          longitude: string | null;
        }>(
          `SELECT id, formatted_address, county, city, latitude::text, longitude::text
             FROM saved_locations
            WHERE id = $1 AND user_id = $2 AND is_active = TRUE
              AND location_type = 'personal_residential'`,
          [input.savedLocationId, userId],
        );
        savedLocation = locationResult.rows[0] ?? null;
        if (!savedLocation) {
          throw new ForbiddenError('Saved service location is unavailable to this account');
        }
      }
      if (input.targetProviderProfileId) {
        const eligible = await repo.providerCanReceiveTargetedRequest(client, {
          profileId: input.targetProviderProfileId,
          categoryId: category.id,
          domain: category.domain,
          county: savedLocation?.county ?? input.serviceCounty ?? null,
          city: savedLocation?.city ?? input.serviceCity ?? null,
          latitude: savedLocation?.latitude ?? (input.serviceLatitude != null ? String(input.serviceLatitude) : null),
          longitude: savedLocation?.longitude ?? (input.serviceLongitude != null ? String(input.serviceLongitude) : null),
        });
        if (!eligible) {
          throw new ForbiddenError(
            'The selected provider is not available for this service and location',
          );
        }
      }
      const created = await repo.insertRequest(client, {
        idempotencyKey: input.idempotencyKey ?? null,
        idempotencyPayloadHash: input.idempotencyKey ? payloadHash : null,
        categoryId: category.id,
        domain: category.domain,
        customerUserId: userId,
        title: input.title ?? null,
        description: input.description,
        details: input.details as import('./marketplace.types.js').ServiceRequestDetails,
        savedLocationId: savedLocation?.id ?? null,
        serviceAddress: savedLocation ? savedLocation.formatted_address : input.serviceAddress ?? null,
        serviceCounty: savedLocation ? savedLocation.county : input.serviceCounty ?? null,
        serviceCity: savedLocation ? savedLocation.city : input.serviceCity ?? null,
        serviceLatitude: savedLocation ? savedLocation.latitude : input.serviceLatitude != null ? String(input.serviceLatitude) : null,
        serviceLongitude: savedLocation ? savedLocation.longitude : input.serviceLongitude != null ? String(input.serviceLongitude) : null,
        preferredDateTime: input.preferredDateTime ?? null,
        contactName: input.contactName ?? null,
        contactPhone: input.contactPhone ?? null,
        contactEmail: input.contactEmail ?? null,
        targetProviderProfileId: input.targetProviderProfileId ?? null,
        createdBy: userId,
      });
      await repo.insertHistory(client, {
        requestId: created.id,
        action: 'created',
        previousStatus: null,
        newStatus: 'open',
        changedBy: userId,
      });
      if (input.targetProviderProfileId) {
        const recipients = await client.query<{
          userId: string;
          organisationId: string | null;
        }>(
          `SELECT DISTINCT recipient.id AS "userId", sp.organisation_id AS "organisationId"
             FROM specialized_profiles sp
             JOIN users owner ON owner.id = sp.user_id
             JOIN users recipient ON recipient.is_active = TRUE
                                  AND recipient.account_status = 'active'
            WHERE sp.id = $1
              AND sp.verification_status = 'approved'
              AND (
                recipient.id = owner.id
                OR recipient.id IN (
                  SELECT om.user_id
                    FROM organisation_members om
                   WHERE om.organisation_id = sp.organisation_id
                     AND om.status = 'active'
                     AND om.role IN ('owner', 'admin')
                )
              )`,
          [input.targetProviderProfileId],
        );
        const eventType = 'service_request.created';
        await enqueueOutboxEventTransactional(client, {
          idempotencyKey: `${eventType}:${created.id}`,
          eventType,
          category: 'service',
          priority: 'normal',
          recipientUserIds: recipients.rows.map((row) => row.userId),
          organisationId: recipients.rows[0]?.organisationId ?? null,
          resourceType: 'service_request',
          resourceId: created.id,
          payload: {
            requestId: created.id,
            categoryId: category.id,
            providerProfileId: input.targetProviderProfileId,
          },
          channels: ['in_app'],
          classification: classifyEventType(eventType),
        });
      }
      return created.id;
    });
  } catch (error) {
    const dbError = error as { code?: string; constraint?: string };
    if (input.idempotencyKey && dbError.code === '23505') {
      const previous = await findIdempotentRequest();
      if (previous) return previous;
    }
    throw error;
  }

  const request = await repo.getRequestDetail(id);
  if (!request) throw new NotFoundError('Request not found');
  return request;
}

async function assertPersonalRequestContext(request: ServiceRequest): Promise<void> {
  if (
    !request.savedLocationId ||
    !(await authorization.hasPlatformRole(
      request.customerUserId,
      'house_seeker',
    )) ||
    !isHouseSeekerPersonalRequest(
      request.categoryId,
      request.domain,
      request.details,
    )
  ) {
    throw new ForbiddenError(
      'This request does not have a supported personal service authorization context',
    );
  }

  const location = await pool.query(
    `SELECT 1
       FROM saved_locations
      WHERE id = $1 AND user_id = $2 AND is_active = TRUE
        AND location_type = 'personal_residential'`,
    [request.savedLocationId, request.customerUserId],
  );
  if (location.rowCount !== 1) {
    throw new ForbiddenError(
      'This request no longer has an active personal service location',
    );
  }
}

export async function listMyRequests(userId: string, query: ServiceRequestListQuery) {
  const result = await repo.listCustomerRequests(userId, {
    status: query.status,
    domain: query.domain,
    limit: query.limit,
    offset: query.offset,
  });
  return {
    ...result,
    rows: await Promise.all(result.rows.map(async (request) => ({
      ...request,
      operationsJob: await findOperationsJobReference(request),
      operationsHandoff: await repo.getOperationsHandoff(request.id),
    }))),
  };
}

async function loadOwnedRequest(userId: string, requestId: string): Promise<ServiceRequest> {
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Request not found');
  if (request.customerUserId !== userId) throw new ForbiddenError('You may not access this request');
  return request;
}

export async function getMyRequest(userId: string, requestId: string): Promise<ServiceRequest> {
  await loadOwnedRequest(userId, requestId);
  const detail = await repo.getRequestDetail(requestId);
  if (!detail) throw new NotFoundError('Request not found');
  return {
    ...detail,
    operationsJob: await findOperationsJobReference(detail),
    operationsHandoff: await repo.getOperationsHandoff(detail.id),
  };
}

async function assertAttachmentAccess(
  userId: string,
  requestId: string,
  organizationId?: string | null,
): Promise<ServiceRequest> {
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Service request not found');
  if (request.customerUserId === userId) return request;
  const context = await resolveProviderContext(userId, organizationId ?? null);
  if (
    request.assignedProviderId == null ||
    !context.effectiveProfileIds.includes(request.assignedProviderId)
  ) {
    throw new ForbiddenError('You are not authorized to access this attachment');
  }
  return request;
}

function hasExpectedFileSignature(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === 'application/pdf') return buffer.subarray(0, 5).toString() === '%PDF-';
  if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/webp') {
    return buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP';
  }
  return false;
}

export async function uploadRequestAttachment(
  userId: string,
  requestId: string,
  file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  organizationId?: string | null,
): Promise<ServiceRequestAttachment> {
  const request = await assertAttachmentAccess(userId, requestId, organizationId);
  if (request.customerUserId !== userId) {
    throw new ForbiddenError('Only the customer who created the request can upload attachments');
  }
  if (file.size < 1 || file.size > 10 * 1024 * 1024) {
    throw new ValidationError('Attachment must be between 1 byte and 10 MB');
  }
  if (!hasExpectedFileSignature(file.mimetype, file.buffer)) {
    throw new ValidationError('The uploaded file does not match its declared type');
  }

  const documentId = randomUUID();
  const storageKey = `marketplace/${requestId}/${documentId}`;
  const fileName = file.originalname.replace(/[\/\\\r\n"]/g, '_').slice(0, 255) || 'attachment';
  const fileHash = createHash('sha256').update(file.buffer).digest('hex');
  const duplicate = await repo.findAttachmentByHash(requestId, userId, fileHash);
  if (duplicate) return duplicate;
  await putPrivateDocument(storageKey, file.buffer, file.mimetype);

  try {
    await transaction((client) => repo.insertAttachment(client, {
      documentId,
      serviceRequestId: requestId,
      uploadedBy: userId,
      storageKey,
      fileName,
      mimeType: file.mimetype,
      fileSize: file.size,
      fileHash,
    }));
  } catch (error) {
    try {
      await deletePrivateDocument(storageKey);
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Attachment metadata could not be saved or cleaned up');
    }
    if ((error as { code?: string }).code === '23505') {
      const existing = await repo.findAttachmentByHash(requestId, userId, fileHash);
      if (existing) return existing;
    }
    throw error;
  }

  const detail = await repo.getRequestDetail(requestId);
  const attachment = detail?.attachments?.find((item) => item.documentId === documentId);
  if (!attachment) throw new ConflictError('Attachment was stored but could not be loaded');
  return attachment;
}

export async function getRequestAttachmentDownloadUrl(
  userId: string,
  attachmentId: string,
  organizationId?: string | null,
): Promise<{ url: string; fileName: string; mimeType: string }> {
  const attachment = await repo.findAttachmentById(attachmentId);
  if (!attachment) throw new NotFoundError('Attachment not found');
  await assertAttachmentAccess(userId, attachment.serviceRequestId, organizationId);
  return {
    url: await signedPrivateDocumentUrl(
      attachment.storageKey,
      attachment.fileName,
      attachment.mimeType,
    ),
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
  };
}

export async function cancelRequest(userId: string, requestId: string, reason?: string): Promise<ServiceRequest> {
  const request = await loadOwnedRequest(userId, requestId);
  if (!['open', 'quoted'].includes(request.status)) {
    throw new ConflictError('Only requests that have not been accepted can be cancelled here');
  }

  await transaction(async (client) => {
    const locked = await client.query<{ status: ServiceRequestStatus }>(
      `SELECT status::text AS status FROM service_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    if (!locked.rows[0] || !['open', 'quoted'].includes(locked.rows[0].status)) {
      throw new ConflictError('The request was accepted or changed and can no longer be cancelled here');
    }
    await repo.updateRequestStatus(client, {
      requestId,
      expectedFrom: locked.rows[0].status,
      toStatus: 'cancelled',
      actorUserId: userId,
      reason: reason ?? 'Cancelled by customer',
    });
    // Withdraw any live quotations so providers do not keep working a dead request.
    await client.query(
      `UPDATE service_quotations SET status = 'withdrawn'
        WHERE service_request_id = $1 AND status IN ('submitted','revised')`,
      [requestId],
    );
  });

  const detail = await repo.getRequestDetail(requestId);
  if (!detail) throw new NotFoundError('Request not found');
  return {
    ...detail,
    operationsJob: await findOperationsJobReference(detail),
    operationsHandoff: await repo.getOperationsHandoff(detail.id),
  };
}

// ---------------------------------------------------------------------------
// Provider quotation engine
// ---------------------------------------------------------------------------
async function assertProviderCanQuote(
  context: Awaited<ReturnType<typeof resolveProviderContext>>,
  profileId: string,
  request: ServiceRequest,
): Promise<void> {
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  if (!context.effectiveProfileIds.includes(profileId)) {
    throw new ForbiddenError('Profile is not in your provider context');
  }
  if (!(await repo.providerCanServeRequest([profileId], request))) {
    throw new ForbiddenError('No matching category offering or service area');
  }
}

function providerRequestView(
  request: ServiceRequest,
  profileIds: string[],
  revealPrivateDetails: boolean,
): ServiceRequest {
  const visibleProfileIds =
    revealPrivateDetails && request.assignedProviderId != null
      ? [request.assignedProviderId]
      : profileIds;
  const quotations = request.quotations?.filter((quotation) =>
    visibleProfileIds.includes(quotation.providerProfileId),
  );
  const details = revealPrivateDetails
    ? request.details
    : (({ accessInstructions: _accessInstructions, ...safeDetails }) => safeDetails)(request.details);

  return {
    ...request,
    details,
    savedLocationId: revealPrivateDetails ? request.savedLocationId : null,
    serviceAddress: revealPrivateDetails ? request.serviceAddress : null,
    serviceLatitude: revealPrivateDetails ? request.serviceLatitude : null,
    serviceLongitude: revealPrivateDetails ? request.serviceLongitude : null,
    contactName: revealPrivateDetails ? request.contactName : null,
    contactPhone: revealPrivateDetails ? request.contactPhone : null,
    contactEmail: revealPrivateDetails ? request.contactEmail : null,
    quotations,
    attachments: revealPrivateDetails ? request.attachments : undefined,
    history: revealPrivateDetails ? request.history : undefined,
  };
}

export async function listProviderInbox(userId: string, query: { domain?: ServiceDomain; organizationId?: string; limit: number; offset: number }) {
  const context = await resolveProviderContext(userId, query.organizationId ?? null);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  const result = await repo.listProviderInbox(context, { domain: query.domain, limit: query.limit, offset: query.offset });
  return {
    ...result,
    rows: await Promise.all(result.rows.map(async (request) => ({
      ...providerRequestView(
        request,
        context.effectiveProfileIds,
        request.assignedProviderId != null &&
          context.effectiveProfileIds.includes(request.assignedProviderId),
      ),
      operationsJob: await findOperationsJobReference(request),
      operationsHandoff: await repo.getOperationsHandoff(request.id),
    }))),
  };
}

export async function getProviderRequest(userId: string, requestId: string, organizationId?: string | null): Promise<ServiceRequest & { eligibleProfileIds: string[] }> {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Request not found');

  const assigned = request.assignedProviderId != null && context.effectiveProfileIds.includes(request.assignedProviderId);
  if (assigned) {
    const detail = await repo.getRequestDetail(requestId);
    return {
      ...providerRequestView(detail!, context.effectiveProfileIds, true),
      operationsJob: await findOperationsJobReference(detail!),
      operationsHandoff: await repo.getOperationsHandoff(detail!.id),
      eligibleProfileIds: context.effectiveProfileIds,
    };
  }
  // Discovery access is limited to open requests in an offered category and service area.
  assertQuotable(request.status);
  if (!(await repo.providerCanServeRequest(context.effectiveProfileIds, request))) {
    throw new ForbiddenError('Request not available to this provider');
  }
  const detail = await repo.getRequestDetail(requestId);
  return {
    ...providerRequestView(detail!, context.effectiveProfileIds, false),
    eligibleProfileIds: context.effectiveProfileIds,
  };
}

export async function createOperationsJob(
  userId: string,
  requestId: string,
  organizationId?: string | null,
): Promise<{ id: string; workflow: OperationsWorkflow; status: string }> {
  const context = await resolveProviderContext(userId, organizationId ?? null);
  if (!context.isProvider) {
    throw new ForbiddenError('No approved provider profile or organization context');
  }
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Request not found');
  if (
    request.status !== 'accepted' ||
    request.assignedProviderId == null ||
    !context.effectiveProfileIds.includes(request.assignedProviderId)
  ) {
    throw new ForbiddenError('Only the assigned provider can open an accepted service request');
  }
  await assertPersonalRequestContext(request);
  const operations = operationsTableForDomain(request.domain);
  if (!operations) {
    throw new ValidationError('No operational workflow is configured for this service');
  }

  const existing = await findOperationsJobReference(request);
  if (existing) return existing;
  if (!request.acceptedQuotationId) {
    throw new ConflictError('The accepted quotation is missing from this request');
  }

  switch (operations.workflow) {
    case 'cleaning':
      await cleaningOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
    case 'finishing':
      await finishingOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
    case 'garbage':
      await garbageOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
    case 'home_maintenance':
      await homeMaintenanceOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
    case 'installation':
      await installationOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
    case 'laundry':
      await laundryOperations.createOrderFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId, fulfilmentMode: 'dropoff' },
        organizationId,
      );
      break;
    case 'moving':
      await movingOperations.createJobFromQuotation(
        userId,
        { quotationId: request.acceptedQuotationId },
        organizationId,
      );
      break;
  }

  const created = await findOperationsJobReference(request);
  if (!created) throw new ConflictError('The operational workflow did not create a linked job');
  await repo.completeOperationsHandoff(requestId, created.id);
  return created;
}

export async function processOperationsHandoff(
  requestId: string,
  providerProfileId: string,
): Promise<{ id: string; workflow: OperationsWorkflow; status: string }> {
  const provider = await pool.query<{ userId: string; organizationId: string | null }>(
    `SELECT user_id AS "userId", organisation_id AS "organizationId"
       FROM specialized_profiles WHERE id = $1`,
    [providerProfileId],
  );
  const assignedProvider = provider.rows[0];
  if (!assignedProvider) throw new NotFoundError('Assigned provider profile not found');
  return createOperationsJob(
    assignedProvider.userId,
    requestId,
    assignedProvider.organizationId,
  );
}

export async function listFailedOperationsHandoffs(limit: number, offset: number) {
  const [rows, total] = await Promise.all([
    repo.listFailedOperationsHandoffs(limit, offset),
    repo.countFailedOperationsHandoffs(),
  ]);
  return { rows, total };
}

export async function requeueOperationsHandoff(
  userId: string,
  requestId: string,
  reason: string,
) {
  return transaction(async (client) => {
    const handoff = await repo.lockOperationsHandoffForRecovery(client, requestId);
    if (!handoff) throw new NotFoundError('Marketplace handoff not found');
    if (!['failed', 'permanent_failure'].includes(handoff.status)) {
      throw new ConflictError('Only failed Marketplace handoffs can be requeued');
    }
    if (
      handoff.requestStatus !== 'accepted' ||
      handoff.assignedProviderId !== handoff.providerProfileId ||
      handoff.quotationStatus !== 'accepted' ||
      handoff.quotationProviderId !== handoff.providerProfileId
    ) {
      throw new ConflictError('Marketplace handoff no longer matches an accepted provider assignment');
    }
    await client.query(
      `UPDATE marketplace_operations_handoffs
          SET status = 'pending', next_attempt_at = NOW(), locked_at = NULL,
              last_error = NULL, updated_at = NOW()
        WHERE service_request_id = $1`,
      [requestId],
    );
    await client.query(
      `INSERT INTO service_request_history
         (service_request_id, action, previous_status, new_status, changed_by,
          change_reason, metadata)
       VALUES ($1, 'operations_handoff_requeued', 'accepted', 'accepted', $2, $3, $4::jsonb)`,
      [
        requestId,
        userId,
        reason,
        JSON.stringify({
          previousHandoffStatus: handoff.status,
          attempts: handoff.attempts,
          providerProfileId: handoff.providerProfileId,
        }),
      ],
    );
    return {
      requestId,
      providerProfileId: handoff.providerProfileId,
      status: 'pending' as const,
      attempts: handoff.attempts,
    };
  });
}

export async function createCustomerMovingJob(
  userId: string,
  requestId: string,
  quotationId: string,
  logistics: {
    originAddress?: string | null;
    destinationAddress?: string | null;
    agreedMoveDate?: string | null;
  },
) {
  const request = await loadOwnedRequest(userId, requestId);
  if (
    request.status !== 'accepted' ||
    request.domain !== 'moving' ||
    request.acceptedQuotationId !== quotationId
  ) {
    throw new ConflictError('The moving request does not have this accepted quotation');
  }
  await assertPersonalRequestContext(request);
  const provider = await pool.query<{ userId: string; organizationId: string | null }>(
    `SELECT user_id AS "userId", organisation_id AS "organizationId"
       FROM specialized_profiles WHERE id = $1`,
    [request.assignedProviderId],
  );
  const assignedProvider = provider.rows[0];
  if (!assignedProvider) throw new NotFoundError('Assigned moving provider not found');
  const job = await movingOperations.createJobFromQuotation(
    assignedProvider.userId,
    {
      quotationId,
      origin: { address: logistics.originAddress ?? null },
      destination: { address: logistics.destinationAddress ?? null },
      agreedMoveDate: logistics.agreedMoveDate
        ? new Date(logistics.agreedMoveDate).toISOString().slice(0, 10)
        : null,
    },
    assignedProvider.organizationId,
  );
  await repo.completeOperationsHandoff(requestId, job.id);
  return job;
}

export async function submitQuotation(
  userId: string,
  requestId: string,
  input: SubmitQuotationInput,
  organizationId?: string | null,
): Promise<ServiceRequest> {
  const context = await resolveProviderContext(userId, organizationId);
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Request not found');

  // Assigned provider may only revise its own winning quotation; others must quote while open.
  await assertProviderCanQuote(context, input.profileId, request);

  await transaction(async (client) => {
    // Lock the request so concurrent acceptance/revision is serialized.
    const locked = await client.query<{ status: ServiceRequestStatus }>(
      `SELECT status::text AS status FROM service_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const currentStatus = locked.rows[0]?.status ?? request.status;

    const existing = await repo.findLiveQuotation(requestId, input.profileId);
    if (existing) {
      if (input.expectedVersion != null && input.expectedVersion !== existing.versionNumber) {
        throw new ConflictError('Quotation was revised concurrently; please reload');
      }
      // Revise: supersede the live quotation (frees the live slot), insert a new version.
      await client.query(
        `UPDATE service_quotations SET status = 'superseded' WHERE id = $1`,
        [existing.id],
      );
    } else if (!assertQuotableSafe(currentStatus)) {
      throw new ConflictError(`Request is not accepting quotations (status: ${currentStatus})`);
    }

    const version = (await repo.maxQuotationVersion(client, requestId, input.profileId)) + 1;
    const created = await repo.insertQuotation(client, {
      serviceRequestId: requestId,
      providerProfileId: input.profileId,
      versionNumber: version,
      currency: input.currency,
      subtotalAmount: money(input.subtotalAmount),
      totalAmount: money(input.totalAmount),
      estimatedStart: input.estimatedStart ?? null,
      estimatedCompletion: input.estimatedCompletion ?? null,
      validUntil: input.validUntil,
      terms: input.terms ?? null,
      notes: input.notes ?? null,
      supersedesId: existing?.id ?? null,
      createdBy: userId,
    });
    await repo.insertQuotationItems(
      client,
      created.id,
      input.items.map((it, i) => ({
        description: it.description,
        quantity: money(it.quantity),
        unitPrice: money(it.unitPrice),
        amount: money(it.amount),
        sortOrder: i,
      })),
    );

    // Promote request open -> quoted (idempotent; trigger records history).
    if (currentStatus === 'open') {
      await repo.updateRequestStatus(client, {
        requestId,
        expectedFrom: 'open',
        toStatus: 'quoted',
        actorUserId: userId,
      });
    }

    const eventType = existing ? 'quotation.revised' : 'quotation.submitted';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${created.id}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [request.customerUserId],
      organisationId: context.activeOrganizationId,
      resourceType: 'service_request',
      resourceId: requestId,
      payload: { requestId, quotationId: created.id, versionNumber: version },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });

  const detail = await repo.getRequestDetail(requestId);
  if (!detail) throw new NotFoundError('Request not found');
  return providerRequestView(detail, context.effectiveProfileIds, false);
}

function assertQuotableSafe(status: ServiceRequestStatus): boolean {
  try {
    assertQuotable(status);
    return true;
  } catch {
    return false;
  }
}

export async function withdrawQuotation(
  userId: string,
  quotationId: string,
  reason?: string,
  organizationId?: string | null,
): Promise<void> {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  const quotation = await repo.findQuotationById(quotationId);
  if (!quotation) throw new NotFoundError('Quotation not found');
  if (!context.effectiveProfileIds.includes(quotation.providerProfileId)) {
    throw new ForbiddenError('You may not manage this quotation');
  }
  if (!['submitted', 'revised'].includes(quotation.status)) {
    throw new ConflictError('Only live quotations can be withdrawn');
  }

  await transaction(async (client) => {
    const r = await client.query(
      `UPDATE service_quotations SET status = 'withdrawn'
        WHERE id = $1 AND status IN ('submitted','revised') RETURNING id`,
      [quotationId],
    );
    if (r.rows.length === 0) throw new ConflictError('Quotation changed concurrently');
    const eventType = 'quotation.withdrawn';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${quotationId}`,
      eventType,
      category: 'operational',
      priority: 'low',
      recipientUserIds: [],
      organisationId: context.activeOrganizationId,
      resourceType: 'service_request',
      resourceId: quotation.serviceRequestId,
      payload: { requestId: quotation.serviceRequestId, quotationId, reason: reason ?? null },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
}

// ---------------------------------------------------------------------------
// Customer quotation acceptance — atomic, row-locked, single winner.
// ---------------------------------------------------------------------------
export async function acceptQuotation(
  userId: string,
  requestId: string,
  quotationId: string,
  input: AcceptQuotationInput,
): Promise<ServiceRequest> {
  const request = await repo.findRequestById(requestId);
  if (!request) throw new NotFoundError('Request not found');
  if (request.customerUserId !== userId) throw new ForbiddenError('You may not access this request');
  await assertPersonalRequestContext(request);
  assertQuotable(request.status);

  await transaction(async (client) => {
    // Serialize all acceptors on this request.
    const lock = await client.query<{ status: ServiceRequestStatus; customer: string }>(
      `SELECT status::text AS status, customer_user_id AS customer FROM service_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const lockedStatus = lock.rows[0]?.status ?? request.status;
    assertQuotable(lockedStatus);

    const q = await client.query<{
      id: string;
      status: ServiceQuotationStatus;
      version: number;
      provider: string;
      validUntil: string;
    }>(
      `SELECT id, status::text AS status, version_number AS version,
              provider_profile_id AS provider, valid_until AS "validUntil"
         FROM service_quotations
        WHERE id = $1 AND service_request_id = $2
        FOR UPDATE`,
      [quotationId, requestId],
    );
    const quotation = q.rows[0];
    if (!quotation) throw new NotFoundError('Quotation not found');
    if (!['submitted', 'revised'].includes(quotation.status)) {
      throw new ConflictError('Quotation is no longer live');
    }
    if (input.expectedVersion != null && input.expectedVersion !== quotation.version) {
      throw new ConflictError('Quotation version changed; please reload');
    }
    if (new Date(quotation.validUntil).getTime() < Date.now()) {
      throw new ConflictError('Quotation has expired');
    }
    const selectedProvider = await client.query<{ userId: string }>(
      `SELECT user_id AS "userId" FROM specialized_profiles WHERE id = $1`,
      [quotation.provider],
    );
    if (!selectedProvider.rows[0]?.userId) {
      throw new ConflictError('The selected provider has no notification recipient');
    }

    // Accept the chosen quotation.
    await client.query(`UPDATE service_quotations SET status = 'accepted' WHERE id = $1`, [quotationId]);
    // Decline every other live quotation on this request (single winner).
    await client.query(
      `UPDATE service_quotations SET status = 'declined'
        WHERE service_request_id = $1 AND id <> $2 AND status IN ('submitted','revised')`,
      [requestId, quotationId],
    );

    await repo.updateRequestStatus(client, {
      requestId,
      expectedFrom: lockedStatus,
      toStatus: 'accepted',
      actorUserId: userId,
    });
    await client.query(
      `UPDATE service_requests
          SET accepted_quotation_id = $2, assigned_provider_id = $3
        WHERE id = $1`,
      [requestId, quotationId, quotation.provider],
    );
    await client.query(
      `INSERT INTO marketplace_operations_handoffs
         (service_request_id, provider_profile_id)
       VALUES ($1, $2)
       ON CONFLICT (service_request_id) DO UPDATE
         SET provider_profile_id = EXCLUDED.provider_profile_id,
             status = 'pending', attempts = 0, next_attempt_at = NOW(),
             locked_at = NULL, last_error = NULL, operations_job_id = NULL,
             completed_at = NULL, updated_at = NOW()`,
      [requestId, quotation.provider],
    );

    const eventType = 'service_request.accepted';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${requestId}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: [...new Set([request.customerUserId, selectedProvider.rows[0].userId])],
      organisationId: null,
      resourceType: 'service_request',
      resourceId: requestId,
      payload: { requestId, quotationId, providerProfileId: quotation.provider },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });

  const detail = await repo.getRequestDetail(requestId);
  if (!detail) throw new NotFoundError('Request not found');
  return {
    ...detail,
    operationsHandoff: await repo.getOperationsHandoff(requestId),
  };
}
