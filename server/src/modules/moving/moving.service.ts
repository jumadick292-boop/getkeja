// Moving & relocation operations service (Task 13.6).
// Builds a moving job FROM an accepted marketplace quotation (contractual
// snapshot) and drives its lifecycle, staff, assessments, scheduling,
// amendments, completion and evidence. Business change + history + outbox share
// one transaction. Reuses provider context, org permissions and the outbox.
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import type { PoolClient } from 'pg';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { resolveProviderContext } from '../provider/provider.authorization.js';
import * as authz from '../auth/authorization.service.js';
import { getEmailProvider } from '../auth/providers/email.js';
import { revokeAllUserSessions } from '../auth/auth.repository.js';
import {
  enqueueOutboxEventTransactional,
  classifyEventType,
} from '../auth/transactional-outbox.service.js';
import type { ProviderContext } from '../provider/provider.types.js';
import type {
  AssignStaffInput,
  AssignDriverVehicleInput,
  CompletionSubmissionInput,
  CreateAssessmentInput,
  CreateDriverInput,
  CreateMovingJobInput,
  CreateVehicleInput,
  CustomerConfirmationInput,
  AcceptDriverInvitationInput,
  DriverAccountStatusInput,
  DriverChangePasswordInput,
  UploadDriverDocumentInput,
  ReviewDriverDocumentInput,
  DriverSelfAvailabilityInput,
  DriverCompanyAvailabilityInput,
  DocumentRequirementInput,
  InviteDriverInput,
  MovingProgressInput,
  ProposeAmendmentInput,
  ProposeRescheduleInput,
  UpdateDriverInput,
  UpdateLocationInput,
  UpdateVehicleInput,
} from './moving.schemas.js';
import type {
  MovingActor,
  MovingDriver,
  MovingDriverDocument,
  MovingDriverAvailabilityHistoryEntry,
  MovingDriverAvailability,
  MovingJob,
  MovingJobAssignment,
  MovingJobDetail,
  MovingJobLocation,
  MovingJobStatus,
  MovingJobScope,
  MovingVehicle,
} from './moving.types.js';
import {
  assertTransition,
  checklistTemplateForScope,
  isTerminal,
  isTrackingActive,
} from './moving.lifecycle.js';
import * as repo from './moving.repository.js';
import {
  createMovingJobInvoice,
  createMovingJobInvoiceAuto,
} from './billing/moving-billing.service.js';
import { deactivateMovingJobParticipant, deactivateMovingJobParticipantForUser } from '../messaging/messaging.repository.js';
import { calculateRoute } from '../listings/listings.repository.js';
import { putPrivateDocument, signedPrivateDocumentUrl, deletePrivateDocument } from '../profile/private-document-storage.service.js';
import { validateVerificationDocument } from '../profile/verification-document-upload.validation.js';

