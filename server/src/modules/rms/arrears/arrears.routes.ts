// Arrears & debt management routes (Task 14.3/14.4) — mounted at /api/v1/rms/arrears.
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import * as s from './arrears.schema.js';
import * as c from './arrears.controller.js';

export function createArrearsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/summary', validate(s.summaryQuery, 'query'), c.summary);
  router.get('/invoices', validate(s.listInvoicesQuery, 'query'), c.listInvoices);
  router.get('/invoices/:invoiceId', validate(s.invoiceIdParam, 'params'), c.detail);
  router.get('/properties/:propertyId/summary', validate(s.propertyIdParam, 'params'), c.propertySummary);
  router.get('/tenancies/:tenancyId/summary', validate(s.tenancyIdParam, 'params'), c.tenancySummary);
  router.get('/mine', c.mine);
  router.get('/ageing', validate(s.summaryQuery, 'query'), c.ageing);

  router.post('/promises', validate(s.createPromiseSchema), c.createPromise);
  router.post('/promises/:promiseId/respond', validate(s.promiseIdParam, 'params'), validate(s.respondPromiseSchema), c.respondPromise);
  router.get('/promises', validate(s.promisesQuery, 'query'), c.listPromises);

  router.post('/disputes', validate(s.createDisputeSchema), c.submitDispute);
  router.get('/disputes', validate(s.disputesQuery, 'query'), c.listDisputes);
  router.get('/disputes/:disputeId', validate(s.disputeIdParam, 'params'), c.getDispute);
  router.post('/disputes/:disputeId/review', validate(s.disputeIdParam, 'params'), validate(s.reviewDisputeSchema), c.reviewDispute);
  router.post('/disputes/:disputeId/withdraw', validate(s.disputeIdParam, 'params'), c.withdrawDispute);

  router.post('/reminders/generate', validate(s.generateRemindersSchema), c.generateReminders);
  router.get('/reminders', validate(s.remindersQuery, 'query'), c.listReminders);
  router.get('/activity', validate(s.activityQuery, 'query'), c.activity);

  return router;
}