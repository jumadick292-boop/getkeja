// Moving company marketplace service (Task 14.18).
// Reuses provider authorization, the marketplace quotation engine, the moving
// job engine, Google Routes and the shared private/public upload infrastructure.
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import { resolveProviderContext } from '../../provider/provider.authorization.js';
import { calculateRoute } from '../../listings/listings.repository.js';
import {
  acceptQuotation,
  createCustomerMovingJob,
} from '../../marketplace/marketplace.service.js';
import * as movingRepo from '../moving.repository.js';
import * as billingRepo from '../billing/moving-billing.repository.js';
import { initiateMovingInvoicePayment } from '../../payments/payment.service.js';
import * as repo from './moving-marketplace.repository.js';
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

const ESTIMATE_VALID_DAYS = 7;

async function requireProfile(userId: string, profileId: string, organizationId?: string | null) {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  if (!context.effectiveProfileIds.includes(profileId)) {
    throw new ForbiddenError('You may not manage this provider profile');
  }
  return context;
}

function assertProfileBelongs(profileId: string, row: { provider_profile_id: string } | null | undefined) {
  if (!row || row.provider_profile_id !== profileId) throw new NotFoundError('Resource not found for this provider');
}

// ---- Company public profile ----
export async function getCompanyProfile(userId: string, profileId: string, organizationId?: string | null) {
  await requireProfile(userId, profileId, organizationId);
  return repo.findCompanyProfile(profileId);
}

export async function upsertCompanyProfile(userId: string, input: UpsertCompanyProfileInput, organizationId?: string | null) {
  await requireProfile(userId, input.profileId, organizationId);
  return repo.upsertCompanyProfile({
    providerProfileId: input.profileId,
    displayName: input.displayName,
    tagline: input.tagline,
    description: input.description,
    logoUrl: input.logoUrl,
    coverImageUrl: input.coverImageUrl,
    portfolioUrls: input.portfolioUrls,
    yearsOperating: input.yearsOperating,
    depositType: input.depositType,
    depositValue: input.depositValue,
  });
}

export async function publishCompanyProfile(
  userId: string,
  profileId: string,
  action: 'submit' | 'publish' | 'suspend' | 'archive' | 'unpublish',
  organizationId?: string | null,
) {
  await requireProfile(userId, profileId, organizationId);
  const existing = await repo.findCompanyProfile(profileId);
  if (!existing) throw new NotFoundError('Company profile not found');
  const map: Record<string, string> = {
    submit: 'pending_review',
    publish: 'published',
    suspend: 'suspended',
    archive: 'archived',
    unpublish: 'draft',
  };
  // Only published/verified companies are publicly discoverable; publishing
  // requires at least one active offering.
  if (action === 'publish') {
    const offering = await repo.findPublishedOffering(profileId);
    if (!offering) throw new ConflictError('Publish at least one active service offering first');
  }
  await repo.setCompanyPublicationStatus(profileId, map[action]!);
  return repo.findCompanyProfile(profileId);
}

// ---- Coverage routes ----
export async function listCoverageRoutes(userId: string, profileId: string, organizationId?: string | null) {
  await requireProfile(userId, profileId, organizationId);
  return repo.listCoverageRoutes(profileId);
}

export async function createCoverageRoute(userId: string, input: CreateCoverageRouteInput, organizationId?: string | null) {
  await requireProfile(userId, input.profileId, organizationId);
  return repo.insertCoverageRoute(null, { ...input });
}

export async function updateCoverageRoute(userId: string, routeId: string, input: Record<string, unknown>, organizationId?: string | null) {
  const existing = await repo.updateCoverageRoute(routeId, {});
  if (!existing) throw new NotFoundError('Coverage route not found');
  await requireProfile(userId, existing.provider_profile_id, organizationId);
  return repo.updateCoverageRoute(routeId, input);
}

export async function deleteCoverageRoute(userId: string, routeId: string, organizationId?: string | null) {
  const existing = await repo.updateCoverageRoute(routeId, {});
  if (!existing) throw new NotFoundError('Coverage route not found');
  await requireProfile(userId, existing.provider_profile_id, organizationId);
  await repo.deleteCoverageRoute(routeId);
}

