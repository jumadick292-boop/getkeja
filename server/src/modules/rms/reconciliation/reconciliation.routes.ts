// Reconciliation + receipts routes (Task 14.3).
// Mounted under /api/v1/rms/finance/reconciliation and /api/v1/rms/finance/receipts.
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import {
  paginationSchema,
  importEvidenceSchema,
  batchIdParamSchema,
  exceptionIdParamSchema,
  receiptIdParamSchema,
  runReconciliationSchema,
  exceptionQuerySchema,
  assignExceptionSchema,
  resolveExceptionSchema,
  rejectExceptionSchema,
  receiptQuerySchema,
  correctReceiptSchema,
} from './reconciliation.schema.js';
import * as c from './reconciliation.controller.js';

export function createReconciliationRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.post('/batches/import', validate(importEvidenceSchema), c.importEvidence);
  router.get('/batches', validate(paginationSchema, 'query'), c.listBatches);
  router.get('/batches/:batchId', validate(batchIdParamSchema, 'params'), c.getBatch);
  router.post('/batches/:batchId/run', validate(batchIdParamSchema, 'params'), validate(runReconciliationSchema), c.runReconciliation);
  router.get('/batches/:batchId/matches', validate(batchIdParamSchema, 'params'), validate(paginationSchema, 'query'), c.listMatches);
  router.get('/batches/:batchId/unmatched', validate(batchIdParamSchema, 'params'), validate(paginationSchema, 'query'), c.listUnmatched);

  router.get('/exceptions', validate(exceptionQuerySchema, 'query'), c.listExceptions);
  router.get('/exceptions/:exceptionId', validate(exceptionIdParamSchema, 'params'), c.getException);
  router.post('/exceptions/:exceptionId/assign', validate(exceptionIdParamSchema, 'params'), validate(assignExceptionSchema), c.assignException);
  router.post('/exceptions/:exceptionId/resolve', validate(exceptionIdParamSchema, 'params'), validate(resolveExceptionSchema), c.resolveException);
  router.post('/exceptions/:exceptionId/reject', validate(exceptionIdParamSchema, 'params'), validate(rejectExceptionSchema), c.rejectException);

  return router;
}

export function createReceiptsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', validate(receiptQuerySchema, 'query'), c.listReceipts);
  router.get('/:receiptId', validate(receiptIdParamSchema, 'params'), c.getReceipt);
  router.post('/:receiptId/correct', validate(receiptIdParamSchema, 'params'), validate(correctReceiptSchema), c.correctReceipt);
  router.post('/:receiptId/void', validate(receiptIdParamSchema, 'params'), validate(correctReceiptSchema), c.voidReceipt);

  return router;
}