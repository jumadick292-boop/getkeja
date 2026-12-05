// Moving & relocation operations routes (Task 13.6) — mounted at /api/v1/moving.
// Customer job tracking + provider operational management share one engine.
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import {
  movingJobListQuerySchema,
  movingJobIdParamsSchema,
  movingCancelSchema,
  movingProgressSchema,
  movingFailSchema,
  assignStaffSchema,
  checklistUpdateSchema,
  createAssessmentSchema,
  assessmentIdParamsSchema,
  respondAssessmentSchema,
  completeAssessmentSchema,
  proposeRescheduleSchema,
  scheduleChangeIdParamsSchema,
  decideRescheduleSchema,
  proposeAmendmentSchema,
  amendmentIdParamsSchema,
  decideAmendmentSchema,
  completionSubmissionSchema,
  customerConfirmationSchema,
  createMovingJobSchema,
  createVehicleSchema,
  updateVehicleSchema,
  vehicleIdParamsSchema,
  createDriverSchema,
  updateDriverSchema,
  driverIdParamsSchema,
  assignDriverVehicleSchema,
  updateLocationSchema,
  inviteDriverSchema,
  acceptDriverInvitationSchema,
  driverAccountStatusSchema,
  driverChangePasswordSchema,
  uploadDriverDocumentSchema,
  reviewDriverDocumentSchema,
  driverSelfAvailabilitySchema,
  driverCompanyAvailabilitySchema,
  documentRequirementSchema,
  documentIdParamsSchema,
} from './moving.schemas.js';
import { receiveVerificationDocument } from '../profile/verification-document-upload.middleware.js';
import {
  listCustomerJobs,
  getCustomerJob,
  cancelJob,
  confirmCompletion,
  respondAssessment,
  customerProposeReschedule,
  decideReschedule,
  decideAmendment,
  createJob,
  listProviderJobs,
  getProviderJob,
  updateProgress,
  failJob,
  providerCancelJob,
  assignStaff,
  updateChecklist,
  requestAssessment,
  completeAssessment,
  providerProposeReschedule,
  proposeAmendment,
  submitCompletion,
  listVehicles,
  createVehicle,
  updateVehicle,
  listDrivers,
  createDriver,
  updateDriver,
  assignDriverVehicle,
  updateJobLocation,
  getCustomerJobLocation,
  getProviderJobLocation,
  inviteDriver,
  resendDriverInvitation,
  revokeDriverInvitation,
  setDriverAccountStatus,
  getDriverSelf,
  acceptDriverInvitation,
  driverChangePassword,
  listDriverSelfJobs,
  getDriverSelfJob,
  driverUpdateProgress,
  driverUpdateLocation,
  driverGetJobLocation,
  driverGetJobRoute,
  providerGetJobRoute,
  getJobAssignments,
  getDriverCompliance,
  driverUploadDocument,
  driverReplaceDocument,
  driverDocumentDownloadUrl,
  companyListDriverDocuments,
  companyDocumentDownloadUrl,
  companyReviewDocument,
  setDriverSelfAvailability,
  setDriverCompanyAvailability,
  getDriverAvailabilityHistory,
  getDriverReadiness,
  listCompanyRequirements,
  setCompanyRequirement,
} from './moving.controller.js';

const jobAssessmentParams = z.object({ jobId: z.string().uuid(), assessmentId: z.string().uuid() });
const jobChangeParams = z.object({ jobId: z.string().uuid(), changeId: z.string().uuid() });
const jobAmendmentParams = z.object({ jobId: z.string().uuid(), amendmentId: z.string().uuid() });