// ---- Pricing rules ----
export async function listPricingRules(userId: string, profileId: string, organizationId?: string | null) {
  await requireProfile(userId, profileId, organizationId);
  return repo.listPricingRules(profileId);
}

export async function createPricingRule(userId: string, input: CreatePricingRuleInput, organizationId?: string | null) {
  await requireProfile(userId, input.profileId, organizationId);
  if (input.ruleType !== 'quotation_only' && input.baseAmount === 0 && input.perUnitAmount === 0 && input.minimumCharge === 0) {
    throw new ValidationError('A priced rule needs a base, per-unit or minimum amount');
  }
  return repo.insertPricingRule(null, { ...input });
}

export async function updatePricingRule(userId: string, ruleId: string, input: Record<string, unknown>, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_pricing_rules WHERE id = $1`, [ruleId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Pricing rule not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  return repo.updatePricingRule(ruleId, input);
}

export async function deletePricingRule(userId: string, ruleId: string, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_pricing_rules WHERE id = $1`, [ruleId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Pricing rule not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  await repo.deletePricingRule(ruleId);
}

// ---- Add-ons ----
export async function listAddOns(userId: string, profileId: string, organizationId?: string | null) {
  await requireProfile(userId, profileId, organizationId);
  return repo.listAddOns(profileId);
}

export async function createAddOn(userId: string, input: CreateAddOnInput, organizationId?: string | null) {
  await requireProfile(userId, input.profileId, organizationId);
  return repo.insertAddOn(null, { ...input });
}

export async function updateAddOn(userId: string, addOnId: string, input: Record<string, unknown>, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_add_ons WHERE id = $1`, [addOnId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Add-on not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  return repo.updateAddOn(addOnId, input);
}

export async function deleteAddOn(userId: string, addOnId: string, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_add_ons WHERE id = $1`, [addOnId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Add-on not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  await repo.deleteAddOn(addOnId);
}

// ---- Surcharges ----
export async function listSurcharges(userId: string, profileId: string, organizationId?: string | null) {
  await requireProfile(userId, profileId, organizationId);
  return repo.listSurcharges(profileId);
}

export async function createSurcharge(userId: string, input: CreateSurchargeInput, organizationId?: string | null) {
  await requireProfile(userId, input.profileId, organizationId);
  return repo.insertSurcharge(null, { ...input });
}

export async function updateSurcharge(userId: string, surchargeId: string, input: Record<string, unknown>, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_surcharges WHERE id = $1`, [surchargeId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Surcharge not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  return repo.updateSurcharge(surchargeId, input);
}

export async function deleteSurcharge(userId: string, surchargeId: string, organizationId?: string | null) {
  const existing = await pool.query<{ provider_profile_id: string }>(
    `SELECT provider_profile_id FROM moving_surcharges WHERE id = $1`, [surchargeId],
  );
  if (!existing.rows[0]) throw new NotFoundError('Surcharge not found');
  await requireProfile(userId, existing.rows[0].provider_profile_id, organizationId);
  await repo.deleteSurcharge(surchargeId);
}

// ---- Customer discovery ----
export async function searchMovingCompanies(query: MovingSearchQuery) {
  return repo.searchPublishedProviders({
    pickupCounty: query.pickupCounty ?? null,
    destCounty: query.destinationCounty ?? null,
    limit: query.limit,
  });
}

// ---- Estimate calculation ----
interface RequestSnapshot {
  customerUserId: string;
  status: string;
  pickupLat: number | null;
  pickupLng: number | null;
  pickupCounty: string | null;
  destLat: number | null;
  destLng: number | null;
  destCounty: string | null;
  rooms: number | null;
  bedrooms: number | null;
}

async function loadRequestSnapshot(requestId: string): Promise<RequestSnapshot> {
  const r = await pool.query<{
    customer_user_id: string;
    status: string;
    service_latitude: string | null;
    service_longitude: string | null;
    service_county: string | null;
    details: Record<string, unknown>;
  }>(
    `SELECT customer_user_id AS customer_user_id, status::text AS status,
            service_latitude, service_longitude, service_county, details
       FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!r.rows[0]) throw new NotFoundError('Request not found');
  const row = r.rows[0];
  const d = row.details ?? {};
  const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
  return {
    customerUserId: row.customer_user_id,
    status: row.status,
    pickupLat: row.service_latitude != null ? Number(row.service_latitude) : null,
    pickupLng: row.service_longitude != null ? Number(row.service_longitude) : null,
    pickupCounty: row.service_county,
    destLat: num(d.destinationLatitude),
    destLng: num(d.destinationLongitude),
    destCounty: (d.destinationCounty as string | undefined) ?? null,
    rooms: num(d.rooms),
    bedrooms: num(d.bedrooms),
  };
}

function firstRoute(routes: unknown[]): { distanceMeters?: number; duration?: string } | null {
  const r = routes[0] as { distanceMeters?: number; duration?: string } | undefined;
  return r ?? null;
}

function parseDuration(value: unknown): number | null {
  if (typeof value === 'string' && value.endsWith('s')) {
    const n = Number(value.slice(0, -1));
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return typeof value === 'number' ? Math.round(n(value)) : null;
}
function n(v: unknown): number {
  return typeof v === 'number' ? v : Number(v) || 0;
}

export async function generateEstimate(
  userId: string,
  requestId: string,
  input: EstimateRequestInput,
): Promise<Awaited<ReturnType<typeof repo.insertEstimate>>> {
  const request = await loadRequestSnapshot(requestId);
  if (request.customerUserId !== userId) throw new ForbiddenError('You may not estimate this request');

  // Published + eligible company only.
  const profile = await repo.findCompanyProfile(input.providerProfileId);
  if (!profile || profile.publication_status !== 'published') {
    throw new ValidationError('Company is not published');
  }

  const ctx = {
    pickupLat: request.pickupLat,
    pickupLng: request.pickupLng,
    pickupCounty: request.pickupCounty,
    destLat: request.destLat,
    destLng: request.destLng,
    destCounty: request.destCounty,
  };

  // Coverage validation — never assume radius implies every route is accepted.
  const pickupOk = await repo.pickupCoveredByArea(input.providerProfileId, ctx);
  if (!pickupOk) throw new ValidationError('Pickup is outside this company\'s coverage');
  const destOk = await repo.destinationCoveredByArea(input.providerProfileId, ctx);
  const routeOk = await repo.routeAccepted(input.providerProfileId, ctx);
  if (!destOk && !routeOk) {
    throw new ValidationError('Destination route is not served by this company');
  }

  // Distance via Google Routes (never fabricated).
  let distanceMeters: number | null = null;
  let durationSeconds: number | null = null;
  if (request.pickupLat != null && request.pickupLng != null && request.destLat != null && request.destLng != null) {
    try {
      const route = await calculateRoute({
        origin: { latitude: request.pickupLat, longitude: request.pickupLng },
        destination: { latitude: request.destLat, longitude: request.destLng },
        travelMode: 'DRIVE',
      });
      const r = firstRoute(route.routes);
      distanceMeters = typeof r?.distanceMeters === 'number' ? r.distanceMeters : null;
      durationSeconds = parseDuration(r?.duration);
    } catch {
      distanceMeters = null;
      durationSeconds = null;
    }
  }

  const rules = await repo.listPricingRules(input.providerProfileId);
  const active = rules.filter((r) => r.is_active);
  const offeringRule = input.offeringId
    ? active.find((r) => r.offering_id === input.offeringId)
    : undefined;
  const rule = offeringRule ?? active[0] ?? null;

  const lineItems: { label: string; amount: number; kind: string }[] = [];
  const requiresConfirmation: string[] = [];
  let subtotal = 0;
  let status: 'estimate' | 'quotation_required' = 'estimate';

  if (!rule || rule.rule_type === 'quotation_only') {
    status = 'quotation_required';
    requiresConfirmation.push('This service is priced by custom quotation');
  } else {
    const base = Number(rule.base_amount);
    const perUnit = Number(rule.per_unit_amount);
    const minimum = Number(rule.minimum_charge);
    let amount = base;
    let label = rule.rule_type.replace(/_/g, ' ');
    switch (rule.rule_type) {
      case 'fixed':
      case 'starting':
        amount = base;
        if (rule.rule_type === 'starting') requiresConfirmation.push('Starting price — final depends on load');
        break;
      case 'per_km':
        if (distanceMeters == null) {
          status = 'quotation_required';
          requiresConfirmation.push('Route distance unavailable — manual quotation required');
          amount = base;
        } else {
          amount = base + perUnit * (distanceMeters / 1000);
          label = `Distance (${(distanceMeters / 1000).toFixed(1)} km)`;
        }
        break;
      case 'per_hour':
        if (durationSeconds == null) {
          status = 'quotation_required';
          requiresConfirmation.push('Duration unavailable — manual quotation required');
          amount = base;
        } else {
          amount = base + perUnit * (durationSeconds / 3600);
          label = `Time (${(durationSeconds / 3600).toFixed(1)} h)`;
        }
        break;
      case 'per_room':
        amount = base * (request.rooms ?? 1);
        label = `Rooms (${request.rooms ?? 1})`;
        break;
      case 'per_bedroom':
        amount = base * (request.bedrooms ?? 1);
        label = `Bedrooms (${request.bedrooms ?? 1})`;
        break;
      case 'per_vehicle':
        amount = base;
        break;
      case 'load_volume':
      case 'load_weight':
        amount = base;
        requiresConfirmation.push('Load-based pricing — confirm final load');
        break;
      case 'zone_to_zone':
        amount = base;
        break;
      default:
        amount = base;
    }
    if (minimum > 0 && amount < minimum) amount = minimum;
    if (amount > 0) {
      lineItems.push({ label, amount: round2(amount), kind: 'base' });
      subtotal += amount;
    }
  }

  // Add-ons.
  const addOns = await repo.listAddOns(input.providerProfileId);
  for (const id of input.addOnIds ?? []) {
    const addOn = addOns.find((a) => a.id === id && a.is_active);
    if (!addOn) throw new ValidationError('Add-on does not belong to this company');
    if (addOn.quotation_required) {
      requiresConfirmation.push(`Add-on "${addOn.name}" requires quotation`);
    } else {
      lineItems.push({ label: addOn.name, amount: Number(addOn.price), kind: 'add_on' });
      subtotal += Number(addOn.price);
    }
  }

  // Surcharges.
  const surcharges = await repo.listSurcharges(input.providerProfileId);
  for (const id of input.surchargeIds ?? []) {
    const s = surcharges.find((x) => x.id === id && x.is_active);
    if (!s) throw new ValidationError('Surcharge does not belong to this company');
    lineItems.push({ label: s.name, amount: Number(s.amount), kind: 'surcharge' });
    subtotal += Number(s.amount);
  }

  // Tax treatment — never hardcode a rate.
  const taxTreatment = (rule?.tax_treatment ?? 'not_configured') as 'taxable' | 'non_taxable' | 'not_configured';
  let taxes = 0;
  if (taxTreatment === 'taxable') {
    requiresConfirmation.push('Tax is configured as taxable but no rate is set — confirm with company');
  } else if (taxTreatment === 'not_configured' && subtotal > 0) {
    requiresConfirmation.push('Tax treatment not configured — confirm with company');
  }

  const total = round2(subtotal + taxes);
  const validUntil = new Date(Date.now() + ESTIMATE_VALID_DAYS * 24 * 60 * 60 * 1000);

  return repo.insertEstimate(null, {
    serviceRequestId: requestId,
    providerProfileId: input.providerProfileId,
    offeringId: input.offeringId ?? null,
    distanceMeters,
    durationSeconds,
    lineItems,
    subtotalAmount: round2(subtotal),
    taxesAmount: taxes,
    totalAmount: status === 'quotation_required' ? 0 : total,
    currency: rule?.currency ?? 'KES',
    taxTreatment,
    status,
    requiresConfirmation,
    validUntil,
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function listEstimates(userId: string, requestId: string) {
  const request = await loadRequestSnapshot(requestId);
  if (request.customerUserId !== userId) throw new ForbiddenError('You may not view this request');
  return repo.listEstimates(requestId);
}

// ---- Accept quotation + create/advance the moving job ----
// The customer accepts; the job is created from the accepted quotation without
// requiring the customer to hold a provider context. The agreed price is
// snapshotted from the accepted quotation and never recomputed from the live
// price list. Creation converges on the same idempotent operations workflow
// used by the Marketplace handoff worker.
export async function acceptAndBook(
  userId: string,
  requestId: string,
  input: AcceptAndBookInput,
) {
  const request = await loadRequestSnapshot(requestId);
  if (request.customerUserId !== userId) throw new ForbiddenError('You may not view this request');
  let accepted = await movingRepo.findAcceptedQuotation(requestId);
  if (request.status !== 'accepted') {
    await acceptQuotation(userId, requestId, input.quotationId, {
      expectedVersion: input.expectedVersion,
    });
    accepted = await movingRepo.findAcceptedQuotation(requestId);
  }
  if (!accepted || accepted.id !== input.quotationId) {
    throw new ConflictError('A different quotation has already been accepted');
  }

  return createCustomerMovingJob(userId, requestId, input.quotationId, {
    originAddress: input.originAddress,
    destinationAddress: input.destinationAddress,
    agreedMoveDate: input.agreedMoveDate,
  });
}
// ---- Customer moving invoices & payments (Task 14.19) ----
export async function listCustomerInvoices(userId: string) {
  const r = await pool.query(
    `SELECT id, invoice_number AS "invoiceNumber", status, currency,
            subtotal, tax_amount AS "taxAmount", tax_status AS "taxStatus",
            total_amount AS "totalAmount", amount_paid AS "amountPaid",
            amount_outstanding AS "amountOutstanding", deposit_due AS "depositDue",
            moving_job_id AS "movingJobId", service_request_id AS "serviceRequestId",
            quotation_id AS "quotationId", due_date AS "dueDate", created_at AS "createdAt"
       FROM invoices
      WHERE customer_user_id = $1 AND moving_job_id IS NOT NULL
      ORDER BY created_at DESC`,
    [userId],
  );
  return r.rows;
}

export async function getCustomerInvoice(userId: string, invoiceId: string) {
  const r = await pool.query(
    `SELECT id, invoice_number AS "invoiceNumber", status, currency,
            subtotal, tax_amount AS "taxAmount", tax_status AS "taxStatus",
            total_amount AS "totalAmount", amount_paid AS "amountPaid",
            amount_outstanding AS "amountOutstanding", deposit_due AS "depositDue",
            moving_job_id AS "movingJobId", service_request_id AS "serviceRequestId",
            quotation_id AS "quotationId", tax_breakdown AS "taxBreakdown",
            due_date AS "dueDate", created_at AS "createdAt"
       FROM invoices WHERE id = $1 AND customer_user_id = $2 AND moving_job_id IS NOT NULL`,
    [invoiceId, userId],
  );
  if (!r.rows[0]) throw new NotFoundError('Invoice not found');
  const items = await pool.query(
    `SELECT description, amount, tax_amount AS "taxAmount", tax_rate AS "taxRate"
       FROM invoice_items WHERE invoice_id = $1 ORDER BY created_at`,
    [invoiceId],
  );
  return { ...r.rows[0], items: items.rows };
}

export async function payMovingInvoice(
  userId: string,
  invoiceId: string,
  input: { amount: number; provider?: string; phoneNumber?: string; idempotencyKey: string },
) {
  // Ownership + moving-invoice checks happen inside initiateMovingInvoicePayment.
  return initiateMovingInvoicePayment({
    invoiceId,
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    createdBy: userId,
    provider: input.provider,
    phoneNumber: input.phoneNumber,
  });
}

// ---- Provider accepted quotations (company booking/payment visibility) ----
export async function listProviderAcceptedQuotations(userId: string, organizationId?: string | null) {
  const context = await resolveProviderContext(userId, organizationId);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile or organization context');
  return repo.listProviderAcceptedQuotations(context.effectiveProfileIds);
}

// ---- Tax confirmation (authorized financial/admin roles only) ----
async function isFinancialAdmin(userId: string): Promise<boolean> {
  const r = await pool.query<{ role_id: string }>(
    `SELECT role_id FROM user_roles WHERE user_id = $1 AND role_id = ANY($2::text[])`,
    [userId, ['financial_admin', 'super_admin']],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function confirmInvoiceTax(
  userId: string,
  invoiceId: string,
  input: { status: 'tax_final' | 'tax_exempt'; taxRateId?: string | null; reason?: string | null },
) {
  if (!(await isFinancialAdmin(userId))) {
    throw new ForbiddenError('Only financial administrators may confirm tax treatment');
  }
  const inv = await pool.query<{ moving_job_id: string | null }>(
    `SELECT moving_job_id FROM invoices WHERE id = $1`, [invoiceId],
  );
  if (!inv.rows[0] || !inv.rows[0].moving_job_id) throw new NotFoundError('Moving invoice not found');
  await transaction(async (client) => {
    await billingRepo.confirmInvoiceTax(client, invoiceId, input.status, input.taxRateId ?? null, input.reason ?? null, userId);
  });
  return getCustomerInvoiceInternal(invoiceId);
}

async function getCustomerInvoiceInternal(invoiceId: string) {
  const r = await pool.query(
    `SELECT id, invoice_number AS "invoiceNumber", status, tax_status AS "taxStatus",
            subtotal, tax_amount AS "taxAmount", total_amount AS "totalAmount",
            amount_paid AS "amountPaid", amount_outstanding AS "amountOutstanding",
            deposit_due AS "depositDue", currency
       FROM invoices WHERE id = $1`,
    [invoiceId],
  );
  return r.rows[0];
}

// ---- Customer moving request detail + quotation inbox (Task 14.19-R2) ----
// Thin, additive wrappers over the existing marketplace engine. Ownership is
// enforced against service_requests.customer_user_id; no SQL leaks to callers.
export async function getCustomerMovingRequest(userId: string, requestId: string) {
  const req = await pool.query<{ customer_user_id: string; domain: string }>(
    `SELECT customer_user_id AS customer_user_id, domain::text AS domain FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!req.rows[0]) throw new NotFoundError('Request not found');
  if (req.rows[0].customer_user_id !== userId) throw new ForbiddenError('You may not access this request');
  if (req.rows[0].domain !== 'moving') throw new ValidationError('Not a moving request');

  const detail = await import('../../marketplace/marketplace.repository.js').then((m) => m.getRequestDetail(requestId));
  const estimates = await repo.listEstimates(requestId);
  const job = await movingRepo.findJobByRequestId(requestId);
  let invoice: unknown = null;
  if (job) {
    const inv = await pool.query(
      `SELECT id, invoice_number AS "invoiceNumber", status, tax_status AS "taxStatus",
              total_amount AS "totalAmount", amount_outstanding AS "amountOutstanding",
              deposit_due AS "depositDue", currency
         FROM invoices WHERE moving_job_id = $1`,
      [job.id],
    );
    invoice = inv.rows[0] ?? null;
  }
  return { request: detail, estimates, job, invoice };
}

export async function listCustomerMovingQuotations(userId: string) {
  return repo.listCustomerMovingQuotations(userId);
}

export async function getQuotationRevisionHistory(userId: string, quotationId: string) {
  const q = await repo.getQuotationWithVersions(quotationId);
  if (!q) throw new NotFoundError('Quotation not found');
  // Ownership: the quotation's request must belong to the customer.
  const req = await pool.query<{ customer_user_id: string }>(
    `SELECT customer_user_id AS customer_user_id FROM service_requests WHERE id = $1`,
    [q.serviceRequestId],
  );
  if (!req.rows[0] || req.rows[0].customer_user_id !== userId) {
    throw new ForbiddenError('You may not access this quotation');
  }
  return q;
}

export async function compareRequestQuotations(userId: string, requestId: string) {
  const req = await pool.query<{ customer_user_id: string; domain: string }>(
    `SELECT customer_user_id AS customer_user_id, domain::text AS domain FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!req.rows[0]) throw new NotFoundError('Request not found');
  if (req.rows[0].customer_user_id !== userId) throw new ForbiddenError('You may not access this request');
  if (req.rows[0].domain !== 'moving') throw new ValidationError('Not a moving request');

  const quotations = await repo.listCurrentQuotationsForRequest(requestId);
  // Attach items per quotation so the client can compare line items without
  // N+1 calls. Only current live versions are compared.
  const withItems = await Promise.all(
    quotations.map(async (q) => ({ ...q, items: await repo.listQuotationItems(q.id) })),
  );
  return { requestId, quotations: withItems };
}
