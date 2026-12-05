// Cleaning & Property Care service (Task 13.13).
// Builds a cleaning job FROM an accepted marketplace quotation (immutable
// snapshot) and drives assessment, checklists, area breakdowns, materials,
// amendments, scheduling, staff assignment, progress, before/after evidence,
// exceptions, completion and customer confirmation. Business change + history +
// outbox share one transaction. Reuses provider context, org permissions,
// scheduling and outbox.
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { randomUUID } from 'node:crypto';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { resolveProviderContext } from '../provider/provider.authorization.js';
import * as authz from '../auth/authorization.service.js';
import { enqueueOutboxEventTransactional } from '../auth/transactional-outbox.service.js';
import type { ProviderContext } from '../provider/provider.types.js';
import type {
  CleaningAreaInput,
  CleaningAssessmentInput,
  CleaningAttachmentInput,
  CleaningChecklistInput,
  CleaningMaterialInput,
  CleaningProgressInput,
  CreateCleaningJobInput,
  ProposeCleaningAmendmentInput,
} from './cleaning-operations.schemas.js';
import type {
  CleaningActor,
  CleaningJob,
  CleaningJobDetail,
  CleaningOperationStatus,
} from './cleaning-operations.types.js';
import { assertCleaningTransition } from './cleaning-operations.lifecycle.js';
import * as repo from './cleaning-operations.repository.js';
import { putPrivateDocument, deletePrivateDocument, signedPrivateDocumentUrl } from '../profile/private-document-storage.service.js';
import { validateVerificationDocument } from '../profile/verification-document-upload.validation.js';

const JOB_EVENT_PREFIX = 'cleaning_job';
const ORG_MANAGER_ROLES = ['organization_owner', 'organization_admin'];

function actorFor(userId: string, job: CleaningJob): CleaningActor {
  return job.customerUserId === userId ? 'customer' : 'provider';
}

async function loadProviderContext(userId: string, organizationId?: string | null): Promise<ProviderContext> {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  return context;
}

async function organizationCanPerform(
  userId: string,
  organizationId: string,
  permission: string,
): Promise<boolean> {
  if (!(await authz.isOrganizationMember(userId, organizationId))) return false;
  const roleIds = await authz.getUserOrganizationRoleIds(userId, organizationId);
  if (roleIds.some((role) => ORG_MANAGER_ROLES.includes(role))) return true;
  const [scoped, global] = await Promise.all([
    authz.hasPermissionInOrganization(userId, organizationId, permission),
    authz.hasPermission(userId, permission),
  ]);
  return scoped || global;
}

async function organizationForProfile(profileId: string): Promise<string | null> {
  const result = await pool.query<{ organisation_id: string | null }>(
    'SELECT organisation_id FROM specialized_profiles WHERE id = $1',
    [profileId],
  );
  return result.rows[0]?.organisation_id ?? null;
}

async function hasProviderProfilePermission(
  context: ProviderContext,
  profileId: string,
  permission: string,
): Promise<boolean> {
  if (context.individualProfileIds.includes(profileId)) return true;
  if (!context.effectiveProfileIds.includes(profileId)) return false;
  const organizationId = await organizationForProfile(profileId);
  if (organizationId) {
    return organizationCanPerform(context.userId, organizationId, permission);
  }
  return authz.hasPermission(context.userId, permission);
}

async function assertProviderProfilePermission(
  context: ProviderContext,
  profileId: string,
  permission: string,
): Promise<void> {
  if (!(await hasProviderProfilePermission(context, profileId, permission))) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

async function providerAccessGranted(context: ProviderContext, job: CleaningJob, permission: string): Promise<boolean> {
  const hasProfileAccess = context.effectiveProfileIds.includes(job.providerProfileId);
  const isAssigned = job.assignedStaffUserId === context.userId;
  const isActiveStaff = (await pool.query(
    `SELECT 1 FROM cleaning_staff_assignments WHERE job_id = $1 AND user_id = $2 AND is_active`,
    [job.id, context.userId],
  )).rowCount;
  if (!hasProfileAccess && !isAssigned && !isActiveStaff) {
    return false;
  }
  if (context.individualProfileIds.includes(job.providerProfileId)) return true;
  const organizationId = job.providerOrganisationId ?? await organizationForProfile(job.providerProfileId);
  if (organizationId) {
    return organizationCanPerform(context.userId, organizationId, permission);
  }
  return authz.hasPermission(context.userId, permission);
}

async function assertProviderAccess(context: ProviderContext, job: CleaningJob, permission: string): Promise<void> {
  if (!(await providerAccessGranted(context, job, permission))) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export async function assertCleaningProviderPermission(
  userId: string,
  jobId: string,
  permission: string,
  organizationId?: string | null,
): Promise<CleaningJob> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, permission);
  return {
    ...job,
    providerOrganisationId: job.providerOrganisationId ?? await organizationForProfile(job.providerProfileId),
  };
}

