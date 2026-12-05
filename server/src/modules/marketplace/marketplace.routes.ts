// Service marketplace routes (Task 13.5) — mounted at /api/v1/marketplace.
// Customer request lifecycle + provider quotation inbox share one engine.
import { Router } from 'express';
import multer from 'multer';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { requirePermission } from '../auth/authorization.middleware.js';
import { validate } from '../../middleware/validate.js';
import { createRateLimiter } from '../../middleware/rate-limit.js';
import { HttpError, ValidationError } from '../../shared/errors.js';
import {
  createServiceRequestSchema,
  serviceRequestListQuerySchema,
  serviceRequestIdParamsSchema,
  cancelServiceRequestSchema,
  submitQuotationSchema,
  quotationIdParamsSchema,
  withdrawQuotationSchema,
  acceptQuotationSchema,
  providerInboxQuerySchema,
} from './marketplace.schemas.js';
import { z } from 'zod';
import {
  browseCategories,
  createRequest,
  listMyRequests,
  getMyRequest,
  cancelRequest,
  acceptQuotation,
  providerInbox,
  providerRequestDetail,
  submitQuotation,
  withdrawQuotation,
  createOperationsJob,
  listFailedOperationsHandoffs,
  requeueOperationsHandoff,
  uploadRequestAttachment,
  downloadRequestAttachment,
} from './marketplace.controller.js';

const requestQuotationParamsSchema = z.object({
  requestId: z.string().uuid(),
  quotationId: z.string().uuid(),
});
const categoryQuerySchema = z.object({ domain: z.string().trim().max(40).optional() });
const attachmentIdParamsSchema = z.object({ attachmentId: z.string().uuid() });
const failedHandoffsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
const requeueHandoffBodySchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4, parts: 5 },
  fileFilter: (_req, file, callback) => {
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(new ValidationError('Use a PDF, JPEG, PNG, or WebP attachment'));
      return;
    }
    callback(null, true);
  },
});

const receiveAttachment: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  attachmentUpload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(error.code === 'LIMIT_FILE_SIZE'
        ? new HttpError('Attachment must be 10 MB or smaller', 413)
        : new ValidationError('Invalid attachment upload form'));
      return;
    }
    next(error);
  });
};

export function createMarketplaceRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  const attachmentRateLimit = createRateLimiter({
    windowMs: 60_000,
    max: 20,
    keyPrefix: 'marketplace-attachments',
    identifierField: 'userId',
    ipMax: 60,
  });

  // ---- Catalogue ----
  router.get('/categories', validate(categoryQuerySchema, 'query'), browseCategories);

  // ---- Customer requests ----
  router.post('/requests', validate(createServiceRequestSchema, 'body'), createRequest);
  router.get('/requests', validate(serviceRequestListQuerySchema, 'query'), listMyRequests);
  router.get('/requests/:requestId', validate(serviceRequestIdParamsSchema, 'params'), getMyRequest);
  router.post('/requests/:requestId/cancel', validate(serviceRequestIdParamsSchema, 'params'), validate(cancelServiceRequestSchema, 'body'), cancelRequest);
  router.post(
    '/requests/:requestId/attachments',
    validate(serviceRequestIdParamsSchema, 'params'),
    attachmentRateLimit,
    receiveAttachment,
    uploadRequestAttachment,
  );
  router.get(
    '/attachments/:attachmentId/download',
    validate(attachmentIdParamsSchema, 'params'),
    downloadRequestAttachment,
  );
  router.post(
    '/requests/:requestId/quotations/:quotationId/accept',
    validate(requestQuotationParamsSchema, 'params'),
    validate(acceptQuotationSchema, 'body'),
    acceptQuotation,
  );

  // ---- Provider quotation inbox ----
  router.get('/provider/inbox', validate(providerInboxQuerySchema, 'query'), providerInbox);
  router.get('/provider/requests/:requestId', validate(serviceRequestIdParamsSchema, 'params'), providerRequestDetail);
  router.post('/provider/requests/:requestId/quotations', validate(serviceRequestIdParamsSchema, 'params'), validate(submitQuotationSchema, 'body'), submitQuotation);
  router.post('/provider/quotations/:quotationId/withdraw', validate(quotationIdParamsSchema, 'params'), validate(withdrawQuotationSchema, 'body'), withdrawQuotation);
  router.post('/provider/requests/:requestId/operations-job', validate(serviceRequestIdParamsSchema, 'params'), createOperationsJob);

  // Restricted operational recovery surface; every attempt is recorded in
  // service-request history and the worker remains responsible for processing.
  router.get(
    '/operations-handoffs/failed',
    requirePermission('marketplace.handoffs.recover'),
    validate(failedHandoffsQuerySchema, 'query'),
    listFailedOperationsHandoffs,
  );
  router.post(
    '/operations-handoffs/:requestId/requeue',
    requirePermission('marketplace.handoffs.recover'),
    validate(serviceRequestIdParamsSchema, 'params'),
    validate(requeueHandoffBodySchema, 'body'),
    requeueOperationsHandoff,
  );

  return router;
}