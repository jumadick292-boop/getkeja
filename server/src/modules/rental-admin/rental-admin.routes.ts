import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requirePermission } from '../auth/authorization.middleware.js';
import * as controller from './rental-admin.controller.js';
import {
  applicationAdminQuerySchema,
  listingAdminQuerySchema,
  propertyAdminQuerySchema,
  rentalAdminIdSchema,
  tenancyAdminQuerySchema,
} from './rental-admin.schema.js';

export function createRentalAdminRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.use(requirePermission('rental.operations.view'));

  router.get('/overview', controller.overview);
  router.get('/properties', validate(propertyAdminQuerySchema, 'query'), controller.properties);
  router.get('/properties/:id', validate(rentalAdminIdSchema, 'params'), controller.propertyDetail);
  router.get('/listings', validate(listingAdminQuerySchema, 'query'), controller.listings);
  router.get('/listings/:id', validate(rentalAdminIdSchema, 'params'), controller.listingDetail);
  router.get('/applications', validate(applicationAdminQuerySchema, 'query'), controller.applications);
  router.get('/applications/:id', validate(rentalAdminIdSchema, 'params'), controller.applicationDetail);
  router.get('/tenancies', validate(tenancyAdminQuerySchema, 'query'), controller.tenancies);
  router.get('/tenancies/:id', validate(rentalAdminIdSchema, 'params'), controller.tenancyDetail);

  return router;
}