export function createMovingRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // ---- Customer ----
  router.get('/jobs', validate(movingJobListQuerySchema, 'query'), listCustomerJobs);
  router.get('/jobs/:jobId', validate(movingJobIdParamsSchema, 'params'), getCustomerJob);
  router.post('/jobs/:jobId/cancel', validate(movingJobIdParamsSchema, 'params'), validate(movingCancelSchema, 'body'), cancelJob);
  router.post('/jobs/:jobId/confirm-completion', validate(movingJobIdParamsSchema, 'params'), validate(customerConfirmationSchema, 'body'), confirmCompletion);
  router.post('/jobs/:jobId/assessments/:assessmentId/respond', validate(jobAssessmentParams, 'params'), validate(respondAssessmentSchema, 'body'), respondAssessment);
  router.post('/jobs/:jobId/reschedule', validate(movingJobIdParamsSchema, 'params'), validate(proposeRescheduleSchema, 'body'), customerProposeReschedule);
  router.post('/jobs/:jobId/schedule-changes/:changeId/decide', validate(jobChangeParams, 'params'), validate(decideRescheduleSchema, 'body'), decideReschedule);
  router.post('/jobs/:jobId/amendments/:amendmentId/decide', validate(jobAmendmentParams, 'params'), validate(decideAmendmentSchema, 'body'), decideAmendment);

  // ---- Provider ----
  router.post('/provider/jobs', validate(createMovingJobSchema, 'body'), createJob);
  router.get('/provider/jobs', validate(movingJobListQuerySchema, 'query'), listProviderJobs);
  router.get('/provider/jobs/:jobId', validate(movingJobIdParamsSchema, 'params'), getProviderJob);
  router.post('/provider/jobs/:jobId/progress', validate(movingJobIdParamsSchema, 'params'), validate(movingProgressSchema, 'body'), updateProgress);
  router.post('/provider/jobs/:jobId/fail', validate(movingJobIdParamsSchema, 'params'), validate(movingFailSchema, 'body'), failJob);
  router.post('/provider/jobs/:jobId/cancel', validate(movingJobIdParamsSchema, 'params'), validate(movingCancelSchema, 'body'), providerCancelJob);
  router.post('/provider/jobs/:jobId/staff', validate(movingJobIdParamsSchema, 'params'), validate(assignStaffSchema, 'body'), assignStaff);
  router.put('/provider/jobs/:jobId/checklist', validate(movingJobIdParamsSchema, 'params'), validate(checklistUpdateSchema, 'body'), updateChecklist);
  router.post('/provider/jobs/:jobId/assessments', validate(movingJobIdParamsSchema, 'params'), validate(createAssessmentSchema, 'body'), requestAssessment);
  router.post('/provider/jobs/:jobId/assessments/:assessmentId/complete', validate(jobAssessmentParams, 'params'), validate(completeAssessmentSchema, 'body'), completeAssessment);
  router.post('/provider/jobs/:jobId/reschedule', validate(movingJobIdParamsSchema, 'params'), validate(proposeRescheduleSchema, 'body'), providerProposeReschedule);
  router.post('/provider/jobs/:jobId/amendments', validate(movingJobIdParamsSchema, 'params'), validate(proposeAmendmentSchema, 'body'), proposeAmendment);
  router.post('/provider/jobs/:jobId/completion', validate(movingJobIdParamsSchema, 'params'), validate(completionSubmissionSchema, 'body'), submitCompletion);

  // ---- Provider fleet (vehicles + drivers) ----
  router.get('/provider/vehicles', validate(z.object({ profileId: z.string().uuid().optional(), organizationId: z.string().uuid().optional() }), 'query'), listVehicles);
  router.post('/provider/vehicles', validate(z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() }), 'query'), validate(createVehicleSchema, 'body'), createVehicle);
  router.patch('/provider/vehicles/:vehicleId', validate(vehicleIdParamsSchema, 'params'), validate(updateVehicleSchema, 'body'), updateVehicle);
  router.get('/provider/drivers', validate(z.object({ profileId: z.string().uuid().optional(), organizationId: z.string().uuid().optional() }), 'query'), listDrivers);
  router.post('/provider/drivers', validate(z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() }), 'query'), validate(createDriverSchema, 'body'), createDriver);
  router.patch('/provider/drivers/:driverId', validate(driverIdParamsSchema, 'params'), validate(updateDriverSchema, 'body'), updateDriver);

  // ---- Driver accounts (Task 14.15) ----
  router.post('/provider/drivers/invite', validate(z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() }), 'query'), validate(inviteDriverSchema, 'body'), inviteDriver);
  router.post('/provider/drivers/:driverId/resend-invitation', validate(driverIdParamsSchema, 'params'), resendDriverInvitation);
  router.post('/provider/drivers/:driverId/revoke-invitation', validate(driverIdParamsSchema, 'params'), revokeDriverInvitation);
  router.post('/provider/drivers/:driverId/status', validate(driverIdParamsSchema, 'params'), validate(driverAccountStatusSchema, 'body'), setDriverAccountStatus);

  // ---- Assignment + live location ----
  router.post('/provider/jobs/:jobId/assign', validate(movingJobIdParamsSchema, 'params'), validate(assignDriverVehicleSchema, 'body'), assignDriverVehicle);
  router.get('/provider/jobs/:jobId/assignments', validate(movingJobIdParamsSchema, 'params'), getJobAssignments);
  router.post('/provider/jobs/:jobId/location', validate(movingJobIdParamsSchema, 'params'), validate(updateLocationSchema, 'body'), updateJobLocation);
  router.get('/provider/jobs/:jobId/location', validate(movingJobIdParamsSchema, 'params'), getProviderJobLocation);
  router.get('/provider/jobs/:jobId/route', validate(movingJobIdParamsSchema, 'params'), providerGetJobRoute);
  router.get('/jobs/:jobId/location', validate(movingJobIdParamsSchema, 'params'), getCustomerJobLocation);

  // ---- Driver self-service (company-issued accounts) ----
  router.get('/driver/me', getDriverSelf);
  router.post('/driver/accept-invitation', validate(acceptDriverInvitationSchema, 'body'), acceptDriverInvitation);
  router.post('/driver/change-password', validate(driverChangePasswordSchema, 'body'), driverChangePassword);
  router.get('/driver/jobs', listDriverSelfJobs);
  router.get('/driver/jobs/:jobId', validate(movingJobIdParamsSchema, 'params'), getDriverSelfJob);
  router.post('/driver/jobs/:jobId/progress', validate(movingJobIdParamsSchema, 'params'), validate(movingProgressSchema, 'body'), driverUpdateProgress);
  router.post('/driver/jobs/:jobId/location', validate(movingJobIdParamsSchema, 'params'), validate(updateLocationSchema, 'body'), driverUpdateLocation);
  router.get('/driver/jobs/:jobId/location', validate(movingJobIdParamsSchema, 'params'), driverGetJobLocation);
  router.get('/driver/jobs/:jobId/route', validate(movingJobIdParamsSchema, 'params'), driverGetJobRoute);

  // ---- Driver compliance documents + availability (Task 14.17) ----
  router.get('/driver/compliance', getDriverCompliance);
  router.post('/driver/documents', receiveVerificationDocument, validate(uploadDriverDocumentSchema, 'body'), driverUploadDocument);
  router.post('/driver/documents/:documentId/replace', validate(documentIdParamsSchema, 'params'), receiveVerificationDocument, validate(uploadDriverDocumentSchema, 'body'), driverReplaceDocument);
  router.get('/driver/documents/:documentId/download-url', validate(documentIdParamsSchema, 'params'), driverDocumentDownloadUrl);
  router.post('/driver/availability', validate(driverSelfAvailabilitySchema, 'body'), setDriverSelfAvailability);

  // ---- Company compliance review + availability (Task 14.17) ----
  router.get('/provider/drivers/:driverId/documents', validate(driverIdParamsSchema, 'params'), companyListDriverDocuments);
  router.get('/provider/drivers/:driverId/readiness', validate(driverIdParamsSchema, 'params'), getDriverReadiness);
  router.post('/provider/drivers/:driverId/availability', validate(driverIdParamsSchema, 'params'), validate(driverCompanyAvailabilitySchema, 'body'), setDriverCompanyAvailability);
  router.get('/provider/drivers/:driverId/availability/history', validate(driverIdParamsSchema, 'params'), getDriverAvailabilityHistory);
  router.get('/provider/documents/:documentId/download-url', validate(documentIdParamsSchema, 'params'), companyDocumentDownloadUrl);
  router.post('/provider/documents/:documentId/review', validate(documentIdParamsSchema, 'params'), validate(reviewDriverDocumentSchema, 'body'), companyReviewDocument);
  router.get('/provider/document-requirements', validate(z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() }), 'query'), listCompanyRequirements);
  router.post('/provider/document-requirements', validate(z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() }), 'query'), validate(documentRequirementSchema, 'body'), setCompanyRequirement);

  return router;
}