export async function canAccessCleaningJob(
  userId: string,
  jobId: string,
  permission: string,
  organizationId?: string | null,
): Promise<boolean> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  return providerAccessGranted(context, job, permission);
}

async function loadJobForCustomer(userId: string, jobId: string): Promise<CleaningJob> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  if (job.customerUserId !== userId) throw new ForbiddenError('You may not access this cleaning job');
  return job;
}

// Customer-facing projection: internal provider notes are never exposed.
function toCustomerDetail(detail: CleaningJobDetail): CleaningJobDetail {
  return {
    ...detail,
    assessments: detail.assessments.map((a) => ({ ...a, internalNotes: null })),
    attachments: detail.attachments.map((a) => ({
      id: a.id,
      documentId: a.documentId,
      kind: a.kind,
      uploadedBy: a.uploadedBy,
      createdAt: a.createdAt,
      fileName: a.fileName,
      mimeType: a.mimeType,
      byteSize: a.byteSize,
    })),
  };
}

async function quoteRequestId(quotationId: string): Promise<string> {
  const r = await pool.query<{ service_request_id: string }>(
    `SELECT service_request_id FROM service_quotations WHERE id = $1`, [quotationId]);
  if (!r.rows[0]) throw new NotFoundError('Quotation not found');
  return r.rows[0].service_request_id;
}

async function emitJobEvent(client: Parameters<Parameters<typeof transaction>[0]>[0], jobId: string, eventType: string, recipientUserIds: string[], organisationId: string | null, payload: Record<string, unknown>): Promise<void> {
  await enqueueOutboxEventTransactional(client, {
    idempotencyKey: `${eventType}:${jobId}`,
    eventType,
    category: 'operational',
    priority: 'high',
    recipientUserIds,
    organisationId,
    resourceType: 'cleaning_job',
    resourceId: jobId,
    payload,
    channels: ['in_app'],
    classification: 'critical',
  });
}

async function changeStatus(
  userId: string,
  job: CleaningJob,
  to: CleaningOperationStatus,
  reason?: string | null,
  extra?: Record<string, unknown>,
): Promise<CleaningJobDetail> {
  const actor = actorFor(userId, job);
  assertCleaningTransition(job.status, to, actor);
  const eventType = `${JOB_EVENT_PREFIX}.${to}`;
  const recipients = [job.customerUserId];
  await transaction(async (client) => {
    await repo.updateStatus(job.id, to, extra);
    await repo.insertHistory(client, {
      jobId: job.id, action: to, changedBy: userId,
      previousStatus: job.status, newStatus: to, changeReason: reason ?? null,
    });
    await emitJobEvent(client, job.id, eventType, recipients, job.providerOrganisationId, { from: job.status, reason: reason ?? null });
  });
  const updated = await repo.findJobById(job.id);
  return repo.getJobDetail(updated!);
}