async function providerUserId(profileId: string): Promise<string | null> {
  const r = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM specialized_profiles WHERE id = $1`,
    [profileId],
  );
  return r.rows[0]?.user_id ?? null;
}

function actorFor(userId: string, job: MovingJob): MovingActor {
  if (job.customerUserId === userId) return 'customer';
  return 'provider';
}

// ---------------------------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------------------------
async function loadProviderContext(userId: string, organizationId?: string | null) {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  return context;
}

// Provider (or active assigned staff) may access a job; `permission` gates
// sensitive operations. The assigned staff user is always allowed for the job.
async function assertProviderAccess(
  context: ProviderContext,
  job: MovingJob,
  permission?: string,
): Promise<void> {
  const isOwnerProfile = context.effectiveProfileIds.includes(job.providerProfileId);
  // The owning profile (individual mover or org manager) always manages its job.
  if (isOwnerProfile) return;
  // Otherwise the user must be the assigned staff or an active assigned staff member.
  const isAssignedStaff = job.assignedStaffUserId === context.userId;
  const isActiveStaff = (
    await pool.query(
      `SELECT 1 FROM moving_job_staff_assignments
        WHERE moving_job_id = $1 AND user_id = $2 AND is_active`,
      [job.id, context.userId],
    )
  ).rowCount;
  if (!isAssignedStaff && !isActiveStaff) {
    throw new ForbiddenError('You are not authorized for this moving job');
  }
  if (permission) {
    const roleIds = job.providerOrganisationId
      ? await authz.getUserOrganizationRoleIds(context.userId, job.providerOrganisationId)
      : [];
    if (roleIds.some((r) => ['organization_owner', 'organization_admin'].includes(r))) return;
    if (!(await authz.hasPermission(context.userId, permission))) {
      throw new ForbiddenError(`Missing permission: ${permission}`);
    }
  }
}

async function loadJobForCustomer(userId: string, jobId: string): Promise<MovingJob> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  if (job.customerUserId !== userId) throw new ForbiddenError('You may not access this moving job');
  return job;
}

// ---------------------------------------------------------------------------
// Job creation from an accepted quotation
// ---------------------------------------------------------------------------
export async function createJobFromQuotation(
  userId: string,
  input: CreateMovingJobInput,
  organizationId?: string | null,
): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);

  const requestId = await quoteRequestId(input.quotationId);
  const accepted = await repo.findAcceptedQuotation(requestId);
  if (!accepted) throw new ConflictError('Quotation is not accepted');
  if (!context.effectiveProfileIds.includes(accepted.providerProfileId)) {
    throw new ForbiddenError('You may not create a job for this quotation');
  }

  const existing = await repo.findJobByRequestId(requestId);
  if (existing) {
    await createMovingJobInvoiceAuto(existing.id);
    return (await repo.getJobDetail(existing.id))!;
  }

  // Scope snapshot: request details + provider-supplied logistics.
  const requestRow = await pool.query<{ details: Record<string, unknown>; customer_user_id: string }>(
    `SELECT details, customer_user_id AS "customer_user_id" FROM service_requests WHERE id = $1`,
    [requestId],
  );
  const requestDetails = requestRow.rows[0]?.details ?? {};
  const scope: MovingJobScope = {
    serviceCategories: input.scope?.serviceCategories ?? [],
    capabilities: input.scope?.capabilities ?? [],
    inventory: input.scope?.inventory ?? (requestDetails.notes as string | undefined),
    accessInstructions: input.scope?.accessInstructions,
    notes: input.scope?.notes,
    requestDetails,
  };
  const checklist = Object.fromEntries(
    checklistTemplateForScope(scope.serviceCategories).map((t) => [t.id, false]),
  );

  const jobId = await transaction(async (client) => {
    await client.query(`SELECT id FROM service_requests WHERE id = $1 FOR UPDATE`, [requestId]);
    const duplicate = await repo.findJobByRequestId(requestId);
    if (duplicate) return duplicate.id;
    const created = await repo.insertJob(client, {
      serviceRequestId: requestId,
      quotationId: accepted.id,
      quotationVersion: accepted.versionNumber,
      customerUserId: requestRow.rows[0]!.customer_user_id,
      providerProfileId: accepted.providerProfileId,
      providerOrganisationId: context.activeOrganizationId,
      agreedPrice: accepted.totalAmount,
      currency: accepted.currency,
      scope,
      originLocationId: input.origin?.locationId ?? null,
      destinationLocationId: input.destination?.locationId ?? null,
      originAddress: input.origin?.address ?? null,
      destinationAddress: input.destination?.address ?? null,
      agreedMoveDate: input.agreedMoveDate ?? null,
      agreedWindowStart: input.agreedWindowStart ?? null,
      agreedWindowEnd: input.agreedWindowEnd ?? null,
      checklist,
      tenancyId: input.tenancyId ?? null,
      propertyId: input.propertyId ?? null,
      unitId: input.unitId ?? null,
      createdBy: userId,
    });
    await repo.insertHistory(client, {
      jobId: created.id,
      action: 'confirmed',
      changedBy: userId,
      newStatus: 'confirmed',
      metadata: { quotationId: accepted.id, version: accepted.versionNumber },
    });
    await createMovingJobInvoice(client, created.id);
    const eventType = 'moving_job.confirmed';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${created.id}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: [requestRow.rows[0]!.customer_user_id],
      organisationId: context.activeOrganizationId,
      resourceType: 'moving_job',
      resourceId: created.id,
      payload: { jobId: created.id, requestId },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
    return created.id;
  });

  await createMovingJobInvoiceAuto(jobId);
  const detail = await repo.getJobDetail(jobId);
  return detail!;
}

async function quoteRequestId(quotationId: string): Promise<string> {
  const r = await pool.query<{ service_request_id: string }>(
    `SELECT service_request_id FROM service_quotations WHERE id = $1`,
    [quotationId],
  );
  if (!r.rows[0]) throw new NotFoundError('Quotation not found');
  return r.rows[0].service_request_id;
}

// ---------------------------------------------------------------------------
// Customer
// ---------------------------------------------------------------------------
export async function listCustomerJobs(userId: string, query: { status?: MovingJobStatus; limit: number; offset: number }) {
  return repo.listJobsByCustomer(userId, query);
}

export async function getCustomerJob(userId: string, jobId: string): Promise<MovingJobDetail> {
  await loadJobForCustomer(userId, jobId);
  return (await repo.getJobDetail(jobId))!;
}

export async function cancelJob(userId: string, jobId: string, reason: string): Promise<MovingJobDetail> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  const actor: MovingActor = job.customerUserId === userId ? 'customer' : 'provider';
  if (actor === 'provider') {
    const context = await loadProviderContext(userId);
    await assertProviderAccess(context, job);
  }
  assertTransition(job.status, 'cancelled', actor);
  await transaction(async (client) => {
    await repo.updateJobStatus(client, {
      jobId,
      expectedFrom: job.status,
      toStatus: 'cancelled',
      actorUserId: userId,
      reason,
    });
    await repo.clearLocations(client, jobId);
    const eventType = 'moving_job.cancelled';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: [job.customerUserId === userId ? job.providerProfileId : job.customerUserId].filter(Boolean) as string[],
      organisationId: null,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, reason },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function confirmCompletion(userId: string, jobId: string, input: CustomerConfirmationInput): Promise<MovingJobDetail> {
  const job = await loadJobForCustomer(userId, jobId);
  if (job.status !== 'awaiting_customer_confirmation') {
    throw new ConflictError('Job is not awaiting customer confirmation');
  }
  if (!job.completionSubmittedAt) throw new ConflictError('Provider has not submitted completion yet');

  await transaction(async (client) => {
    await repo.recordCustomerConfirmation(client, jobId, { confirm: input.confirm, notes: input.notes ?? null });
    if (input.confirm) {
      await repo.updateJobStatus(client, {
        jobId,
        expectedFrom: job.status,
        toStatus: 'completed',
        actorUserId: userId,
      });
      await repo.clearLocations(client, jobId);
    }
    const eventType = input.confirm ? 'moving_job.completed' : 'moving_job.completion_exception';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: [],
      organisationId: null,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, confirm: input.confirm, exception: input.exception ?? null },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------
export async function listProviderJobs(userId: string, query: { status?: MovingJobStatus; organizationId?: string; limit: number; offset: number }) {
  const context = await loadProviderContext(userId, query.organizationId);
  return repo.listJobsForProvider(context.effectiveProfileIds, userId, query);
}

export async function getProviderJob(userId: string, jobId: string, organizationId?: string | null): Promise<MovingJobDetail & { canViewLocations: boolean }> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job);
  const detail = (await repo.getJobDetail(jobId))!;
  const canViewLocations = await canViewSensitiveLocations(context, job);
  return { ...detail, canViewLocations };
}

async function canViewSensitiveLocations(context: ProviderContext, job: MovingJob): Promise<boolean> {
  const isOwnerProfile = context.effectiveProfileIds.includes(job.providerProfileId);
  const isAssignedStaff = job.assignedStaffUserId === context.userId;
  const isActiveStaff = (
    await pool.query(
      `SELECT 1 FROM moving_job_staff_assignments WHERE moving_job_id = $1 AND user_id = $2 AND is_active`,
      [job.id, context.userId],
    )
  ).rowCount;
  if (!isOwnerProfile && !isAssignedStaff && !isActiveStaff) return false;
  if (isOwnerProfile || isAssignedStaff) return true;
  return authz.hasPermission(context.userId, 'provider.moving.view_locations');
}

export async function updateProgress(
  userId: string,
  jobId: string,
  input: MovingProgressInput,
  organizationId?: string | null,
): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.update_progress');
  assertTransition(job.status, input.toStatus, 'provider');

  await transaction(async (client) => {
    if (input.checklist) await repo.mergeChecklist(client, jobId, input.checklist);
    await repo.updateJobStatus(client, {
      jobId,
      expectedFrom: job.status,
      toStatus: input.toStatus,
      actorUserId: userId,
      reason: input.reason ?? null,
    });
    const eventType = `moving_job.${input.toStatus}`;
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [job.customerUserId],
      organisationId: context.activeOrganizationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, status: input.toStatus },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function failJob(userId: string, jobId: string, reason: string, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.update_progress');
  assertTransition(job.status, 'failed', 'provider');
  await transaction(async (client) => {
    await repo.updateJobStatus(client, {
      jobId,
      expectedFrom: job.status,
      toStatus: 'failed',
      actorUserId: userId,
      reason,
    });
    await repo.clearLocations(client, jobId);
    await repo.insertHistory(client, { jobId, action: 'failed', changedBy: userId, newStatus: 'failed', reason });
  });
  return (await repo.getJobDetail(jobId))!;
}

// ---- Staff ----
export async function assignStaff(userId: string, jobId: string, input: AssignStaffInput, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.assign_staff');
  // The staff member must belong to the provider organization (if any).
  if (job.providerOrganisationId) {
    const member = await pool.query(
      `SELECT 1 FROM organisation_members WHERE organisation_id = $1 AND user_id = $2 AND status = 'active'`,
      [job.providerOrganisationId, input.userId],
    );
    if (!member.rowCount) throw new ValidationError('Staff member is not an active organization member');
  }
  await transaction(async (client) => {
    await client.query(
      `UPDATE moving_job_staff_assignments SET is_active = FALSE, revoked_at = NOW(), revoked_by = $2
        WHERE moving_job_id = $1 AND user_id = $3 AND is_active`,
      [jobId, userId, input.userId],
    );
    await client.query(
      `INSERT INTO moving_job_staff_assignments (moving_job_id, user_id, assigned_by, label)
       VALUES ($1,$2,$3,$4)`,
      [jobId, input.userId, userId, input.label ?? null],
    );
    if (!job.assignedStaffUserId || job.assignedStaffUserId !== input.userId) {
      await client.query(`UPDATE moving_jobs SET assigned_staff_user_id = $2 WHERE id = $1`, [jobId, input.userId]);
    }
    await repo.insertHistory(client, { jobId, action: 'staff_assigned', changedBy: userId, metadata: { userId: input.userId } });
    const eventType = 'moving_job.staff_assigned';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}:${input.userId}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [input.userId],
      organisationId: job.providerOrganisationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, staffUserId: input.userId },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

// ---- Checklist ----
export async function updateChecklist(userId: string, jobId: string, items: Record<string, boolean>, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.update_progress');
  await transaction(async (client) => {
    await repo.mergeChecklist(client, jobId, items);
    await repo.insertHistory(client, { jobId, action: 'checklist_updated', changedBy: userId, metadata: { items } });
  });
  return (await repo.getJobDetail(jobId))!;
}

// ---- Assessments ----
export async function requestAssessment(userId: string, jobId: string, input: CreateAssessmentInput, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.update_progress');
  await transaction(async (client) => {
    const created = await repo.insertAssessment(client, {
      jobId,
      requestedBy: userId,
      proposedAt: input.proposedAt ?? null,
      locationId: input.locationId ?? null,
      locationAddress: input.locationAddress ?? null,
      providerNotes: input.providerNotes ?? null,
    });
    await repo.insertHistory(client, { jobId, action: 'assessment_requested', changedBy: userId, metadata: { assessmentId: created.id } });
    const eventType = 'moving_job.assessment_requested';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${created.id}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [job.customerUserId],
      organisationId: context.activeOrganizationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, assessmentId: created.id },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function respondAssessment(userId: string, assessmentId: string, accept: boolean, notes: string | undefined): Promise<MovingJobDetail> {
  const assessment = await repo.findAssessment(assessmentId);
  if (!assessment) throw new NotFoundError('Assessment not found');
  const job = await repo.findJobById(assessment.movingJobId);
  if (!job) throw new NotFoundError('Moving job not found');
  if (job.customerUserId !== userId) throw new ForbiddenError('Only the customer may respond to an assessment');
  if (assessment.status !== 'requested') throw new ConflictError('Assessment is not awaiting a response');
  await transaction(async (client) => {
    await repo.updateAssessment(client, assessmentId, {
      status: accept ? 'accepted' : 'declined',
      customerNotes: notes ?? null,
    });
    await repo.insertHistory(client, { jobId: job.id, action: accept ? 'assessment_accepted' : 'assessment_declined', changedBy: userId, metadata: { assessmentId } });
  });
  return (await repo.getJobDetail(job.id))!;
}

export async function completeAssessment(userId: string, assessmentId: string, outcome: string, notes: string | undefined, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const assessment = await repo.findAssessment(assessmentId);
  if (!assessment) throw new NotFoundError('Assessment not found');
  const job = await repo.findJobById(assessment.movingJobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.update_progress');
  if (assessment.status !== 'accepted') throw new ConflictError('Assessment is not accepted');
  await transaction(async (client) => {
    await repo.updateAssessment(client, assessmentId, { status: 'completed', outcome, providerNotes: notes ?? null });
    await repo.insertHistory(client, { jobId: job.id, action: 'assessment_completed', changedBy: userId, metadata: { assessmentId, outcome } });
  });
  return (await repo.getJobDetail(job.id))!;
}

// ---- Rescheduling ----
export async function proposeReschedule(userId: string, jobId: string, input: ProposeRescheduleInput): Promise<MovingJobDetail> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  if (isTerminal(job.status)) throw new ConflictError('Job is closed');
  const isCustomer = job.customerUserId === userId;
  if (!isCustomer) {
    const context = await loadProviderContext(userId);
    await assertProviderAccess(context, job, 'provider.moving.manage_schedule');
  }
  await transaction(async (client) => {
    await repo.insertScheduleChange(client, {
      jobId,
      requestedBy: userId,
      previousDate: job.agreedMoveDate,
      previousWindowStart: job.agreedWindowStart,
      previousWindowEnd: job.agreedWindowEnd,
      proposedDate: input.proposedDate,
      proposedWindowStart: input.proposedWindowStart ?? null,
      proposedWindowEnd: input.proposedWindowEnd ?? null,
      reason: input.reason ?? null,
    });
    await repo.insertHistory(client, { jobId, action: 'reschedule_requested', changedBy: userId, metadata: { proposedDate: input.proposedDate } });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function decideReschedule(userId: string, jobId: string, changeId: string, accept: boolean): Promise<MovingJobDetail> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  const change = await repo.findScheduleChange(changeId);
  if (!change || change.movingJobId !== jobId) throw new NotFoundError('Schedule change not found');
  if (change.status !== 'pending') throw new ConflictError('Schedule change already decided');
  // Only the party who did NOT propose may decide.
  const proposerIsCustomer = await isCustomerRequester(changeId);
  if (proposerIsCustomer) {
    if (job.customerUserId === userId) throw new ForbiddenError('Provider must decide a customer-requested change');
    const context = await loadProviderContext(userId);
    await assertProviderAccess(context, job, 'provider.moving.manage_schedule');
  } else {
    if (job.customerUserId !== userId) throw new ForbiddenError('Only the customer may decide a provider-requested change');
  }
  await transaction(async (client) => {
    await repo.resolveScheduleChange(client, changeId, accept, userId);
    await repo.insertHistory(client, { jobId, action: accept ? 'reschedule_accepted' : 'reschedule_rejected', changedBy: userId, metadata: { changeId } });
  });
  return (await repo.getJobDetail(jobId))!;
}

async function isCustomerRequester(changeId: string): Promise<boolean> {
  const job = await pool.query<{ customer_user_id: string }>(
    `SELECT mj.customer_user_id FROM moving_job_schedule_changes sc
       JOIN moving_jobs mj ON mj.id = sc.moving_job_id WHERE sc.id = $1`,
    [changeId],
  );
  const r = await pool.query<{ requested_by: string }>(
    `SELECT requested_by FROM moving_job_schedule_changes WHERE id = $1`,
    [changeId],
  );
  return job.rows[0]?.customer_user_id === r.rows[0]?.requested_by;
}

// ---- Amendments ----
export async function proposeAmendment(userId: string, jobId: string, input: ProposeAmendmentInput, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.propose_changes');
  if (isTerminal(job.status)) throw new ConflictError('Job is closed');
  await transaction(async (client) => {
    await repo.insertAmendment(client, {
      jobId,
      proposedBy: userId,
      reason: input.reason,
      revisedScope: (input.revisedScope ?? {}) as Record<string, unknown>,
      additionalCost: input.additionalCost.toFixed(2),
      currency: job.currency,
    });
    await repo.insertHistory(client, { jobId, action: 'amendment_proposed', changedBy: userId, metadata: { additionalCost: input.additionalCost } });
    const eventType = 'moving_job.amendment_proposed';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [job.customerUserId],
      organisationId: context.activeOrganizationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, reason: input.reason, additionalCost: input.additionalCost },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function decideAmendment(userId: string, jobId: string, amendmentId: string, accept: boolean): Promise<MovingJobDetail> {
  const job = await loadJobForCustomer(userId, jobId);
  const amendment = await repo.findAmendment(amendmentId);
  if (!amendment || amendment.movingJobId !== jobId) throw new NotFoundError('Amendment not found');
  if (amendment.status !== 'pending') throw new ConflictError('Amendment already decided');
  await transaction(async (client) => {
    await repo.resolveAmendment(client, amendmentId, accept, userId);
    await repo.insertHistory(client, {
      jobId,
      action: accept ? 'amendment_accepted' : 'amendment_rejected',
      changedBy: userId,
      metadata: { amendmentId, additionalCost: amendment.additionalCost },
    });
    const eventType = accept ? 'moving_job.amendment_accepted' : 'moving_job.amendment_rejected';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${amendmentId}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [],
      organisationId: job.providerOrganisationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, amendmentId, accept },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

// ---- Completion ----
export async function submitCompletion(userId: string, jobId: string, input: CompletionSubmissionInput, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.upload_evidence');
  assertTransition(job.status, 'awaiting_customer_confirmation', 'provider');
  await transaction(async (client) => {
    await repo.submitCompletion(client, jobId, {
      notes: input.notes ?? null,
      outstandingIssue: input.outstandingIssue,
      checklist: input.checklist,
    });
    if (input.evidenceDocumentIds.length > 0) {
      await repo.insertAttachments(client, jobId, input.evidenceDocumentIds, 'completion', userId);
    }
    await repo.updateJobStatus(client, {
      jobId,
      expectedFrom: job.status,
      toStatus: 'awaiting_customer_confirmation',
      actorUserId: userId,
    });
    await repo.insertHistory(client, { jobId, action: 'completion_submitted', changedBy: userId, newStatus: 'awaiting_customer_confirmation' });
    const eventType = 'moving_job.completion_submitted';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: [job.customerUserId],
      organisationId: context.activeOrganizationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export { actorFor };

// ---------------------------------------------------------------------------
// Fleet — vehicles & drivers (provider-scoped)
// ---------------------------------------------------------------------------
async function resolveOwnedProfile(
  userId: string,
  organizationId: string | null | undefined,
  explicitProfileId?: string | null,
): Promise<string> {
  const context = await loadProviderContext(userId, organizationId);
  if (explicitProfileId) {
    if (!context.effectiveProfileIds.includes(explicitProfileId)) {
      throw new ForbiddenError('You may not manage this provider profile');
    }
    return explicitProfileId;
  }
  if (context.effectiveProfileIds.length === 1) return context.effectiveProfileIds[0]!;
  throw new ValidationError('profileId is required when you manage multiple profiles');
}

export async function listVehicles(userId: string, profileId?: string | null, organizationId?: string | null): Promise<MovingVehicle[]> {
  const resolved = await resolveOwnedProfile(userId, organizationId, profileId);
  return repo.listVehicles(resolved);
}

export async function createVehicle(userId: string, input: CreateVehicleInput, profileId: string, organizationId?: string | null): Promise<MovingVehicle> {
  const context = await loadProviderContext(userId, organizationId);
  if (!context.effectiveProfileIds.includes(profileId)) {
    throw new ForbiddenError('You may not manage this provider profile');
  }
  const { id } = await transaction(async (client) =>
    repo.insertVehicle(client, {
      providerProfileId: profileId,
      organisationId: context.activeOrganizationId,
      registrationNumber: input.registrationNumber,
      vehicleType: input.vehicleType,
      photoUrl: input.photoUrl ?? null,
      capacityKg: input.capacityKg ?? null,
      capacityVolumeCbm: input.capacityVolumeCbm != null ? input.capacityVolumeCbm.toFixed(2) : null,
      status: input.status,
      createdBy: userId,
    }),
  );
  return (await repo.findVehicle(id))!;
}

export async function updateVehicle(userId: string, vehicleId: string, input: UpdateVehicleInput, organizationId?: string | null): Promise<MovingVehicle> {
  const context = await loadProviderContext(userId, organizationId);
  const vehicle = await repo.findVehicle(vehicleId);
  if (!vehicle) throw new NotFoundError('Vehicle not found');
  if (!context.effectiveProfileIds.includes(vehicle.providerProfileId)) {
    throw new ForbiddenError('You may not manage this vehicle');
  }
  await transaction(async (client) => {
    await repo.updateVehicle(client, vehicleId, {
      registrationNumber: input.registrationNumber,
      vehicleType: input.vehicleType,
      photoUrl: input.photoUrl,
      capacityKg: input.capacityKg,
      capacityVolumeCbm: input.capacityVolumeCbm != null ? input.capacityVolumeCbm.toFixed(2) : undefined,
      status: input.status,
      isActive: input.isActive,
    }, userId);
  });
  return (await repo.findVehicle(vehicleId))!;
}

export async function listDrivers(userId: string, profileId?: string | null, organizationId?: string | null): Promise<MovingDriver[]> {
  const resolved = await resolveOwnedProfile(userId, organizationId, profileId);
  return repo.listDrivers(resolved);
}

export async function createDriver(userId: string, input: CreateDriverInput, profileId: string, organizationId?: string | null): Promise<MovingDriver> {
  const context = await loadProviderContext(userId, organizationId);
  if (!context.effectiveProfileIds.includes(profileId)) {
    throw new ForbiddenError('You may not manage this provider profile');
  }
  const { id } = await transaction(async (client) =>
    repo.insertDriver(client, {
      providerProfileId: profileId,
      organisationId: context.activeOrganizationId,
      userId: input.userId ?? null,
      fullName: input.fullName,
      phone: input.phone ?? null,
      photoUrl: input.photoUrl ?? null,
      status: input.status,
      createdBy: userId,
    }),
  );
  return (await repo.findDriver(id))!;
}

export async function updateDriver(userId: string, driverId: string, input: UpdateDriverInput, organizationId?: string | null): Promise<MovingDriver> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  await transaction(async (client) => {
    await repo.updateDriver(client, driverId, {
      fullName: input.fullName,
      phone: input.phone,
      photoUrl: input.photoUrl,
      userId: input.userId,
      status: input.status,
      verificationStatus: input.verificationStatus,
      verificationReason: input.verificationReason,
      isActive: input.isActive,
    }, userId);
  });
  return (await repo.findDriver(driverId))!;
}

// ---------------------------------------------------------------------------
// Assignment — one driver + vehicle per job
// ---------------------------------------------------------------------------
export async function assignDriverVehicle(userId: string, jobId: string, input: AssignDriverVehicleInput, organizationId?: string | null): Promise<MovingJobDetail> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.assign_driver');
  if (isTerminal(job.status)) throw new ConflictError('Job is closed');

  const driver = await repo.findDriver(input.driverId);
  if (!driver || !driver.isActive) throw new ValidationError('Driver is not available');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('Driver does not belong to your provider');
  }
  const vehicle = await repo.findVehicle(input.vehicleId);
  if (!vehicle || !vehicle.isActive) throw new ValidationError('Vehicle is not available');
  if (!context.effectiveProfileIds.includes(vehicle.providerProfileId)) {
    throw new ForbiddenError('Vehicle does not belong to your provider');
  }

  const previous = await repo.findActiveAssignment(jobId);
  let previousDriverUserId: string | null = null;
  if (previous && previous.driverId !== driver.id) {
    const prevDriver = await repo.findDriver(previous.driverId);
    previousDriverUserId = prevDriver?.userId ?? null;
  }
  const recipients = [job.customerUserId];
  if (driver.userId) recipients.push(driver.userId);

  await transaction(async (client) => {
    // Lock driver + vehicle so concurrent assignments cannot double-book.
    await repo.lockDriverForUpdate(client, driver.id);
    await repo.lockVehicleForUpdate(client, vehicle.id);
    // Server-authoritative readiness (re-read under lock).
    const freshDriver = (await repo.findDriver(driver.id))!;
    const reasons = await computeReadinessReasons(freshDriver, jobId);
    if (reasons.length > 0) {
      throw new ValidationError(`Driver is not ready for assignment: ${reasons.join('; ')}`);
    }
    if (await repo.findVehicleConflict(vehicle.id, jobId)) {
      throw new ConflictError('Vehicle is already assigned to another active job on that date');
    }
    await repo.revokeAssignment(client, jobId, userId);
    await repo.insertAssignment(client, { jobId, driverId: driver.id, vehicleId: vehicle.id, assignedBy: userId });
    // Mark the driver busy for the duration of the assignment.
    await repo.updateDriverAvailability(client, driver.id, {
      availability: 'busy',
      availabilityReason: `Assigned to job ${jobId}`,
      changedBy: userId,
    });
    await repo.insertHistory(client, { jobId, action: 'driver_vehicle_assigned', changedBy: userId, metadata: { driverId: driver.id, vehicleId: vehicle.id } });
    const eventType = 'moving_job.driver_assigned';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}:${driver.id}:${vehicle.id}`,
      eventType,
      category: 'operational',
      priority: 'high',
      recipientUserIds: recipients,
      organisationId: job.providerOrganisationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, driverId: driver.id, vehicleId: vehicle.id },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  // Reassignment revokes the previous driver's conversation access.
  if (previousDriverUserId && previousDriverUserId !== driver.userId) {
    await deactivateMovingJobParticipant(jobId, previousDriverUserId);
  }
  return (await repo.getJobDetail(jobId))!;
}

