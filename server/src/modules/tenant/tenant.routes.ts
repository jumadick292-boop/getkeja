// Tenant routes — tenant-facing API under /api/v1/tenant.
import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import {
  tenantDashboardQuerySchema,
  tenancyQuerySchema,
  tenantMaintenanceReportSchema,
  tenantGarbageRequestSchema,
  tenantMovingRequestSchema,
  tenantLaundryRequestSchema,
  tenantRequestListQuerySchema,
  notificationMarkReadSchema,
  signedUrlRequestSchema,
  tenantLifecycleRequestSchema,
  tenantMaintenanceCommentSchema,
  tenantResolutionFeedbackSchema,
  tenantDocumentUploadSchema,
} from './tenant.schema.js';
import { receiveTenantDocument } from './tenant-document-upload.middleware.js';
import {
  getTenantDashboard,
  getTenantTenancies,
  getTenantTenancyDetail,
  getTenantInvoices,
  getTenantPayments,
  getTenantInvoiceDetail,
  getTenantMaintenanceRequests,
  getTenantGarbageRequests,
  getTenantMovingRequests,
  getTenantLaundryRequests,
  getDocumentSignedUrl,
  createTenantMaintenanceRequest,
  createTenantGarbageRequest,
  createTenantMovingRequest,
  createTenantLaundryRequest,
  cancelTenantMaintenanceRequest,
  cancelTenantGarbageRequest,
  cancelTenantMovingRequest,
  cancelTenantLaundryRequest,
  createTenantLifecycleRequest,
  getTenantLifecycleRequests,
  getTenantLifecycleRequestDetail,
  withdrawTenantLifecycleRequest,
  getTenantDepositSettlement,
  getTenantMaintenanceRequestDetail,
  addTenantMaintenanceComment,
  submitTenantResolutionFeedback,
  getTenantTenancyParticipants,
  getTenantUtilities,
  uploadTenantDocument,
} from './tenant.controller.js';

export function createTenantRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  // Dashboard
  router.get(
    '/dashboard',
    validate(tenantDashboardQuerySchema, 'query'),
    getTenantDashboard,
  );

  // Tenancies
  router.get(
    '/tenancies',
    validate(tenancyQuerySchema, 'query'),
    getTenantTenancies,
  );
  router.get(
    '/tenancies/:tenancyId',
    getTenantTenancyDetail,
  );

  // Financial — invoices
  router.get('/invoices', getTenantInvoices);
  router.get('/invoices/:invoiceId', getTenantInvoiceDetail);

  // Financial — payments
  router.get('/payments', getTenantPayments);

  // Maintenance requests
  router.get(
    '/maintenance-requests',
    getTenantMaintenanceRequests,
  );
  router.post(
    '/maintenance-requests',
    validate(tenantMaintenanceReportSchema),
    createTenantMaintenanceRequest,
  );
  router.delete(
    '/maintenance-requests/:requestId',
    cancelTenantMaintenanceRequest,
  );
  router.get(
    '/maintenance-requests/:requestId',
    getTenantMaintenanceRequestDetail,
  );
  router.post(
    '/maintenance-requests/:requestId/comments',
    validate(tenantMaintenanceCommentSchema),
    addTenantMaintenanceComment,
  );
  router.post(
    '/maintenance-requests/:requestId/resolution-feedback',
    validate(tenantResolutionFeedbackSchema),
    submitTenantResolutionFeedback,
  );

  // Garbage collection requests
  router.get(
    '/garbage-requests',
    validate(tenantRequestListQuerySchema, 'query'),
    getTenantGarbageRequests,
  );
  router.post(
    '/garbage-requests',
    validate(tenantGarbageRequestSchema),
    createTenantGarbageRequest,
  );
  router.delete(
    '/garbage-requests/:requestId',
    cancelTenantGarbageRequest,
  );

  // Moving service requests
  router.get(
    '/moving-requests',
    validate(tenantRequestListQuerySchema, 'query'),
    getTenantMovingRequests,
  );
  router.post(
    '/moving-requests',
    validate(tenantMovingRequestSchema),
    createTenantMovingRequest,
  );
  router.delete(
    '/moving-requests/:requestId',
    cancelTenantMovingRequest,
  );

  // Laundry service requests
  router.get(
    '/laundry-requests',
    validate(tenantRequestListQuerySchema, 'query'),
    getTenantLaundryRequests,
  );
  router.post(
    '/laundry-requests',
    validate(tenantLaundryRequestSchema),
    createTenantLaundryRequest,
  );
  router.delete(
    '/laundry-requests/:requestId',
    cancelTenantLaundryRequest,
  );

  // Document signed URLs
  router.post(
    '/documents/signed-url',
    validate(signedUrlRequestSchema),
    getDocumentSignedUrl,
  );

  // Tenant document upload (multipart)
  router.post(
    '/documents',
    receiveTenantDocument,
    validate(tenantDocumentUploadSchema),
    uploadTenantDocument,
  );

  // Tenancy lifecycle requests (renewal / non-renewal / notice / inspection)
  router.get('/lifecycle-requests', getTenantLifecycleRequests);
  router.post(
    '/lifecycle-requests',
    validate(tenantLifecycleRequestSchema),
    createTenantLifecycleRequest,
  );
  router.get('/lifecycle-requests/:requestId', getTenantLifecycleRequestDetail);
  router.post('/lifecycle-requests/:requestId/withdraw', withdrawTenantLifecycleRequest);

  // Deposit settlement information (permitted)
  router.get('/deposit-settlement', getTenantDepositSettlement);

  // Authorized tenancy participants (read-only)
  router.get('/tenancies/:tenancyId/participants', getTenantTenancyParticipants);

  // Utilities (read-only, authoritative records)
  router.get('/utilities', getTenantUtilities);

  return router;
}
