// Utilities configuration routes (Task 14.7.1) — mounted at /api/v1/rms/utilities.
import { Router } from 'express';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import * as s from './utilities.schema.js';
import * as c from './utilities.controller.js';

export function createUtilitiesRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/utility-types', c.listTypes);
  router.get('/configurations', validate(s.listQuery, 'query'), c.list);
  router.post('/configurations', validate(s.createConfigSchema), c.create);
  router.get('/properties/:propertyId/configurations', validate(s.propertyParam, 'params'), c.listByProperty);
  router.get('/properties/:propertyId/units', validate(s.propertyParam, 'params'), c.listUnits);
  router.get('/configurations/:id', validate(s.idParam, 'params'), c.detail);
  router.patch('/configurations/:id', validate(s.idParam, 'params'), validate(s.updateConfigSchema), c.update);
  router.post('/configurations/:id/deactivate', validate(s.idParam, 'params'), validate(s.deactivateSchema), c.deactivate);

  // Task 14.7.2 — providers, accounts, tariffs, meters, groups.
  router.get('/providers', validate(s.providerListQuery, 'query'), c.listProviders);
  router.post('/providers', validate(s.providerSchema), c.createProvider);
  router.get('/providers/:id', validate(s.idParam, 'params'), c.getProvider);
  router.patch('/providers/:id', validate(s.idParam, 'params'), validate(s.providerUpdateSchema), c.updateProvider);
  router.post('/providers/:id/status', validate(s.idParam, 'params'), validate(s.providerStatusSchema), c.setProviderStatus);

  router.get('/accounts', validate(s.accountListQuery, 'query'), c.listAccounts);
  router.post('/accounts', validate(s.accountSchema), c.createAccount);
  router.get('/accounts/:id/reveal', validate(s.idParam, 'params'), c.revealAccount);
  router.get('/accounts/:id', validate(s.idParam, 'params'), c.getAccount);
  router.patch('/accounts/:id', validate(s.idParam, 'params'), validate(s.accountUpdateSchema), c.updateAccount);
  router.post('/accounts/:id/deactivate', validate(s.idParam, 'params'), c.deactivateAccount);

  router.get('/tariffs', validate(s.tariffListQuery, 'query'), c.listTariffs);
  router.post('/tariffs', validate(s.tariffSchema), c.createTariff);
  router.get('/tariffs/:id', validate(s.idParam, 'params'), c.getTariff);
  router.post('/tariffs/:id/status', validate(s.idParam, 'params'), validate(s.providerStatusSchema), c.setTariffStatus);

  router.get('/meters', validate(s.meterListQuery, 'query'), c.listMeters);
  router.post('/meters', validate(s.meterSchema), c.createMeter);
  router.get('/meters/:id', validate(s.idParam, 'params'), c.getMeter);
  router.patch('/meters/:id', validate(s.idParam, 'params'), validate(s.meterUpdateSchema), c.updateMeter);
  router.post('/meters/:id/lifecycle', validate(s.idParam, 'params'), validate(s.meterLifecycleSchema), c.meterLifecycle);

  router.get('/groups', validate(s.groupListQuery, 'query'), c.listGroups);
  router.post('/groups', validate(s.groupSchema), c.createGroup);
  router.get('/groups/:id', validate(s.idParam, 'params'), c.getGroup);
  router.post('/groups/:id/status', validate(s.idParam, 'params'), validate(s.groupStatusSchema), c.setGroupStatus);
  router.patch('/groups/:id/allocation', validate(s.idParam, 'params'), validate(s.groupAllocationSchema), c.setGroupAllocation);
  router.post('/groups/:id/units', validate(s.idParam, 'params'), validate(s.groupUnitSchema), c.addGroupUnit);
  router.delete('/groups/:id/units/:unitId', validate(s.idParam, 'params'), c.removeGroupUnit);

  // Task 14.7.3 — readings, consumption, anomalies.
  router.get('/readings', validate(s.readingListQuery, 'query'), c.listReadings);
  router.post('/readings', validate(s.readingSchema), c.submitReading);
  router.get('/readings/:id', validate(s.idParam, 'params'), c.getReading);
  router.post('/readings/:id/verify', validate(s.idParam, 'params'), validate(s.verifySchema), c.verifyReading);
  router.post('/readings/:id/reject', validate(s.idParam, 'params'), validate(s.rejectSchema), c.rejectReading);
  router.post('/readings/:id/correct', validate(s.idParam, 'params'), validate(s.correctionSchema), c.correctReading);
  router.get('/meters/:meterId/consumption', validate(s.meterIdParam, 'params'), c.meterConsumption);
  router.get('/billing-runs/:id/supplier-bill', validate(s.idParam, 'params'), c.getSupplierBillAllocation);
  router.post('/billing-runs/:id/supplier-bill', validate(s.idParam, 'params'), validate(s.supplierBillAllocationSchema), c.linkSupplierBillAllocation);
  router.post('/supplier-bill-allocations/:id/reverse', validate(s.idParam, 'params'), validate(s.reverseSupplierBillAllocationSchema), c.reverseSupplierBillAllocation);
  router.post('/readings/:id/bill', validate(s.idParam, 'params'), c.billReading);
  router.get('/billing-runs', validate(s.billingRunsQuery, 'query'), c.listBillingRuns);

  router.get('/anomalies', validate(s.anomalyListQuery, 'query'), c.listAnomalies);
  router.post('/anomalies/:id/resolve', validate(s.idParam, 'params'), validate(s.anomalyResolveSchema), c.resolveAnomaly);

  return router;
}