// Structured readiness reasons for a driver being assigned to a job (Task 14.17).
async function computeReadinessReasons(driver: MovingDriver, jobId: string): Promise<string[]> {
  const reasons: string[] = [];
  if (!['active', 'uninvited'].includes(driver.accountStatus)) reasons.push('account is not active');
  if (driver.status === 'off_duty') reasons.push('driver is off duty');
  if (driver.verificationStatus !== 'approved') reasons.push('identity not verified');
  if (driver.availability !== 'available') reasons.push(`driver is ${driver.availability}`);
  const requirements = await repo.listDocumentRequirements(driver.providerProfileId);
  for (const req of requirements) {
    if (!req.isMandatory) continue;
    if (!(await repo.hasValidDocument(driver.id, req.documentType))) {
      reasons.push(`missing or expired ${req.documentType}`);
    }
  }
  if (await repo.findDriverConflict(driver.id, jobId)) reasons.push('driver has a conflicting assignment that day');
  return reasons;
}

export interface DriverReadiness {
  eligible: boolean;
  reasons: string[];
}

export async function getDriverReadiness(userId: string, driverId: string, organizationId?: string | null): Promise<DriverReadiness> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  const reasons = await computeReadinessReasons(driver, '00000000-0000-0000-0000-000000000000');
  return { eligible: reasons.length === 0, reasons };
}

