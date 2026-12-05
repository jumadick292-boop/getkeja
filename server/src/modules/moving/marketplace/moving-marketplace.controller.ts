// Moving company marketplace controller (Task 14.18).
import type { Request, Response } from 'express';
import { ForbiddenError } from '../../../shared/errors.js';
import type { AuthUser } from '../../auth/auth.types.js';
import * as service from './moving-marketplace.service.js';
import type {
  UpsertCompanyProfileInput,
  CreateCoverageRouteInput,
  CreatePricingRuleInput,
  CreateAddOnInput,
  CreateSurchargeInput,
  MovingSearchQuery,
  EstimateRequestInput,
  AcceptAndBookInput,
} from './moving-marketplace.schemas.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function uid(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

function orgId(req: AuthenticatedRequest): string | null {
  return (req.query.organizationId as string | undefined) ?? null;
}

export async function getCompanyProfile(req: AuthenticatedRequest, res: Response) {
  const q = req.query as { profileId: string };
  res.json({ success: true, data: await service.getCompanyProfile(uid(req), q.profileId, orgId(req)) });
}

export async function upsertCompanyProfile(req: AuthenticatedRequest, res: Response) {
  res.status(200).json({ success: true, data: await service.upsertCompanyProfile(uid(req), req.body as UpsertCompanyProfileInput, orgId(req)) });
}

export async function publishCompanyProfile(req: AuthenticatedRequest, res: Response) {
  const b = req.body as { profileId: string; action: 'submit' | 'publish' | 'suspend' | 'archive' | 'unpublish' };
  res.json({ success: true, data: await service.publishCompanyProfile(uid(req), b.profileId, b.action, orgId(req)) });
}

export async function listCoverageRoutes(req: AuthenticatedRequest, res: Response) {
  const q = req.query as { profileId: string };
  res.json({ success: true, data: await service.listCoverageRoutes(uid(req), q.profileId, orgId(req)) });
}
export async function createCoverageRoute(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.createCoverageRoute(uid(req), req.body as CreateCoverageRouteInput, orgId(req)) });
}
export async function updateCoverageRoute(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { routeId: string };
  res.json({ success: true, data: await service.updateCoverageRoute(uid(req), p.routeId, req.body, orgId(req)) });
}
export async function deleteCoverageRoute(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { routeId: string };
  await service.deleteCoverageRoute(uid(req), p.routeId, orgId(req));
  res.status(204).send();
}

export async function listPricingRules(req: AuthenticatedRequest, res: Response) {
  const q = req.query as { profileId: string };
  res.json({ success: true, data: await service.listPricingRules(uid(req), q.profileId, orgId(req)) });
}
export async function createPricingRule(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.createPricingRule(uid(req), req.body as CreatePricingRuleInput, orgId(req)) });
}
export async function updatePricingRule(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { ruleId: string };
  res.json({ success: true, data: await service.updatePricingRule(uid(req), p.ruleId, req.body, orgId(req)) });
}
export async function deletePricingRule(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { ruleId: string };
  await service.deletePricingRule(uid(req), p.ruleId, orgId(req));
  res.status(204).send();
}

export async function listAddOns(req: AuthenticatedRequest, res: Response) {
  const q = req.query as { profileId: string };
  res.json({ success: true, data: await service.listAddOns(uid(req), q.profileId, orgId(req)) });
}
export async function createAddOn(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.createAddOn(uid(req), req.body as CreateAddOnInput, orgId(req)) });
}
export async function updateAddOn(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { addOnId: string };
  res.json({ success: true, data: await service.updateAddOn(uid(req), p.addOnId, req.body, orgId(req)) });
}
export async function deleteAddOn(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { addOnId: string };
  await service.deleteAddOn(uid(req), p.addOnId, orgId(req));
  res.status(204).send();
}

export async function listSurcharges(req: AuthenticatedRequest, res: Response) {
  const q = req.query as { profileId: string };
  res.json({ success: true, data: await service.listSurcharges(uid(req), q.profileId, orgId(req)) });
}
export async function createSurcharge(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.createSurcharge(uid(req), req.body as CreateSurchargeInput, orgId(req)) });
}
export async function updateSurcharge(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { surchargeId: string };
  res.json({ success: true, data: await service.updateSurcharge(uid(req), p.surchargeId, req.body, orgId(req)) });
}
export async function deleteSurcharge(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { surchargeId: string };
  await service.deleteSurcharge(uid(req), p.surchargeId, orgId(req));
  res.status(204).send();
}

export async function searchMovingCompanies(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.searchMovingCompanies(req.query as unknown as MovingSearchQuery) });
}

export async function generateEstimate(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { requestId: string };
  res.status(201).json({ success: true, data: await service.generateEstimate(uid(req), p.requestId, req.body as EstimateRequestInput) });
}
export async function listEstimates(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { requestId: string };
  res.json({ success: true, data: await service.listEstimates(uid(req), p.requestId) });
}
export async function acceptAndBook(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { requestId: string };
  res.json({ success: true, data: await service.acceptAndBook(uid(req), p.requestId, req.body as AcceptAndBookInput) });
}

export async function listCustomerInvoices(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.listCustomerInvoices(uid(req)) });
}
export async function getCustomerInvoice(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { invoiceId: string };
  res.json({ success: true, data: await service.getCustomerInvoice(uid(req), p.invoiceId) });
}
export async function payMovingInvoice(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { invoiceId: string };
  const b = req.body as { amount: number; provider?: string; phoneNumber?: string; idempotencyKey: string };
  res.status(201).json({ success: true, data: await service.payMovingInvoice(uid(req), p.invoiceId, b) });
}
export async function listProviderAcceptedQuotations(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.listProviderAcceptedQuotations(uid(req), orgId(req)) });
}

export async function confirmInvoiceTax(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { invoiceId: string };
  const b = req.body as { status: 'tax_final' | 'tax_exempt'; taxRateId?: string | null; reason?: string | null };
  res.json({ success: true, data: await service.confirmInvoiceTax(uid(req), p.invoiceId, b) });
}

// ---- Customer moving request detail + quotation inbox (Task 14.19-R2) ----
export async function getCustomerMovingRequest(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { requestId: string };
  res.json({ success: true, data: await service.getCustomerMovingRequest(uid(req), p.requestId) });
}

export async function listCustomerMovingQuotations(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.listCustomerMovingQuotations(uid(req)) });
}

export async function getQuotationRevisionHistory(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { quotationId: string };
  res.json({ success: true, data: await service.getQuotationRevisionHistory(uid(req), p.quotationId) });
}

export async function compareRequestQuotations(req: AuthenticatedRequest, res: Response) {
  const p = req.params as { requestId: string };
  res.json({ success: true, data: await service.compareRequestQuotations(uid(req), p.requestId) });
}
