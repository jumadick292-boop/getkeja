// Landlord statements routes (Task 14.6) — mounted at /api/v1/rms/statements.
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import * as s from './statements.schema.js';
import * as c from './statements.controller.js';

export function createStatementsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/dashboard', c.dashboard);
  router.post('/preview', validate(s.statementRequestSchema), c.preview);
  router.post('/', validate(s.statementRequestSchema), c.generate);
  router.get('/', validate(s.historyQuery, 'query'), c.history);
  router.get('/:id', validate(s.idParam, 'params'), c.detail);
  router.get('/:id/transactions', validate(s.idParam, 'params'), validate(s.txQuery, 'query'), c.transactions);
  router.get('/:id/reconciliation', validate(s.idParam, 'params'), c.reconciliation);
  router.get('/:id/export', validate(s.idParam, 'params'), validate(s.exportQuery, 'query'), c.exportFile);

  return router;
}