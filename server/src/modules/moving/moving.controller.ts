// Moving & relocation operations controller (Task 13.6).
import type { Request, Response } from 'express';
import { ForbiddenError, ValidationError } from '../../shared/errors.js';
import type { AuthUser } from '../auth/auth.types.js';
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
  InviteDriverInput,
  UploadDriverDocumentInput,
  ReviewDriverDocumentInput,
  DriverSelfAvailabilityInput,
  DriverCompanyAvailabilityInput,
  DocumentRequirementInput,
  MovingProgressInput,
  ProposeAmendmentInput,
  ProposeRescheduleInput,
  UpdateDriverInput,
  UpdateLocationInput,
  UpdateVehicleInput,
} from './moving.schemas.js';
import type { MovingJobStatus } from './moving.types.js';
import * as service from './moving.service.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function assertAuth(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

// ---- Customer ----
export async function listCustomerJobs(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const q = req.query as unknown as { status?: MovingJobStatus; limit: number; offset: number };
  const result = await service.listCustomerJobs(userId, q);
  res.json({ success: true, data: result.rows, pagination: { total: result.total, limit: q.limit, offset: q.offset } });
}

export async function getCustomerJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getCustomerJob(userId, req.params.jobId as string) });
}

export async function cancelJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const body = req.body as { reason: string };
  res.json({ success: true, data: await service.cancelJob(userId, req.params.jobId as string, body.reason) });
}

export async function confirmCompletion(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.confirmCompletion(userId, req.params.jobId as string, req.body as CustomerConfirmationInput) });
}

export async function respondAssessment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const body = req.body as { accept: boolean; customerNotes?: string };
  res.json({ success: true, data: await service.respondAssessment(userId, req.params.assessmentId as string, body.accept, body.customerNotes) });
}

export async function customerProposeReschedule(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.proposeReschedule(userId, req.params.jobId as string, req.body as ProposeRescheduleInput) });
}

export async function decideReschedule(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const body = req.body as { accept: boolean };
  res.json({ success: true, data: await service.decideReschedule(userId, req.params.jobId as string, req.params.changeId as string, body.accept) });
}

export async function decideAmendment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const body = req.body as { accept: boolean };
  res.json({ success: true, data: await service.decideAmendment(userId, req.params.jobId as string, req.params.amendmentId as string, body.accept) });
}

// ---- Provider ----
export async function createJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.status(201).json({ success: true, data: await service.createJobFromQuotation(userId, req.body as CreateMovingJobInput, organizationId ?? null) });
}

export async function listProviderJobs(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const q = req.query as unknown as { status?: MovingJobStatus; organizationId?: string; limit: number; offset: number };
  const result = await service.listProviderJobs(userId, {
    status: q.status,
    organizationId: str(q.organizationId),
    limit: q.limit,
    offset: q.offset,
  });
  res.json({ success: true, data: result.rows, pagination: { total: result.total, limit: q.limit, offset: q.offset } });
}

export async function getProviderJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.json({ success: true, data: await service.getProviderJob(userId, req.params.jobId as string, organizationId ?? null) });
}

export async function updateProgress(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.json({ success: true, data: await service.updateProgress(userId, req.params.jobId as string, req.body as MovingProgressInput, organizationId ?? null) });
}

export async function failJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  const body = req.body as { reason: string };
  res.json({ success: true, data: await service.failJob(userId, req.params.jobId as string, body.reason, organizationId ?? null) });
}

export async function providerCancelJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const body = req.body as { reason: string };
  res.json({ success: true, data: await service.cancelJob(userId, req.params.jobId as string, body.reason) });
}

export async function assignStaff(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.json({ success: true, data: await service.assignStaff(userId, req.params.jobId as string, req.body as AssignStaffInput, organizationId ?? null) });
}

export async function updateChecklist(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  const body = req.body as { items: Record<string, boolean> };
  res.json({ success: true, data: await service.updateChecklist(userId, req.params.jobId as string, body.items, organizationId ?? null) });
}

