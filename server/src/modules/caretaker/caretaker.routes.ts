// Caretaker operations routes (Task 14.10) — mounted at /api/v1/caretaker.
import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import * as c from './caretaker.controller.js';

export function createCaretakerRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/dashboard', c.getDashboard);
  router.get('/properties', c.listProperties);
  router.get('/maintenance', c.listMaintenance);
  router.get('/maintenance/:requestId', c.getMaintenanceDetail);
  router.patch('/maintenance/:requestId', c.updateMaintenance);
  router.get('/readings', c.listReadings);
  router.get('/viewings/assigned', c.listAssignedViewings);
  router.get('/viewings/:visitId', c.getViewingDetail);
  router.post('/viewings/:visitId/coordinate', c.recordViewingCoordination);
  router.get('/profile', c.getProfile);
  return router;
}