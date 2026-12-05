// Moving company marketplace routes (Task 14.18) — mounted at /api/v1/moving/marketplace.
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../auth/auth.middleware.js';
import { validate } from '../../../middleware/validate.js';
import {
  upsertCompanyProfileSchema,
  companyProfileQuerySchema,
  publishCompanyProfileSchema,
  createCoverageRouteSchema,
  updateCoverageRouteSchema,
  coverageRouteIdParamsSchema,
  createPricingRuleSchema,
  updatePricingRuleSchema,
  pricingRuleIdParamsSchema,
  createAddOnSchema,
  updateAddOnSchema,
  addOnIdParamsSchema,
  createSurchargeSchema,
  updateSurchargeSchema,
  surchargeIdParamsSchema,
  movingSearchQuerySchema,
  estimateRequestSchema,
  requestIdParamsSchema,
  acceptAndBookSchema,
} from './moving-marketplace.schemas.js';
import * as controller from './moving-marketplace.controller.js';

const profileQuery = z.object({ profileId: z.string().uuid(), organizationId: z.string().uuid().optional() });

export function createMovingMarketplaceRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  // ---- Customer discovery + estimates ----
  router.get('/search', validate(movingSearchQuerySchema, 'query'), controller.searchMovingCompanies);
  router.post('/requests/:requestId/estimate', validate(requestIdParamsSchema, 'params'), validate(estimateRequestSchema, 'body'), controller.generateEstimate);
  router.get('/requests/:requestId/estimates', validate(requestIdParamsSchema, 'params'), controller.listEstimates);
  router.post('/requests/:requestId/accept-and-book', validate(requestIdParamsSchema, 'params'), validate(acceptAndBookSchema, 'body'), controller.acceptAndBook);

  // ---- Customer moving request detail + quotation inbox (Task 14.19-R2) ----
  router.get('/requests/:requestId', validate(requestIdParamsSchema, 'params'), controller.getCustomerMovingRequest);
  router.get('/quotations', controller.listCustomerMovingQuotations);
  router.get('/quotations/:quotationId/history', validate(z.object({ quotationId: z.string().uuid() }), 'params'), controller.getQuotationRevisionHistory);
  router.get('/requests/:requestId/quotations/compare', validate(requestIdParamsSchema, 'params'), controller.compareRequestQuotations);

  // ---- Customer moving invoices & payments (Task 14.19) ----
  const invoiceIdParams = z.object({ invoiceId: z.string().uuid() });
  const payInvoiceSchema = z.object({
    amount: z.coerce.number().positive().max(100_000_000),
    provider: z.enum(['mpesa', 'mpesa_paybill', 'mpesa_till', 'pesapal']).default('mpesa'),
    phoneNumber: z.string().trim().max(50).optional(),
    idempotencyKey: z.string().trim().min(1).max(255),
  }).strict();
  router.get('/invoices', controller.listCustomerInvoices);
  router.get('/invoices/:invoiceId', validate(invoiceIdParams, 'params'), controller.getCustomerInvoice);
  router.post('/invoices/:invoiceId/pay', validate(invoiceIdParams, 'params'), validate(payInvoiceSchema, 'body'), controller.payMovingInvoice);

  // ---- Company: accepted quotations + linked job + payment status ----
  const acceptedQuery = z.object({ organizationId: z.string().uuid().optional() });
  router.get('/provider/accepted-quotations', validate(acceptedQuery, 'query'), controller.listProviderAcceptedQuotations);

  // ---- Tax confirmation (financial admin only) ----
  const confirmTaxSchema = z.object({
    status: z.enum(['tax_final', 'tax_exempt']),
    taxRateId: z.string().uuid().optional().nullable(),
    reason: z.string().trim().max(1000).optional().nullable(),
  }).strict();
  router.post('/invoices/:invoiceId/confirm-tax', validate(invoiceIdParams, 'params'), validate(confirmTaxSchema, 'body'), controller.confirmInvoiceTax);

  // ---- Company public profile ----
  router.get('/company/profile', validate(companyProfileQuerySchema, 'query'), controller.getCompanyProfile);
  router.post('/company/profile', validate(upsertCompanyProfileSchema, 'body'), controller.upsertCompanyProfile);
  router.post('/company/profile/publish', validate(publishCompanyProfileSchema, 'body'), controller.publishCompanyProfile);

  // ---- Coverage routes ----
  router.get('/company/coverage-routes', validate(profileQuery, 'query'), controller.listCoverageRoutes);
  router.post('/company/coverage-routes', validate(createCoverageRouteSchema, 'body'), controller.createCoverageRoute);
  router.patch('/company/coverage-routes/:routeId', validate(coverageRouteIdParamsSchema, 'params'), validate(updateCoverageRouteSchema, 'body'), controller.updateCoverageRoute);
  router.delete('/company/coverage-routes/:routeId', validate(coverageRouteIdParamsSchema, 'params'), controller.deleteCoverageRoute);

  // ---- Pricing rules ----
  router.get('/company/pricing-rules', validate(profileQuery, 'query'), controller.listPricingRules);
  router.post('/company/pricing-rules', validate(createPricingRuleSchema, 'body'), controller.createPricingRule);
  router.patch('/company/pricing-rules/:ruleId', validate(pricingRuleIdParamsSchema, 'params'), validate(updatePricingRuleSchema, 'body'), controller.updatePricingRule);
  router.delete('/company/pricing-rules/:ruleId', validate(pricingRuleIdParamsSchema, 'params'), controller.deletePricingRule);

  // ---- Add-ons ----
  router.get('/company/add-ons', validate(profileQuery, 'query'), controller.listAddOns);
  router.post('/company/add-ons', validate(createAddOnSchema, 'body'), controller.createAddOn);
  router.patch('/company/add-ons/:addOnId', validate(addOnIdParamsSchema, 'params'), validate(updateAddOnSchema, 'body'), controller.updateAddOn);
  router.delete('/company/add-ons/:addOnId', validate(addOnIdParamsSchema, 'params'), controller.deleteAddOn);

  // ---- Surcharges ----
  router.get('/company/surcharges', validate(profileQuery, 'query'), controller.listSurcharges);
  router.post('/company/surcharges', validate(createSurchargeSchema, 'body'), controller.createSurcharge);
  router.patch('/company/surcharges/:surchargeId', validate(surchargeIdParamsSchema, 'params'), validate(updateSurchargeSchema, 'body'), controller.updateSurcharge);
  router.delete('/company/surcharges/:surchargeId', validate(surchargeIdParamsSchema, 'params'), controller.deleteSurcharge);

  return router;
}