// ---------------------------------------------------------------------------
// Live driver location
// ---------------------------------------------------------------------------
// The user may share location only if they are the owning provider, the assigned
// staff, or the driver linked to the active assignment — and only while the job
// is in an active tracking window.
async function isLinkedDriver(userId: string, assignment: MovingJobAssignment | null): Promise<boolean> {
  if (!assignment) return false;
  const r = await pool.query<{ user_id: string | null; account_status: string; is_active: boolean }>(
    `SELECT user_id, account_status::text AS account_status, is_active FROM moving_drivers WHERE id = $1`,
    [assignment.driverId],
  );
  const row = r.rows[0];
  return !!row && row.user_id === userId && ['active', 'uninvited'].includes(row.account_status) && row.is_active;
}

export async function updateJobLocation(userId: string, jobId: string, input: UpdateLocationInput, organizationId?: string | null): Promise<MovingJobLocation> {
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  // Tracking window is checked first so a closed job always yields 409.
  if (!isTrackingActive(job.status)) {
    throw new ConflictError('Live tracking is only available during an active move');
  }
  const assignment = await repo.findActiveAssignment(jobId);
  if (!assignment) throw new ConflictError('No driver is assigned to this job yet');

  // The linked driver may share without a provider profile of their own.
  if (await isLinkedDriver(userId, assignment)) {
    await transaction(async (client) => {
      await repo.insertLocation(client, {
        jobId,
        driverId: assignment.driverId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyMeters: input.accuracyMeters ?? null,
        speedMps: input.speedMps ?? null,
        heading: input.heading ?? null,
      });
    });
    return (await repo.latestLocation(jobId))!;
  }

  // Otherwise the caller must be the owning provider or assigned staff.
  const context = await loadProviderContext(userId, organizationId);
  await assertProviderAccess(context, job, 'provider.moving.share_location');
  await transaction(async (client) => {
    await repo.insertLocation(client, {
      jobId,
      driverId: assignment.driverId,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyMeters: input.accuracyMeters ?? null,
      speedMps: input.speedMps ?? null,
      heading: input.heading ?? null,
    });
  });
  return (await repo.latestLocation(jobId))!;
}