// ---------------------------------------------------------------------------
// Job creation from an accepted quotation (idempotent, concurrency-safe).
// ---------------------------------------------------------------------------
export async function createJobFromQuotation(
  userId: string,
  input: CreateCleaningJobInput,
  organizationId?: string | null,
): Promise<CleaningJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const requestId = await quoteRequestId(input.quotationId);
  const accepted = await repo.findAcceptedQuotation(requestId);
  if (!accepted) throw new ConflictError('Quotation is not accepted');
  await assertProviderProfilePermission(context, accepted.providerProfileId, 'provider.cleaning.manage_jobs');
  const existing = await repo.findJobByRequestId(requestId);
  if (existing) return repo.getJobDetail(existing);

  const reqRow = await pool.query<{ details: Record<string, unknown>; customer_user_id: string; category_id: string; domain: string }>(
    `SELECT details, customer_user_id AS "customer_user_id", category_id, domain::text AS domain FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!reqRow.rows[0]) throw new NotFoundError('Service request not found');
  const req = reqRow.rows[0];
  const providerOrganisationId = await organizationForProfile(accepted.providerProfileId);
  const scope = { ...(req.details ?? {}), ...(input.scope ?? {}) };

  const created = await transaction(async (client) => {
    await client.query(`SELECT id FROM service_requests WHERE id = $1 FOR UPDATE`, [requestId]);
    const dup = await repo.findJobByRequestId(requestId);
    if (dup) return dup;
    const row = await repo.insertJob(client, {
      serviceRequestId: requestId,
      quotationId: accepted.id,
      quotationVersion: accepted.versionNumber,
      customerUserId: req.customer_user_id,
      providerProfileId: accepted.providerProfileId,
      providerOrganisationId,
      categoryId: req.category_id,
      domain: req.domain,
      propertyId: input.propertyId ?? null,
      unitId: input.unitId ?? null,
      tenancyId: input.tenancyId ?? null,
      serviceAddress: input.serviceAddress ?? null,
      agreedPrice: accepted.totalAmount,
      currency: accepted.currency,
      scope,
      assessmentRequired: input.assessmentRequired ?? false,
      createdBy: userId,
    });
    await repo.insertHistory(client, {
      jobId: row.id, action: 'confirmed', changedBy: userId, newStatus: 'confirmed',
      metadata: { quotationId: accepted.id, version: accepted.versionNumber },
    });
    await emitJobEvent(client, row.id, `${JOB_EVENT_PREFIX}.confirmed`, [req.customer_user_id], providerOrganisationId, { quotationId: accepted.id });
    return row;
  });
  const job = await repo.findJobById(created.id);
  return repo.getJobDetail(job!);
}

// ---------------------------------------------------------------------------
// Customer operations
// ---------------------------------------------------------------------------
export async function listCustomerJobs(userId: string, q: { status?: string; limit: number; offset: number }) {
  return repo.listJobs({ customerUserId: userId, status: q.status, limit: q.limit, offset: q.offset });
}

export async function getCustomerJob(userId: string, jobId: string): Promise<CleaningJobDetail> {
  const job = await loadJobForCustomer(userId, jobId);
  return toCustomerDetail(await repo.getJobDetail(job));
}

export async function cancelJob(userId: string, jobId: string, reason?: string | null) {
  const job = await loadJobForCustomer(userId, jobId);
  return toCustomerDetail(await changeStatus(userId, job, 'cancelled', reason, { cancelled_at: new Date().toISOString(), cancellation_reason: reason ?? null }));
}

export async function confirmCompletion(userId: string, jobId: string, confirm: boolean, notes?: string | null) {
  const job = await loadJobForCustomer(userId, jobId);
  if (job.status !== 'completed_pending_confirmation') {
    throw new ConflictError('Job is not awaiting confirmation');
  }
  if (confirm) return toCustomerDetail(await changeStatus(userId, job, 'completed', notes, { customer_confirmation_status: 'confirmed', customer_confirmation_notes: notes ?? null, customer_confirmation_at: new Date().toISOString() }));
  return toCustomerDetail(await changeStatus(userId, job, 'exception', notes, { customer_confirmation_status: 'disputed', customer_confirmation_notes: notes ?? null, customer_confirmation_at: new Date().toISOString() }));
}

export async function reportException(userId: string, jobId: string, type: string, description: string) {
  const job = await loadJobForCustomer(userId, jobId);
  await transaction(async (client) => {
    await repo.insertException(client, { jobId: job.id, reportedBy: userId, type, description });
    await repo.insertHistory(client, { jobId: job.id, action: 'exception_reported', changedBy: userId, newStatus: 'exception' });
  });
  return toCustomerDetail(await repo.getJobDetail(job));
}

export async function decideAmendment(userId: string, jobId: string, amendmentId: string, decision: 'approve' | 'reject') {
  const job = await loadJobForCustomer(userId, jobId);
  await transaction(async (client) => {
    const result = await repo.decideAmendmentTransactional(
      client,
      jobId,
      amendmentId,
      decision === 'approve' ? 'approved' : 'rejected',
      userId,
    );
    if (!result) throw new ConflictError('This amendment is no longer pending');
  });
  return toCustomerDetail(await repo.getJobDetail(job));
}

export async function decideMaterial(userId: string, jobId: string, materialId: string, decision: 'approve' | 'reject') {
  const job = await loadJobForCustomer(userId, jobId);
  await transaction(async (client) => {
    const result = await repo.decideMaterialTransactional(
      client,
      jobId,
      materialId,
      decision === 'approve' ? 'approved' : 'rejected',
      userId,
    );
    if (!result) throw new ConflictError('This material proposal is no longer pending');
  });
  return toCustomerDetail(await repo.getJobDetail(job));
}

// ---------------------------------------------------------------------------
// Provider operations
// ---------------------------------------------------------------------------
export async function listProviderJobs(userId: string, organizationId: string | null | undefined, q: { status?: string; limit: number; offset: number }) {
  const context = await loadProviderContext(userId, organizationId);
  const profileIds = context.individualProfileIds.slice();
  for (const profileId of context.organizationProfileIds) {
    if (await hasProviderProfilePermission(context, profileId, 'provider.cleaning.view')) {
      profileIds.push(profileId);
    }
  }
  const staffUserId = await authz.hasPermission(userId, 'provider.cleaning.view') ? userId : null;
  return repo.listProviderJobs({ profileIds, staffUserId, status: q.status, limit: q.limit, offset: q.offset });
}

export async function getProviderJob(userId: string, organizationId: string | null | undefined, jobId: string, permission = 'provider.cleaning.view') {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, permission);
  const permissions = Object.fromEntries(await Promise.all(
    [
      'provider.cleaning.update_progress',
      'provider.cleaning.manage_assessments',
      'provider.cleaning.manage_schedule',
      'provider.cleaning.upload_evidence',
      'provider.cleaning.assign_staff',
      'provider.cleaning.propose_changes',
    ].map(async (permissionId) => [
      permissionId,
      await providerAccessGranted(context, job, permissionId),
    ]),
  ));
  return { ...await repo.getJobDetail(job), permissions };
}

export async function updateProgress(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningProgressInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  const extra: Record<string, unknown> = {};
  if (input.to === 'completed_pending_confirmation') {
    extra.completion_submitted_at = new Date().toISOString();
  }
  return changeStatus(userId, job, input.to, input.reason, extra);
}

export async function failJob(userId: string, organizationId: string | null | undefined, jobId: string, reason: string) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  return changeStatus(userId, job, 'failed', reason, { failed_at: new Date().toISOString(), failure_reason: reason });
}

export async function providerCancelJob(userId: string, organizationId: string | null | undefined, jobId: string, reason?: string | null) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  return changeStatus(userId, job, 'cancelled', reason, { cancelled_at: new Date().toISOString(), cancellation_reason: reason ?? null });
}

export async function recordAssessment(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningAssessmentInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.manage_assessments');
  await transaction(async (client) => {
    await repo.insertAssessment(client, {
      jobId: job.id,
      assessorUserId: input.assessorUserId ?? null,
      status: input.complete ? 'completed' : 'scheduled',
      scheduledAt: input.scheduledAt ?? null,
      findings: input.findings ?? null,
      scopeAssessment: input.scopeAssessment ?? null,
      recommendedTasks: input.recommendedTasks ?? null,
      estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
      suppliesRequired: input.suppliesRequired ?? null,
      safetyConcerns: input.safetyConcerns ?? null,
      customerVisibleReport: input.customerVisibleReport ?? null,
      internalNotes: input.internalNotes ?? null,
      photoDocumentIds: input.photoDocumentIds ?? [],
      createdBy: userId,
    });
    await repo.insertHistory(client, { jobId: job.id, action: 'assessment_recorded', changedBy: userId });
  });
  return repo.getJobDetail(job);
}

export async function createChecklist(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningChecklistInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  await transaction(async (client) => {
    await repo.insertChecklist(client, {
      jobId: job.id, title: input.title,
      items: (input.items ?? []).map((i) => ({ id: i.id, label: i.label, done: i.done ?? false })),
      createdBy: userId,
    });
    await repo.insertHistory(client, { jobId: job.id, action: 'checklist_created', changedBy: userId });
  });
  return repo.getJobDetail(job);
}

export async function updateChecklistItem(userId: string, organizationId: string | null | undefined, jobId: string, checklistId: string, itemId: string, done: boolean) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  await transaction(async (client) => {
    await repo.updateChecklistItem(jobId, checklistId, itemId, done);
    await repo.insertHistory(client, { jobId, action: 'checklist_updated', changedBy: userId, metadata: { checklistId, itemId, done } });
  });
  return repo.getJobDetail(job);
}

export async function addArea(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningAreaInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  await transaction(async (client) => {
    await repo.insertArea(client, {
      jobId: job.id, name: input.name, areaType: input.areaType ?? 'room',
      approximateSize: input.approximateSize ?? null, status: input.status ?? 'pending',
      notes: input.notes ?? null, createdBy: userId,
    });
    await repo.insertHistory(client, { jobId: job.id, action: 'area_added', changedBy: userId });
  });
  return repo.getJobDetail(job);
}

export async function addMaterial(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningMaterialInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.propose_changes');
  const duplicate = await pool.query(
    `SELECT 1 FROM cleaning_materials
      WHERE job_id = $1 AND description = $2
        AND approval_status = 'pending' LIMIT 1`,
    [job.id, input.description],
  );
  if (duplicate.rowCount) throw new ConflictError('A pending material proposal with this description already exists');
  await transaction(async (client) => {
    await repo.insertMaterial(client, {
      jobId: job.id, description: input.description,
      quantity: String(input.quantity ?? 1), unit: input.unit ?? 'unit',
      suppliedBy: input.suppliedBy ?? 'provider',
      proposedCost: input.proposedCost != null ? String(input.proposedCost) : null,
      notes: input.notes ?? null, createdBy: userId,
    });
    await repo.insertHistory(client, { jobId: job.id, action: 'material_proposed', changedBy: userId });
  });
  return repo.getJobDetail(job);
}

export async function decideMaterialProvider(userId: string, organizationId: string | null | undefined, jobId: string, materialId: string, decision: 'approve' | 'reject') {
  void userId;
  void organizationId;
  void jobId;
  void materialId;
  void decision;
  throw new ForbiddenError('Only the customer may approve or reject a material proposal');
}

export async function addAttachment(userId: string, organizationId: string | null | undefined, jobId: string, input: CleaningAttachmentInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.upload_evidence');
  await transaction(async (client) => {
    await repo.insertAttachment(client, { jobId: job.id, documentId: input.documentId, kind: input.kind ?? 'evidence', uploadedBy: userId });
    await repo.insertHistory(client, { jobId: job.id, action: 'evidence_uploaded', changedBy: userId, metadata: { kind: input.kind ?? 'evidence' } });
  });
  return repo.getJobDetail(job);
}

export async function uploadEvidence(
  userId: string,
  organizationId: string | null | undefined,
  jobId: string,
  file: { buffer: Buffer; mimetype: string; size: number; originalname: string },
  kind: 'before' | 'after' | 'evidence' | 'other',
) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.upload_evidence');
  if (['completed', 'cancelled', 'failed'].includes(job.status)) {
    throw new ConflictError('Evidence cannot be uploaded for a terminal Cleaning job');
  }
  const { sha256 } = await validateVerificationDocument(file);
  const duplicate = await repo.findDuplicateAttachment(job.id, sha256, kind);
  if (duplicate) return repo.getJobDetail(job);
  const fileName = file.originalname.split(/[\\/]/).pop()?.replace(/[\r\n\0]/g, '_').trim();
  if (!fileName || fileName.length > 255) throw new ValidationError('Invalid evidence file name');
  const documentId = randomUUID();
  const storageKey = `cleaning/jobs/${job.id}/evidence/${documentId}`;
  await putPrivateDocument(storageKey, file.buffer, file.mimetype);
  try {
    await transaction(async (client) => {
      await repo.insertPrivateAttachment(client, {
        jobId: job.id,
        documentId,
        kind,
        uploadedBy: userId,
        storageKey,
        fileName,
        mimeType: file.mimetype,
        byteSize: file.size,
        sha256,
      });
      await repo.insertHistory(client, {
        jobId: job.id,
        action: 'evidence_uploaded',
        changedBy: userId,
        metadata: { kind, sha256, byteSize: file.size },
      });
    });
  } catch (error) {
    await deletePrivateDocument(storageKey).catch(() => undefined);
    throw error;
  }
  return repo.getJobDetail(job);
}

export async function getEvidenceDownloadUrl(
  userId: string,
  organizationId: string | null | undefined,
  jobId: string,
  attachmentId: string,
) {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  if (job.customerUserId === userId) {
    await loadJobForCustomer(userId, jobId);
  } else {
    const context = await loadProviderContext(userId, organizationId);
    await assertProviderAccess(context, job, 'provider.cleaning.view');
  }
  const attachment = await repo.findAttachment(jobId, attachmentId);
  if (!attachment) throw new NotFoundError('Evidence attachment not found');
  if (!attachment.storageKey || !attachment.fileName || !attachment.mimeType) {
    throw new ForbiddenError('This evidence attachment is not privately stored');
  }
  return {
    url: await signedPrivateDocumentUrl(
      attachment.storageKey,
      attachment.fileName,
      attachment.mimeType,
    ),
    expiresInSeconds: 300,
  };
}

export async function assignStaff(userId: string, organizationId: string | null | undefined, jobId: string, staffUserId: string, label?: string | null) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.assign_staff');
  if (job.providerOrganisationId) {
    const member = await pool.query(
      `SELECT 1 FROM organisation_members WHERE organisation_id = $1 AND user_id = $2 AND status = 'active'`,
      [job.providerOrganisationId, staffUserId]);
    if (!member.rowCount) throw new ValidationError('Staff user is not an active organization member');
  }
  const account = await pool.query(
    `SELECT 1 FROM users
      WHERE id = $1 AND account_status = 'active'
        AND is_suspended = FALSE AND is_deactivated = FALSE`,
    [staffUserId],
  );
  if (!account.rowCount) throw new ValidationError('Staff user is not active');
  await transaction(async (client) => {
    await repo.insertStaff(client, { jobId: job.id, userId: staffUserId, label: label ?? null, assignedBy: userId });
    await repo.setAssignedStaff(job.id, staffUserId);
    await repo.insertHistory(client, { jobId: job.id, action: 'staff_assigned', changedBy: userId, metadata: { staffUserId } });
  });
  return repo.getJobDetail(job);
}

export async function revokeStaff(userId: string, organizationId: string | null | undefined, jobId: string, staffUserId: string) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.assign_staff');
  await transaction(async (client) => {
    await repo.revokeStaff(job.id, staffUserId, userId);
    if (job.assignedStaffUserId === staffUserId) await repo.setAssignedStaff(job.id, null);
    await repo.insertHistory(client, { jobId: job.id, action: 'staff_revoked', changedBy: userId, metadata: { staffUserId } });
  });
  return repo.getJobDetail(job);
}

export async function proposeAmendment(userId: string, organizationId: string | null | undefined, jobId: string, input: ProposeCleaningAmendmentInput) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.propose_changes');
  const duplicate = await pool.query(
    `SELECT 1 FROM cleaning_amendments
      WHERE job_id = $1 AND reason = $2
        AND additional_cost = $3::numeric
        AND status = 'pending' LIMIT 1`,
    [job.id, input.reason, input.additionalCost ?? 0],
  );
  if (duplicate.rowCount) throw new ConflictError('A pending amendment with this reason and cost already exists');
  const currency = input.currency ?? job.currency;
  const additional = input.additionalCost != null ? String(input.additionalCost) : '0';
  await transaction(async (client) => {
    await repo.insertAmendment(client, {
      jobId: job.id, proposedBy: userId, reason: input.reason,
      revisedScope: input.revisedScope ?? {}, additionalCost: additional, currency,
    });
    await repo.insertHistory(client, { jobId: job.id, action: 'amendment_proposed', changedBy: userId });
  });
  return repo.getJobDetail(job);
}

export async function submitCompletion(userId: string, organizationId: string | null | undefined, jobId: string, notes?: string | null) {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Cleaning job not found');
  await assertProviderAccess(context, job, 'provider.cleaning.update_progress');
  const extra = { completion_notes: notes ?? null, completion_submitted_at: new Date().toISOString(), customer_confirmation_status: 'pending' };
  return changeStatus(userId, job, 'completed_pending_confirmation', notes, extra);
}