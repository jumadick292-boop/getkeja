// Finance routes — mounted at /api/v1/rms/finance (Task 14.2).
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import {
  invoiceIdParamSchema,
  paymentIdParamSchema,
  allocationIdParamSchema,
  propertyIdParamSchema,
  entryIdParamSchema,
  allocateSchema,
  autoAllocateSchema,
  reverseSchema,
  unappliedQuerySchema,
  ledgerQuerySchema,
} from './finance.schema.js';
import {
  invoiceSummary,
  invoiceAllocations,
  reconcile,
  unapplied,
  allocate,
  autoAllocate,
  reverse,
  transactionDetail,
  ledger,
  ledgerLines,
  propertyActivity,
} from './finance.controller.js';

export function createFinanceRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/invoices/:invoiceId/summary', validate(invoiceIdParamSchema, 'params'), invoiceSummary);
  router.get('/invoices/:invoiceId/allocations', validate(invoiceIdParamSchema, 'params'), invoiceAllocations);
  router.get('/invoices/:invoiceId/reconcile', validate(invoiceIdParamSchema, 'params'), reconcile);

  router.get('/unapplied', validate(unappliedQuerySchema, 'query'), unapplied);

  router.post('/allocate', validate(allocateSchema), allocate);
  router.post('/allocate-auto', validate(autoAllocateSchema), autoAllocate);
  router.post('/allocations/:allocationId/reverse', validate(allocationIdParamSchema, 'params'), validate(reverseSchema), reverse);

  router.get('/transactions/:paymentId', validate(paymentIdParamSchema, 'params'), transactionDetail);

  router.get('/ledger', validate(ledgerQuerySchema, 'query'), ledger);
  router.get('/ledger/:entryId/lines', validate(entryIdParamSchema, 'params'), ledgerLines);

  router.get('/properties/:propertyId/activity', validate(propertyIdParamSchema, 'params'), propertyActivity);

  return router;
}