const LOCATION_STALE_MS = 5 * 60 * 1000;

export async function getCustomerJobLocation(userId: string, jobId: string): Promise<{ assignment: MovingJobAssignment | null; location: MovingJobLocation | null; trackingActive: boolean; stale: boolean }> {
  const job = await loadJobForCustomer(userId, jobId);
  const trackingActive = isTrackingActive(job.status);
  const assignment = await repo.findActiveAssignment(jobId);
  // Tracking access ends when the job is no longer active.
  const location = trackingActive ? await repo.latestLocation(jobId) : null;
  const stale = location
    ? Date.now() - new Date(location.recordedAt).getTime() > LOCATION_STALE_MS
    : true;
  return { assignment, location, trackingActive, stale };
}

// Provider-side read of the latest location (owner/assigned staff only).
export async function getProviderJobLocation(userId: string, jobId: string, organizationId?: string | null): Promise<{ assignment: MovingJobAssignment | null; location: MovingJobLocation | null; trackingActive: boolean; stale: boolean }> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.view_locations');
  const trackingActive = isTrackingActive(job.status);
  const assignment = await repo.findActiveAssignment(jobId);
  const location = trackingActive ? await repo.latestLocation(jobId) : null;
  const stale = location
    ? Date.now() - new Date(location.recordedAt).getTime() > LOCATION_STALE_MS
    : true;
  return { assignment, location, trackingActive, stale };
}
// ===========================================================================
// Task 14.15 — company-issued driver accounts.
// A provider invites a driver by email. New emails get a temp password (argon2)
// and must change it on first login; existing users get an acceptance link and
// keep their password. No public driver registration. Account lifecycle is
// distinct from operational status / verification / job assignment.
// ===========================================================================
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TEMP_PASSWORD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function generateDriverCode(): string {
  return `DRV-${randomBytes(5).toString('hex').toUpperCase()}`;
}

function generateInvitationToken(): string {
  return randomBytes(32).toString('hex');
}

function generateTempPassword(): string {
  // 12 url-safe chars, no ambiguous symbols.
  return randomBytes(9).toString('base64url').slice(0, 12);
}

async function findUserByEmail(email: string): Promise<{ id: string } | null> {
  const r = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1`,
    [email],
  );
  return r.rows[0] ?? null;
}

async function userEmail(userId: string): Promise<string | null> {
  const r = await pool.query<{ email: string }>(`SELECT email FROM users WHERE id = $1`, [userId]);
  return r.rows[0]?.email ?? null;
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? fullName;
  const lastName = parts.slice(1).join(' ') || ' ';
  return { firstName, lastName };
}

function invitationEmail(params: {
  companyName: string;
  driverName: string;
  driverCode: string;
  mode: 'credentials' | 'accept';
  tempPassword?: string;
  acceptUrl?: string;
  expiresAt: string;
}): { subject: string; html: string; text: string } {
  const { companyName, driverName, driverCode, mode, tempPassword, acceptUrl, expiresAt } = params;
  const subject = mode === 'credentials'
    ? `You have been added as a driver by ${companyName}`
    : `Accept your driver invitation from ${companyName}`;
  const action = mode === 'credentials'
    ? `Sign in with the temporary password below, then set a new password.`
    : `Accept the invitation to start driving for ${companyName}.`;
  const credentialBlock = mode === 'credentials'
    ? `<p><strong>Temporary password:</strong> <code>${tempPassword}</code></p>
       <p><strong>Driver ID:</strong> ${driverCode}</p>`
    : `<p><a href="${acceptUrl}">Accept invitation</a></p>
       <p><strong>Driver ID:</strong> ${driverCode}</p>`;
  const text = [
    `Hi ${driverName},`,
    action,
    `Driver ID: ${driverCode}`,
    mode === 'credentials' ? `Temporary password: ${tempPassword}` : `Accept: ${acceptUrl}`,
    `This link expires on ${expiresAt}.`,
    `— ${companyName}`,
  ].join('\n');
  const html = `<div>
    <p>Hi ${driverName},</p>
    <p>${action}</p>
    ${credentialBlock}
    <p>This invitation expires on ${expiresAt}.</p>
    <p>— ${companyName}</p>
  </div>`;
  return { subject, html, text };
}

async function companyNameFor(profileId: string): Promise<string> {
  const r = await pool.query<{ business_name: string | null }>(
    `SELECT business_name FROM specialized_profiles WHERE id = $1`,
    [profileId],
  );
  return r.rows[0]?.business_name ?? 'the moving company';
}

// Best-effort delivery; records status/error on the driver row.
async function deliverInvitation(
  client: PoolClient,
  driverId: string,
  to: string,
  message: { subject: string; html: string; text: string },
): Promise<void> {
  try {
    await getEmailProvider().sendEmail({ to, ...message });
    await repo.updateDriverAccount(client, driverId, {
      invitationDeliveryStatus: 'sent',
      invitationDeliveryError: null,
    }, null);
  } catch (err) {
    const message2 = err instanceof Error ? err.message : 'delivery failed';
    await repo.updateDriverAccount(client, driverId, {
      invitationDeliveryStatus: 'failed',
      invitationDeliveryError: message2.slice(0, 500),
    }, null);
  }
}

export interface InviteDriverResult {
  driver: MovingDriver;
  deliveryStatus: 'sent' | 'failed' | 'skipped';
  mode: 'credentials' | 'accept';
}

export async function inviteDriver(
  userId: string,
  input: InviteDriverInput,
  profileId: string,
  organizationId?: string | null,
): Promise<InviteDriverResult> {
  const context = await loadProviderContext(userId, organizationId);
  if (!context.effectiveProfileIds.includes(profileId)) {
    throw new ForbiddenError('You may not manage this provider profile');
  }
  const email = input.email.toLowerCase().trim();
  const existing = await repo.findDriverByEmail(profileId, email);
  if (existing) throw new ConflictError('A driver with this email already exists for this provider');

  const existingUser = await findUserByEmail(email);
  const companyName = await companyNameFor(profileId);
  const token = generateInvitationToken();
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  const driverCode = generateDriverCode();
  const { firstName, lastName } = splitName(input.fullName);

  const mode: 'credentials' | 'accept' = existingUser ? 'accept' : 'credentials';
  const accountStatus = existingUser ? 'invited' : 'pending_activation';
  const mustChangePassword = !existingUser;
  const tempPassword = existingUser ? undefined : generateTempPassword();
  const tempPasswordExpiresAt = existingUser ? null : new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
  const acceptUrl = existingUser
    ? `${process.env.EMAIL_BASE_URL || 'http://localhost:3000'}/driver/accept-invitation?token=${token}`
    : undefined;
  let newUserId: string | null = null;
  let passwordHash: string | null = null;
  if (tempPassword) {
    passwordHash = await argon2.hash(tempPassword);
    newUserId = randomUUID();
  }

  const driverId = await transaction(async (client) => {
    if (newUserId && passwordHash) {
      await client.query(
        `INSERT INTO users (id, email, password_hash, name, first_name, last_name, is_active, email_verified, phone_verified, account_status, mfa_enrollment_required)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE,TRUE,$7,'active',TRUE)`,
        [newUserId, email, passwordHash, `${firstName} ${lastName}`, firstName, lastName, !input.phone],
      );
      await client.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'driver')`, [newUserId]);
      await client.query(
        `INSERT INTO role_assignments (id, role_id, user_id, scope) VALUES (gen_random_uuid(), 'driver', $1, 'global')`,
        [newUserId],
      );
      await client.query(
        `INSERT INTO user_login_identities (id, user_id, provider, identifier, password_hash, is_primary, verified_at)
         VALUES ($1,$2,'email',$3,$4,TRUE,NOW())`,
        [randomBytes(16).toString('hex'), newUserId, email, passwordHash],
      );
    }
    const { id } = await repo.insertDriver(client, {
      providerProfileId: profileId,
      organisationId: context.activeOrganizationId,
      userId: newUserId,
      fullName: input.fullName,
      phone: input.phone ?? null,
      photoUrl: input.photoUrl ?? null,
      status: 'off_duty',
      createdBy: userId,
      email,
      driverCode,
      accountStatus,
      invitationTokenHash: tokenHash,
      invitationExpiresAt: expiresAt,
      mustChangePassword,
      tempPasswordExpiresAt,
    });
    return id;
  });

  const message = invitationEmail({
    companyName,
    driverName: input.fullName,
    driverCode,
    mode,
    tempPassword,
    acceptUrl,
    expiresAt: expiresAt.toISOString(),
  });
  await transaction(async (client) => {
    await deliverInvitation(client, driverId, email, message);
  });
  const refreshed = (await repo.findDriver(driverId))!;
  const finalStatus = refreshed.invitationDeliveryStatus;
  const deliveryStatus: 'sent' | 'failed' | 'skipped' =
    finalStatus === 'sent' ? 'sent' : finalStatus === 'failed' ? 'failed' : 'skipped';
  return { driver: refreshed, deliveryStatus, mode };
}