export async function requestAssessment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.status(201).json({ success: true, data: await service.requestAssessment(userId, req.params.jobId as string, req.body as CreateAssessmentInput, organizationId ?? null) });
}

export async function completeAssessment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  const body = req.body as { outcome: string; providerNotes?: string };
  res.json({ success: true, data: await service.completeAssessment(userId, req.params.assessmentId as string, body.outcome, body.providerNotes, organizationId ?? null) });
}

export async function providerProposeReschedule(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.proposeReschedule(userId, req.params.jobId as string, req.body as ProposeRescheduleInput) });
}

export async function proposeAmendment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.status(201).json({ success: true, data: await service.proposeAmendment(userId, req.params.jobId as string, req.body as ProposeAmendmentInput, organizationId ?? null) });
}

export async function submitCompletion(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const organizationId = str(req.query.organizationId);
  res.json({ success: true, data: await service.submitCompletion(userId, req.params.jobId as string, req.body as CompletionSubmissionInput, organizationId ?? null) });
}

// ---- Fleet (provider) ----
export async function listVehicles(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.listVehicles(userId, str(req.query.profileId), str(req.query.organizationId)) });
}

export async function createVehicle(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const profileId = str(req.query.profileId);
  if (!profileId) throw new ForbiddenError('profileId is required');
  res.status(201).json({ success: true, data: await service.createVehicle(userId, req.body as CreateVehicleInput, profileId, str(req.query.organizationId)) });
}

export async function updateVehicle(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.updateVehicle(userId, req.params.vehicleId as string, req.body as UpdateVehicleInput, str(req.query.organizationId)) });
}

export async function listDrivers(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.listDrivers(userId, str(req.query.profileId), str(req.query.organizationId)) });
}

export async function createDriver(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const profileId = str(req.query.profileId);
  if (!profileId) throw new ForbiddenError('profileId is required');
  res.status(201).json({ success: true, data: await service.createDriver(userId, req.body as CreateDriverInput, profileId, str(req.query.organizationId)) });
}

export async function updateDriver(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.updateDriver(userId, req.params.driverId as string, req.body as UpdateDriverInput, str(req.query.organizationId)) });
}

// ---- Assignment + live location ----
export async function assignDriverVehicle(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.assignDriverVehicle(userId, req.params.jobId as string, req.body as AssignDriverVehicleInput, str(req.query.organizationId)) });
}

export async function updateJobLocation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.updateJobLocation(userId, req.params.jobId as string, req.body as UpdateLocationInput, str(req.query.organizationId)) });
}

export async function getCustomerJobLocation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getCustomerJobLocation(userId, req.params.jobId as string) });
}

export async function getProviderJobLocation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getProviderJobLocation(userId, req.params.jobId as string, str(req.query.organizationId)) });
}
// ---- Driver accounts (Task 14.15) ----
export async function inviteDriver(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const profileId = str(req.query.profileId);
  if (!profileId) throw new ForbiddenError('profileId is required');
  res.status(201).json({ success: true, data: await service.inviteDriver(userId, req.body as InviteDriverInput, profileId, str(req.query.organizationId)) });
}

export async function resendDriverInvitation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.resendDriverInvitation(userId, req.params.driverId as string, str(req.query.organizationId)) });
}

export async function revokeDriverInvitation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.revokeDriverInvitation(userId, req.params.driverId as string, str(req.query.organizationId)) });
}

export async function setDriverAccountStatus(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.setDriverAccountStatus(userId, req.params.driverId as string, req.body as DriverAccountStatusInput, str(req.query.organizationId)) });
}

// ---- Driver self-service ----
export async function getDriverSelf(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getDriverSelf(userId) });
}

export async function acceptDriverInvitation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.acceptDriverInvitation(userId, req.body as AcceptDriverInvitationInput) });
}

