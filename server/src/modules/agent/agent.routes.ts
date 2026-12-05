// Agent operations routes (Task 14.10) — mounted at /api/v1/agent.
import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import * as c from './agent.controller.js';

export function createAgentRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/dashboard', c.getDashboard);
  router.get('/listings', c.listListings);
  router.get('/enquiries', c.listEnquiries);
  router.get('/enquiries/assigned', c.listAssignedEnquiries);
  router.get('/viewings', c.listViewings);
  router.get('/viewings/assigned', c.listAssignedViewings);
  router.post('/viewings/:visitId/confirm', c.confirmViewing);
  router.post('/viewings/:visitId/complete', c.completeViewing);
  router.post('/viewings/:visitId/no-show', c.markNoShow);
  router.post('/enquiries/:enquiryId/follow-up', c.recordEnquiryFollowUp);
  router.get('/applications', c.listApplications);
  router.get('/profile', c.getProfile);
  return router;
}