export async function acceptDriverInvitation(userId: string, input: AcceptDriverInvitationInput): Promise<MovingDriver> {
  const tokenHash = sha256(input.token);
  const driver = await repo.findDriverByInvitationToken(tokenHash);
  if (!driver) throw new NotFoundError('Invitation not found');
  if (driver.accountStatus !== 'invited') throw new ConflictError('Invitation is no longer pending');
  if (!driver.invitationExpiresAt || new Date(driver.invitationExpiresAt).getTime() < Date.now()) {
    throw new ConflictError('Invitation has expired');
  }
  if (driver.userId) throw new ConflictError('Invitation already accepted');
  const email = await userEmail(userId);
  if (!email || !driver.email || email.toLowerCase() !== driver.email.toLowerCase()) {
    throw new ForbiddenError('This invitation was issued to a different email');
  }
  await transaction(async (client) => {
    await repo.updateDriverAccount(client, driver.id, {
      userId,
      accountStatus: 'active',
      invitationAcceptedAt: new Date(),
      invitationTokenHash: null,
      invitationExpiresAt: null,
      mustChangePassword: false,
    }, userId);
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `driver.activated:${driver.id}:${userId}`,
      eventType: 'driver.activated',
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [userId],
      organisationId: driver.organisationId,
      resourceType: 'moving_driver',
      resourceId: driver.id,
      payload: { driverId: driver.id },
      channels: ['in_app'],
      classification: classifyEventType('driver.activated'),
    });
  });
  return (await repo.findDriver(driver.id))!;
}

export async function resendDriverInvitation(userId: string, driverId: string, organizationId?: string | null): Promise<MovingDriver> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  if (!driver.email) throw new ValidationError('Driver has no email to send to');
  if (!['invited', 'pending_activation'].includes(driver.accountStatus)) {
    throw new ConflictError('Invitation can only be resent while pending');
  }
  const token = generateInvitationToken();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  const companyName = await companyNameFor(driver.providerProfileId);
  const { firstName, lastName } = splitName(driver.fullName);
  const mode: 'credentials' | 'accept' = driver.accountStatus === 'pending_activation' ? 'credentials' : 'accept';
  const tempPassword = mode === 'credentials' ? generateTempPassword() : undefined;
  const tempPasswordExpiresAt = mode === 'credentials' ? new Date(Date.now() + TEMP_PASSWORD_TTL_MS) : null;
  const acceptUrl = mode === 'accept'
    ? `${process.env.EMAIL_BASE_URL || 'http://localhost:3000'}/driver/accept-invitation?token=${token}`
    : undefined;
  const newPasswordHash = tempPassword ? await argon2.hash(tempPassword) : null;
  const message = invitationEmail({
    companyName,
    driverName: `${firstName} ${lastName}`.trim(),
    driverCode: driver.driverCode ?? '',
    mode,
    tempPassword,
    acceptUrl,
    expiresAt: expiresAt.toISOString(),
  });
  await transaction(async (client) => {
    if (newPasswordHash && driver.userId) {
      await client.query(
        `UPDATE user_login_identities SET password_hash = $1 WHERE user_id = $2 AND provider = 'email'`,
        [newPasswordHash, driver.userId],
      );
    }
    await repo.updateDriverAccount(client, driverId, {
      invitationTokenHash: sha256(token),
      invitationExpiresAt: expiresAt,
      invitationResentAt: new Date(),
      invitationDeliveryStatus: 'pending',
      invitationDeliveryError: null,
      mustChangePassword: mode === 'credentials',
      tempPasswordExpiresAt,
    }, userId);
  });
  await transaction(async (client) => {
    await deliverInvitation(client, driverId, driver.email!, message);
  });
  return (await repo.findDriver(driverId))!;
}

export async function revokeDriverInvitation(userId: string, driverId: string, organizationId?: string | null): Promise<MovingDriver> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  await transaction(async (client) => {
    await repo.updateDriverAccount(client, driverId, {
      accountStatus: 'revoked',
      invitationTokenHash: null,
      invitationExpiresAt: null,
      revokedAt: new Date(),
      revokedBy: userId,
    }, userId);
  });
  if (driver.userId) { await revokeAllUserSessions(driver.userId, "driver_account_revoked"); await deactivateMovingJobParticipantForUser(driver.userId); }
  return (await repo.findDriver(driverId))!;
}

export async function setDriverAccountStatus(userId: string, driverId: string, input: DriverAccountStatusInput, organizationId?: string | null): Promise<MovingDriver> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  if (input.status === 'suspended') {
    await transaction(async (client) => {
      await repo.updateDriverAccount(client, driverId, {
        accountStatus: 'suspended',
        suspendedAt: new Date(),
        suspendedBy: userId,
      }, userId);
    });
    if (driver.userId) { await revokeAllUserSessions(driver.userId, "driver_account_revoked"); await deactivateMovingJobParticipantForUser(driver.userId); }
  } else {
    if (driver.accountStatus === 'revoked') throw new ConflictError('A revoked driver cannot be reactivated');
    await transaction(async (client) => {
      await repo.updateDriverAccount(client, driverId, {
        accountStatus: 'active',
        suspendedAt: null,
        suspendedBy: null,
      }, userId);
    });
  }
  return (await repo.findDriver(driverId))!;
}

// ---- Driver self-service ----
export interface DriverSelf {
  driver: MovingDriver;
  companyName: string;
  tempPasswordExpired: boolean;
}

export async function getDriverSelf(userId: string): Promise<DriverSelf> {
  const driver = await repo.findDriverByUserId(userId);
  if (!driver) throw new NotFoundError('No driver account linked to this user');
  const companyName = await companyNameFor(driver.providerProfileId);
  const tempPasswordExpired = !!driver.tempPasswordExpiresAt
    && driver.mustChangePassword
    && new Date(driver.tempPasswordExpiresAt).getTime() < Date.now();
  return { driver, companyName, tempPasswordExpired };
}