export async function driverChangePassword(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverChangePassword(userId, req.body as DriverChangePasswordInput) });
}

export async function listDriverSelfJobs(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.listDriverSelfJobs(userId) });
}

export async function getDriverSelfJob(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getDriverSelfJob(userId, req.params.jobId as string) });
}

export async function driverUpdateProgress(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverUpdateProgress(userId, req.params.jobId as string, req.body as MovingProgressInput) });
}

export async function driverUpdateLocation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverUpdateLocation(userId, req.params.jobId as string, req.body as UpdateLocationInput) });
}

export async function driverGetJobLocation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverGetJobLocation(userId, req.params.jobId as string) });
}

// ---- Route / ETA (Task 14.16) ----
export async function driverGetJobRoute(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const to = (req.query.to === 'pickup' ? 'pickup' : 'destination') as 'pickup' | 'destination';
  res.json({ success: true, data: await service.driverGetJobRoute(userId, req.params.jobId as string, to) });
}

export async function providerGetJobRoute(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const to = (req.query.to === 'pickup' ? 'pickup' : 'destination') as 'pickup' | 'destination';
  res.json({ success: true, data: await service.providerGetJobRoute(userId, req.params.jobId as string, to, str(req.query.organizationId)) });
}

export async function getJobAssignments(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getJobAssignments(userId, req.params.jobId as string, str(req.query.organizationId)) });
}

// ---- Driver compliance documents + availability (Task 14.17) ----
function uploadedFile(req: AuthenticatedRequest) {
  const f = (req as unknown as { file?: { buffer: Buffer; mimetype: string; size: number; originalname: string } }).file;
  if (!f) throw new ValidationError('A file is required');
  return f;
}

export async function getDriverCompliance(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getDriverCompliance(userId) });
}

export async function driverUploadDocument(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.status(201).json({ success: true, data: await service.driverUploadDocument(userId, req.body as UploadDriverDocumentInput, uploadedFile(req)) });
}

export async function driverReplaceDocument(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverReplaceDocument(userId, req.params.documentId as string, req.body as UploadDriverDocumentInput, uploadedFile(req)) });
}

export async function driverDocumentDownloadUrl(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.driverDocumentDownloadUrl(userId, req.params.documentId as string) });
}

export async function companyListDriverDocuments(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.companyListDriverDocuments(userId, req.params.driverId as string, str(req.query.organizationId)) });
}

export async function companyDocumentDownloadUrl(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.companyDocumentDownloadUrl(userId, req.params.documentId as string, str(req.query.organizationId)) });
}

export async function companyReviewDocument(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.companyReviewDocument(userId, req.params.documentId as string, req.body as ReviewDriverDocumentInput, str(req.query.organizationId)) });
}

export async function setDriverSelfAvailability(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.setDriverSelfAvailability(userId, req.body as DriverSelfAvailabilityInput) });
}

export async function setDriverCompanyAvailability(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.setDriverCompanyAvailability(userId, req.params.driverId as string, req.body as DriverCompanyAvailabilityInput, str(req.query.organizationId)) });
}

export async function getDriverAvailabilityHistory(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getDriverAvailabilityHistory(userId, req.params.driverId as string, str(req.query.organizationId)) });
}

export async function getDriverReadiness(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getDriverReadiness(userId, req.params.driverId as string, str(req.query.organizationId)) });
}

export async function listCompanyRequirements(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const profileId = str(req.query.profileId);
  if (!profileId) throw new ForbiddenError('profileId is required');
  res.json({ success: true, data: await service.listCompanyRequirements(userId, profileId, str(req.query.organizationId)) });
}

export async function setCompanyRequirement(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const profileId = str(req.query.profileId);
  if (!profileId) throw new ForbiddenError('profileId is required');
  res.json({ success: true, data: await service.setCompanyRequirement(userId, profileId, req.body as DocumentRequirementInput, str(req.query.organizationId)) });
}
