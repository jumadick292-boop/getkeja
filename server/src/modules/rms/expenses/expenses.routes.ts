// Property expenses routes (Task 14.5) — mounted at /api/v1/rms/expenses.
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import * as s from './expenses.schema.js';
import * as c from './expenses.controller.js';

export function createExpensesRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.post('/', validate(s.createExpenseSchema), c.create);
  router.get('/', validate(s.listQuery, 'query'), c.list);
  router.get('/reports', validate(s.reportsQuery, 'query'), c.reports);
  router.get('/suppliers', c.suppliers);
  router.post('/suppliers', validate(s.supplierSchema), c.createSupplier);
  router.get('/schedules', validate(s.scheduleListQuery, 'query'), c.schedules);
  router.post('/schedules', validate(s.scheduleSchema), c.createSchedule);
  router.post('/schedules/:id/status', validate(s.idParam, 'params'), validate(s.scheduleStatusSchema), c.setScheduleStatus);

  router.get('/:id', validate(s.idParam, 'params'), c.detail);
  router.patch('/:id', validate(s.idParam, 'params'), validate(s.updateExpenseSchema), c.update);
  router.post('/:id/submit', validate(s.idParam, 'params'), c.submit);
  router.post('/:id/approve', validate(s.idParam, 'params'), c.approve);
  router.post('/:id/reject', validate(s.idParam, 'params'), validate(s.rejectSchema), c.reject);
  router.post('/:id/cancel', validate(s.idParam, 'params'), validate(s.cancelSchema), c.cancel);
  router.post('/:id/payments', validate(s.idParam, 'params'), validate(s.paymentSchema), c.pay);
  router.post('/:id/payments/:paymentId/reverse', validate(s.reverseParam, 'params'), validate(s.reverseSchema), c.reversePayment);

  return router;
}