export async function driverChangePassword(userId: string, input: DriverChangePasswordInput): Promise<MovingDriver> {
  const driver = await repo.findDriverByUserId(userId);
  if (!driver) throw new NotFoundError('No driver account linked to this user');
  const identity = await pool.query<{ password_hash: string | null }>(
    `SELECT password_hash FROM user_login_identities WHERE user_id = $1 AND provider = 'email' AND is_primary LIMIT 1`,
    [userId],
  );
  const currentHash = identity.rows[0]?.password_hash ?? null;
  if (!currentHash || !(await argon2.verify(currentHash, input.currentPassword))) {
    throw new ValidationError('Current password is incorrect');
  }
  const newHash = await argon2.hash(input.newPassword);
  await transaction(async (client) => {
    await client.query(
      `UPDATE user_login_identities SET password_hash = $1 WHERE user_id = $2 AND provider = 'email'`,
      [newHash, userId],
    );
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [newHash, userId]);
    await repo.updateDriverAccount(client, driver.id, {
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      tempPasswordExpiresAt: null,
      ...(driver.accountStatus === 'pending_activation' ? { accountStatus: 'active' } : {}),
    }, userId);
  });
  return (await repo.findDriver(driver.id))!;
}

export async function listDriverSelfJobs(userId: string): Promise<MovingJob[]> {
  const driver = await repo.findDriverByUserId(userId);
  if (!driver || driver.accountStatus !== 'active') return [];
  return repo.listJobsForDriverUser(userId);
}

async function assertDriverJobAccess(userId: string, jobId: string): Promise<{ driver: MovingDriver; job: MovingJob }> {
  const driver = await repo.findDriverByUserId(userId);
  if (!driver || driver.accountStatus !== 'active' || !driver.isActive) {
    throw new ForbiddenError('No active driver account');
  }
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  const assignment = await repo.findActiveAssignment(jobId);
  if (!assignment || assignment.driverId !== driver.id) {
    throw new ForbiddenError('You are not the assigned driver for this job');
  }
  return { driver, job };
}

export async function getDriverSelfJob(userId: string, jobId: string): Promise<MovingJobDetail> {
  await assertDriverJobAccess(userId, jobId);
  return (await repo.getJobDetail(jobId))!;
}

export async function driverUpdateProgress(userId: string, jobId: string, input: MovingProgressInput): Promise<MovingJobDetail> {
  const { job } = await assertDriverJobAccess(userId, jobId);
  assertTransition(job.status, input.toStatus, 'provider');
  await transaction(async (client) => {
    if (input.checklist) await repo.mergeChecklist(client, jobId, input.checklist);
    await repo.updateJobStatus(client, {
      jobId,
      expectedFrom: job.status,
      toStatus: input.toStatus,
      actorUserId: userId,
      reason: input.reason ?? null,
    });
    const eventType = `moving_job.${input.toStatus}`;
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${jobId}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: [job.customerUserId],
      organisationId: job.providerOrganisationId,
      resourceType: 'moving_job',
      resourceId: jobId,
      payload: { jobId, status: input.toStatus },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.getJobDetail(jobId))!;
}

export async function driverUpdateLocation(userId: string, jobId: string, input: UpdateLocationInput): Promise<MovingJobLocation> {
  const { job } = await assertDriverJobAccess(userId, jobId);
  if (!isTrackingActive(job.status)) {
    throw new ConflictError('Live tracking is only available during an active move');
  }
  const assignment = await repo.findActiveAssignment(jobId);
  await transaction(async (client) => {
    await repo.insertLocation(client, {
      jobId,
      driverId: assignment!.driverId,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyMeters: input.accuracyMeters ?? null,
      speedMps: input.speedMps ?? null,
      heading: input.heading ?? null,
    });
  });
  return (await repo.latestLocation(jobId))!;
}

export async function driverGetJobLocation(userId: string, jobId: string): Promise<{ assignment: MovingJobAssignment | null; location: MovingJobLocation | null; trackingActive: boolean; stale: boolean }> {
  const { job } = await assertDriverJobAccess(userId, jobId);
  const trackingActive = isTrackingActive(job.status);
  const assignment = await repo.findActiveAssignment(jobId);
  const location = trackingActive ? await repo.latestLocation(jobId) : null;
  const stale = location ? Date.now() - new Date(location.recordedAt).getTime() > LOCATION_STALE_MS : true;
  return { assignment, location, trackingActive, stale };
}

// ---------------------------------------------------------------------------
// Route / ETA (Task 14.16) — reuses the Google Routes integration from listings.
// Returns an ESTIMATE only; never fabricates travel times. 503 when the Routes
// API key is not configured; 409 when the job has no saved coordinates.
// ---------------------------------------------------------------------------
export interface JobRouteEstimate {
  from: 'pickup' | 'destination';
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  distanceMeters: number | null;
  durationSeconds: number | null;
  polyline: string | null;
  description: string | null;
  estimate: true;
  calculatedAt: string;
}

function firstRoute(routes: unknown[]): { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string }; description?: string } | null {
  const r = routes[0];
  return r && typeof r === 'object' ? (r as Record<string, unknown>) as never : null;
}

function parseDuration(value: unknown): number | null {
  // Google returns duration as "1234s".
  if (typeof value === 'string' && value.endsWith('s')) {
    const n = Number(value.slice(0, -1));
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return typeof value === 'number' ? Math.round(value) : null;
}

async function buildRouteEstimate(jobId: string, to: 'pickup' | 'destination'): Promise<JobRouteEstimate> {
  const detail = await repo.getJobDetail(jobId);
  if (!detail) throw new NotFoundError('Moving job not found');
  const origin = detail.originCoordinates;
  const destination = detail.destinationCoordinates;
  if (!origin || !destination) {
    throw new ConflictError('This job has no saved pickup/destination coordinates for routing');
  }
  const route = await calculateRoute({
    origin: { latitude: origin.latitude, longitude: origin.longitude },
    destination: { latitude: destination.latitude, longitude: destination.longitude },
    travelMode: 'DRIVE',
  });
  const r = firstRoute(route.routes);
  return {
    from: to,
    origin,
    destination,
    distanceMeters: typeof r?.distanceMeters === 'number' ? r.distanceMeters : null,
    durationSeconds: parseDuration(r?.duration),
    polyline: r?.polyline?.encodedPolyline ?? null,
    description: r?.description ?? null,
    estimate: true,
    calculatedAt: new Date().toISOString(),
  };
}

export async function driverGetJobRoute(userId: string, jobId: string, to: 'pickup' | 'destination'): Promise<JobRouteEstimate> {
  await assertDriverJobAccess(userId, jobId);
  return buildRouteEstimate(jobId, to);
}

export async function providerGetJobRoute(userId: string, jobId: string, to: 'pickup' | 'destination', organizationId?: string | null): Promise<JobRouteEstimate> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.view_locations');
  return buildRouteEstimate(jobId, to);
}

// Assignment history for a job (company only) — Task 14.16.
export async function getJobAssignments(userId: string, jobId: string, organizationId?: string | null): Promise<MovingJobAssignment[]> {
  const context = await loadProviderContext(userId, organizationId);
  const job = await repo.findJobById(jobId);
  if (!job) throw new NotFoundError('Moving job not found');
  await assertProviderAccess(context, job, 'provider.moving.assign_driver');
  return repo.listJobAssignments(jobId);
}

// ===========================================================================
// Task 14.17 — driver compliance documents, availability & readiness.
// Binary files live in the shared private S3 bucket; only metadata is in PG.
// ===========================================================================
export interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

function documentKey(driverId: string): string {
  return `moving/drivers/${driverId}/${randomUUID()}`;
}

async function assertDriverSelf(userId: string): Promise<MovingDriver> {
  const driver = await repo.findDriverByUserId(userId);
  if (!driver || driver.accountStatus !== 'active' || !driver.isActive) {
    throw new ForbiddenError('No active driver account');
  }
  return driver;
}

async function assertCompanyManageDriver(userId: string, driverId: string, organizationId?: string | null): Promise<{ driver: MovingDriver; context: Awaited<ReturnType<typeof loadProviderContext>> }> {
  const context = await loadProviderContext(userId, organizationId);
  const driver = await repo.findDriver(driverId);
  if (!driver) throw new NotFoundError('Driver not found');
  if (!context.effectiveProfileIds.includes(driver.providerProfileId)) {
    throw new ForbiddenError('You may not manage this driver');
  }
  return { driver, context };
}

function assertDriverOwnsDocument(userId: string, driver: MovingDriver, doc: MovingDriverDocument): void {
  if (doc.movingDriverId !== driver.id || driver.userId !== userId) {
    throw new ForbiddenError('You may not access this document');
  }
}

export interface DriverComplianceOverview {
  driver: MovingDriver;
  documents: MovingDriverDocument[];
  requirements: { documentType: string; isMandatory: boolean }[];
  readiness: DriverReadiness;
}

export async function getDriverCompliance(userId: string): Promise<DriverComplianceOverview> {
  const driver = await assertDriverSelf(userId);
  const [documents, requirements] = await Promise.all([
    repo.listDriverDocuments(driver.id),
    repo.listDocumentRequirements(driver.providerProfileId),
  ]);
  const reasons = await computeReadinessReasons(driver, '00000000-0000-0000-0000-000000000000');
  return { driver, documents, requirements, readiness: { eligible: reasons.length === 0, reasons } };
}

async function storeDocument(driver: MovingDriver, input: UploadDriverDocumentInput, file: UploadedFile, uploadedBy: string, supersedesId: string | null): Promise<MovingDriverDocument> {
  const { sha256 } = await validateVerificationDocument({ buffer: file.buffer, mimetype: file.mimetype, size: file.size });
  const key = documentKey(driver.id);
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  let id = '';
  await transaction(async (client) => {
    await putPrivateDocument(key, file.buffer, file.mimetype);
    try {
      const r = await repo.insertDriverDocument(client, {
        movingDriverId: driver.id,
        providerProfileId: driver.providerProfileId,
        documentType: input.documentType,
        storageKey: key,
        originalFileName: file.originalname,
        mimeType: file.mimetype,
        byteSize: file.size,
        sha256,
        expiresAt,
        uploadedBy,
        supersedesId,
      });
      id = r.id;
    } catch (err) {
      await deletePrivateDocument(key).catch(() => undefined);
      throw err;
    }
  });
  return (await repo.findDriverDocument(id))!;
}

export async function driverUploadDocument(userId: string, input: UploadDriverDocumentInput, file: UploadedFile): Promise<MovingDriverDocument> {
  const driver = await assertDriverSelf(userId);
  return storeDocument(driver, input, file, userId, null);
}

export async function driverReplaceDocument(userId: string, documentId: string, input: UploadDriverDocumentInput, file: UploadedFile): Promise<MovingDriverDocument> {
  const driver = await assertDriverSelf(userId);
  const existing = await repo.findDriverDocument(documentId);
  if (!existing) throw new NotFoundError('Document not found');
  assertDriverOwnsDocument(userId, driver, existing);
  return storeDocument(driver, input, file, userId, existing.id);
}

export async function driverDocumentDownloadUrl(userId: string, documentId: string): Promise<{ url: string; expiresInSeconds: number }> {
  const driver = await assertDriverSelf(userId);
  const doc = await repo.findDriverDocument(documentId);
  if (!doc || doc.status === 'deleted') throw new NotFoundError('Document not found');
  assertDriverOwnsDocument(userId, driver, doc);
  await repo.logDocumentAccess(doc.id, userId, 'download', true);
  const url = await signedPrivateDocumentUrl(doc.storageKey, doc.originalFileName ?? 'document', doc.mimeType ?? 'application/octet-stream');
  return { url, expiresInSeconds: 300 };
}

export async function companyListDriverDocuments(userId: string, driverId: string, organizationId?: string | null): Promise<MovingDriverDocument[]> {
  await assertCompanyManageDriver(userId, driverId, organizationId);
  return repo.listDriverDocuments(driverId);
}

export async function companyDocumentDownloadUrl(userId: string, documentId: string, organizationId?: string | null): Promise<{ url: string; expiresInSeconds: number }> {
  const context = await loadProviderContext(userId, organizationId);
  const doc = await repo.findDriverDocument(documentId);
  if (!doc || doc.status === 'deleted') throw new NotFoundError('Document not found');
  if (!context.effectiveProfileIds.includes(doc.providerProfileId)) {
    await repo.logDocumentAccess(doc.id, userId, 'download', false);
    throw new ForbiddenError('You may not access this document');
  }
  await repo.logDocumentAccess(doc.id, userId, 'download', true);
  const url = await signedPrivateDocumentUrl(doc.storageKey, doc.originalFileName ?? 'document', doc.mimeType ?? 'application/octet-stream');
  return { url, expiresInSeconds: 300 };
}

export async function companyReviewDocument(userId: string, documentId: string, input: ReviewDriverDocumentInput, organizationId?: string | null): Promise<MovingDriverDocument> {
  const context = await loadProviderContext(userId, organizationId);
  const doc = await repo.findDriverDocument(documentId);
  if (!doc || doc.status === 'deleted') throw new NotFoundError('Document not found');
  if (!context.effectiveProfileIds.includes(doc.providerProfileId)) {
    throw new ForbiddenError('You may not review this document');
  }
  const status = input.decision === 'approved' ? 'approved' : 'rejected';
  const reason = input.reason ?? null;
  await transaction(async (client) => {
    await repo.reviewDriverDocument(client, doc.id, { status, rejectionReason: reason, reviewedBy: userId });
    const eventType = 'driver.document_reviewed';
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `${eventType}:${doc.id}:${status}`,
      eventType,
      category: 'operational',
      priority: 'normal',
      recipientUserIds: await driverUserIds(doc.movingDriverId),
      organisationId: null,
      resourceType: 'moving_driver_document',
      resourceId: doc.id,
      payload: { documentId: doc.id, status, reason },
      channels: ['in_app'],
      classification: classifyEventType(eventType),
    });
  });
  return (await repo.findDriverDocument(doc.id))!;
}

async function driverUserIds(driverId: string): Promise<string[]> {
  const d = await repo.findDriver(driverId);
  return d?.userId ? [d.userId] : [];
}

// ---- Availability ----
export async function setDriverSelfAvailability(userId: string, input: DriverSelfAvailabilityInput): Promise<MovingDriver> {
  const driver = await assertDriverSelf(userId);
  const active = await repo.findActiveAssignmentByDriver(driver.id);
  if (active && input.availability === 'available') {
    throw new ConflictError('You have an active job; you cannot mark yourself available');
  }
  await transaction(async (client) => {
    await repo.updateDriverAvailability(client, driver.id, { availability: input.availability, availabilityReason: null, changedBy: userId });
  });
  return (await repo.findDriver(driver.id))!;
}

export async function setDriverCompanyAvailability(userId: string, driverId: string, input: DriverCompanyAvailabilityInput, organizationId?: string | null): Promise<MovingDriver> {
  const { driver } = await assertCompanyManageDriver(userId, driverId, organizationId);
  const active = await repo.findActiveAssignmentByDriver(driver.id);
  if (active && (input.availability === 'available' || input.availability === 'busy')) {
    throw new ConflictError('Driver has an active job; availability cannot be overridden to available/busy');
  }
  if (driver.accountStatus === 'suspended' && input.availability === 'available') {
    throw new ConflictError('A suspended driver account cannot be made available');
  }
  await transaction(async (client) => {
    await repo.updateDriverAvailability(client, driver.id, { availability: input.availability, availabilityReason: input.reason ?? null, changedBy: userId });
  });
  return (await repo.findDriver(driver.id))!;
}

export async function getDriverAvailabilityHistory(userId: string, driverId: string, organizationId?: string | null): Promise<MovingDriverAvailabilityHistoryEntry[]> {
  await assertCompanyManageDriver(userId, driverId, organizationId);
  return repo.listDriverAvailabilityHistory(driverId);
}

// ---- Document requirements (company config) ----
export async function listCompanyRequirements(userId: string, profileId: string, organizationId?: string | null): Promise<{ documentType: string; isMandatory: boolean }[]> {
  const context = await loadProviderContext(userId, organizationId);
  if (!context.effectiveProfileIds.includes(profileId)) throw new ForbiddenError('You may not manage this provider');
  return repo.listDocumentRequirements(profileId);
}

export async function setCompanyRequirement(userId: string, profileId: string, input: DocumentRequirementInput, organizationId?: string | null): Promise<{ documentType: string; isMandatory: boolean }[]> {
  const context = await loadProviderContext(userId, organizationId);
  if (!context.effectiveProfileIds.includes(profileId)) throw new ForbiddenError('You may not manage this provider');
  await transaction(async (client) => {
    await repo.upsertDocumentRequirement(client, profileId, input.documentType, input.isMandatory);
  });
  return repo.listDocumentRequirements(profileId);
}
