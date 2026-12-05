// Arrears & debt management service (Task 14.4).
//
// Arrears are DERIVED from authoritative invoices (status/outstanding/due_date);
// this service never posts payments or mutates invoice balances. Promises never
// reduce balances; disputes never change totals; corrections use existing audited
// mechanisms. Money is integer cents; ageing is Africa/Nairobi.
import { pool } from '../../../db/pool.js';
import type { PoolClient } from 'pg';
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import { hasPlatformRole, hasFinancialAdminAccess, canAccessProperty } from '../../auth/authorization.service.js';
import { findTenantByUserId } from '../../tenant/tenant.repository.js';
import { enqueueOutboxEventTransactional } from '../../auth/transactional-outbox.service.js';
import { toCents, centsToNumber } from '../billing/billing.calculations.js';
import * as calc from './arrears.calculations.js';
import * as repo from './arrears.repository.js';

const MAX = 5000;

function num(v: string | number | null | undefined): number { return v == null ? 0 : Number(v); }

async function isAdmin(userId: string): Promise<boolean> {
  return hasFinancialAdminAccess(userId);
}

/** Manager access: admin, or landlord/manager role with property access. */
async function assertManager(userId: string, propertyId: string): Promise<void> {
  if (await isAdmin(userId)) {
    const access = await canAccessProperty(userId, propertyId);
    if (access.allowed) return;
  }
  const roleOk = (await hasPlatformRole(userId, 'landlord')) || (await hasPlatformRole(userId, 'manager'));
  if (!roleOk) throw new ForbiddenError('You do not have arrears access to this property');
  const access = await canAccessProperty(userId, propertyId);
  if (!access.allowed) throw new ForbiddenError('You do not have arrears access to this property');
}

async function tenantScope(userId: string) {
  const tenant = await findTenantByUserId(userId);
  if (!tenant || !tenant.tenancyId) throw new ForbiddenError('No active tenancy for this user');
  return tenant;
}

interface EnrichedInvoice extends repo.ArrearsInvoice {
  daysOverdue: number;
  category: calc.AgeingCategory;
}

function enrich(rows: repo.ArrearsInvoice[], today: string): EnrichedInvoice[] {
  return rows.map((r) => {
    const d = calc.daysOverdue(r.dueDate, today);
    return { ...r, daysOverdue: d, category: calc.ageingCategory(d) };
  });
}

interface Summary {
  totalOutstanding: number;
  byCurrency: Array<{ currency: string; totalOutstanding: number; count: number }>;
  byAgeing: Array<{ category: string; label: string; currency: string; amount: number; count: number }>;
  affectedTenants: number;
  affectedProperties: number;
  partiallyPaid: number;
  disputed: number;
}

function summarize(invoices: EnrichedInvoice[], disputedInvoiceIds: Set<string>): Summary {
  const today = calc.nairobiToday();
  void today;
  const byCurrency = new Map<string, { total: bigint; count: number }>();
  const byAgeing = new Map<string, { amount: bigint; count: number }>();
  const tenants = new Set<string>();
  const properties = new Set<string>();
  let partial = 0;
  let disputed = 0;
  for (const inv of invoices) {
    const cents = toCents(inv.amountOutstanding);
    const cur = byCurrency.get(inv.currency) ?? { total: 0n, count: 0 };
    cur.total += cents; cur.count += 1; byCurrency.set(inv.currency, cur);
    const ageKey = `${inv.category}|${inv.currency}`;
    const age = byAgeing.get(ageKey) ?? { amount: 0n, count: 0 };
    age.amount += cents; age.count += 1; byAgeing.set(ageKey, age);
    if (inv.tenantId) tenants.add(inv.tenantId);
    properties.add(inv.propertyId);
    if (inv.status === 'partially_paid') partial += 1;
    if (disputedInvoiceIds.has(inv.id)) disputed += 1;
  }
  const totalOutstanding = [...byCurrency.values()].reduce((s, v) => s + v.total, 0n);
  return {
    totalOutstanding: centsToNumber(totalOutstanding),
    byCurrency: [...byCurrency.entries()].map(([currency, v]) => ({ currency, totalOutstanding: centsToNumber(v.total), count: v.count })),
    byAgeing: [...byAgeing.entries()].map(([k, v]) => {
      const [category, currency] = k.split('|');
      return { category: category ?? '', label: calc.AGEING_LABELS[category as calc.AgeingCategory] ?? '', currency: currency ?? '', amount: centsToNumber(v.amount), count: v.count };
    }),
    affectedTenants: tenants.size,
    affectedProperties: properties.size,
    partiallyPaid: partial,
    disputed,
  };
}

async function disputedInvoiceIds(propertyId?: string, tenantId?: string): Promise<Set<string>> {
  const params: unknown[] = [];
  const where: string[] = [`status IN ('submitted','under_review','awaiting_information')`];
  if (propertyId) { params.push(propertyId); where.push(`property_id = $${params.length}`); }
  if (tenantId) { params.push(tenantId); where.push(`tenant_id = $${params.length}`); }
  const r = await pool.query<{ invoice_id: string }>(
    `SELECT DISTINCT invoice_id FROM invoice_disputes WHERE ${where.join(' AND ')}`, params);
  return new Set(r.rows.map((x) => x.invoice_id));
}

export async function dashboard(userId: string, filter: { propertyId?: string }): Promise<Summary> {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else {
    // Admin sees all; otherwise tenant sees own.
    if (!(await isAdmin(userId))) {
      const t = await tenantScope(userId);
      return dashboardForTenant(t.id);
    }
  }
  const invoices = enrich(await repo.listPayableInvoicesAll({ propertyId: filter.propertyId, cap: MAX }), calc.nairobiToday());
  const disputed = await disputedInvoiceIds(filter.propertyId);
  return summarize(invoices, disputed);
}

async function dashboardForTenant(tenantId: string): Promise<Summary> {
  const invoices = enrich(await repo.listPayableInvoicesAll({ tenantId, cap: MAX }), calc.nairobiToday());
  const disputed = await disputedInvoiceIds(undefined, tenantId);
  return summarize(invoices, disputed);
}

export async function listInvoices(userId: string, filter: { propertyId?: string; tenancyId?: string; limit: number; offset: number }) {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else if (!(await isAdmin(userId))) {
    const t = await tenantScope(userId);
    const rows = enrich(await repo.listPayableInvoices({ tenantId: t.id, limit: filter.limit, offset: filter.offset }), calc.nairobiToday());
    return rows;
  }
  const rows = enrich(await repo.listPayableInvoices({ propertyId: filter.propertyId, tenancyId: filter.tenancyId, limit: filter.limit, offset: filter.offset }), calc.nairobiToday());
  return rows;
}

export async function detail(userId: string, invoiceId: string) {
  const inv = await repo.getInvoice(invoiceId);
  if (!inv) throw new NotFoundError('Invoice not found');
  // Scope check.
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && inv.tenantId === tenant.id;
  let allowed = !!isOwn;
  if (!allowed && inv.propertyId) allowed = (await canAccessProperty(userId, inv.propertyId)).allowed && (await isAdmin(userId) || (await hasPlatformRole(userId, 'landlord')) || (await hasPlatformRole(userId, 'manager')));
  if (!allowed) throw new ForbiddenError('You do not have access to this invoice');
  const [allocations, promises, disputes] = await Promise.all([
    repo.allocationsForInvoice(invoiceId),
    repo.listPromises({ invoiceId, limit: 100, offset: 0 }),
    repo.listDisputes({ invoiceId, limit: 100, offset: 0 }),
  ]);
  const d = calc.daysOverdue(inv.dueDate);
  return {
    invoice: { ...inv, daysOverdue: d, category: calc.ageingCategory(d) },
    allocations,
    promises: promises.map((p) => withFulfilment(p, allocations)),
    disputes,
  };
}

function withFulfilment(p: repo.PromiseRow, allocations: Array<{ amountAllocated: string }>) {
  const allocated = allocations.reduce((s, a) => s + toCents(a.amountAllocated), 0n);
  const promised = toCents(p.amount);
  const fulfilledCents = allocated < promised ? allocated : promised;
  let fulfilment = 'unfulfilled';
  if (fulfilledCents >= promised) fulfilment = 'fulfilled';
  else if (fulfilledCents > 0n) fulfilment = 'partially_fulfilled';
  else if (p.expectedDate < calc.nairobiToday()) fulfilment = 'missed';
  return { ...p, fulfilledAmount: centsToNumber(fulfilledCents), fulfilment };
}

export async function propertySummary(userId: string, propertyId: string): Promise<Summary> {
  await assertManager(userId, propertyId);
  const invoices = enrich(await repo.listPayableInvoicesAll({ propertyId, cap: MAX }), calc.nairobiToday());
  return summarize(invoices, await disputedInvoiceIds(propertyId));
}

export async function tenancySummary(userId: string, tenancyId: string): Promise<Summary> {
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && tenant.tenancyId === tenancyId;
  if (!isOwn && !(await isAdmin(userId))) throw new ForbiddenError('You do not have access to this tenancy');
  const invoices = enrich(await repo.listPayableInvoicesAll({ tenancyId, cap: MAX }), calc.nairobiToday());
  return summarize(invoices, await disputedInvoiceIds(undefined, tenant?.id));
}

export async function mine(userId: string): Promise<Summary> {
  const t = await tenantScope(userId);
  return dashboardForTenant(t.id);
}

export async function ageingReport(userId: string, filter: { propertyId?: string }): Promise<Summary> {
  return dashboard(userId, filter);
}

// ---- Promises ----

export async function createPromise(userId: string, input: {
  invoiceId?: string; amount: number; currency: string; expectedDate: string; note?: string | null;
}) {
  if (!(input.amount > 0)) throw new ValidationError('Amount must be positive');
  const tenant = await findTenantByUserId(userId);
  let propertyId: string;
  let tenancyId: string | null;
  let tenantId: string | null;
  let invoiceId: string | null = input.invoiceId ?? null;
  if (tenant) {
    tenancyId = tenant.tenancyId; tenantId = tenant.id; propertyId = tenant.propertyId;
  } else {
    // Manager/landlord creating on behalf of a tenant (clear attribution via createdBy).
    if (!invoiceId) throw new ValidationError('invoiceId required when creating on behalf of a tenant');
    const inv = await repo.getInvoice(invoiceId);
    if (!inv) throw new NotFoundError('Invoice not found');
    await assertManager(userId, inv.propertyId);
    propertyId = inv.propertyId; tenancyId = inv.tenancyId; tenantId = inv.tenantId; invoiceId = inv.id;
  }
  if (invoiceId) {
    const inv = await repo.getInvoice(invoiceId);
    if (!inv || inv.propertyId !== propertyId) throw new ValidationError('Invoice does not belong to this tenancy/property');
  }
  return transaction(async (client) => {
    const p = await repo.createPromise(client, {
      invoiceId, tenancyId, tenantId, propertyId, amount: input.amount, currency: input.currency,
      expectedDate: input.expectedDate, note: input.note ?? null, createdBy: userId,
    });
    await repo.logActivity(client, { invoiceId, propertyId, tenantId, action: 'promise_created', actor: userId, detail: { promiseId: p.id, amount: input.amount } });
    return p;
  });
}

export async function respondPromise(userId: string, id: string, action: 'accept' | 'cancel') {
  const p = await repo.getPromise(id);
  if (!p) throw new NotFoundError('Promise not found');
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && p.tenantId === tenant.id;
  const manager = (await hasPlatformRole(userId, 'landlord') || await hasPlatformRole(userId, 'manager') || await isAdmin(userId)) && (await canAccessProperty(userId, p.propertyId)).allowed;
  if (!isOwn && !manager) throw new ForbiddenError('Not authorized on this promise');
  const status = action === 'accept' ? 'accepted' : 'cancelled';
  return transaction(async (client) => {
    await repo.updatePromiseStatus(client, id, status, userId);
    await repo.logActivity(client, { invoiceId: p.invoiceId, propertyId: p.propertyId, tenantId: p.tenantId, action: `promise_${action}`, actor: userId, detail: { promiseId: id } });
    return repo.getPromise(id);
  });
}

export async function listPromises(userId: string, filter: { propertyId?: string; invoiceId?: string; limit: number; offset: number }) {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else if (!(await isAdmin(userId))) {
    const t = await tenantScope(userId);
    return repo.listPromises({ tenantId: t.id, invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
  }
  return repo.listPromises({ propertyId: filter.propertyId, invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
}

// ---- Disputes ----

export async function submitDispute(userId: string, input: {
  invoiceId: string; reasonCategory: string; explanation: string; evidence?: unknown;
}) {
  const inv = await repo.getInvoice(input.invoiceId);
  if (!inv) throw new NotFoundError('Invoice not found');
  if (!['issued', 'sent', 'partially_paid', 'overdue'].includes(inv.status) || inv.status === 'void') {
    throw new ValidationError('Invoice is not eligible for dispute');
  }
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && inv.tenantId === tenant.id;
  const manager = (await hasPlatformRole(userId, 'landlord') || await hasPlatformRole(userId, 'manager') || await isAdmin(userId)) && (await canAccessProperty(userId, inv.propertyId)).allowed;
  if (!isOwn && !manager) throw new ForbiddenError('Not authorized on this invoice');
  return transaction(async (client) => {
    const d = await repo.createDispute(client, {
      invoiceId: inv.id, tenancyId: inv.tenancyId, tenantId: inv.tenantId, propertyId: inv.propertyId,
      reasonCategory: input.reasonCategory, explanation: input.explanation, evidence: input.evidence ?? [],
    });
    await repo.logActivity(client, { invoiceId: inv.id, propertyId: inv.propertyId, tenantId: inv.tenantId, action: 'dispute_submitted', actor: userId, detail: { disputeId: d.id } });
    return d;
  });
}

export async function listDisputes(userId: string, filter: { propertyId?: string; status?: string; limit: number; offset: number }) {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else if (!(await isAdmin(userId))) {
    const t = await tenantScope(userId);
    return repo.listDisputes({ tenantId: t.id, status: filter.status, limit: filter.limit, offset: filter.offset });
  }
  return repo.listDisputes({ propertyId: filter.propertyId, status: filter.status, limit: filter.limit, offset: filter.offset });
}

export async function getDispute(userId: string, id: string) {
  const d = await repo.getDispute(id);
  if (!d) throw new NotFoundError('Dispute not found');
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && d.tenantId === tenant.id;
  const manager = (await hasPlatformRole(userId, 'landlord') || await hasPlatformRole(userId, 'manager') || await isAdmin(userId)) && (await canAccessProperty(userId, d.propertyId)).allowed;
  if (!isOwn && !manager) throw new ForbiddenError('Not authorized on this dispute');
  return { dispute: d, actions: await repo.listDisputeActions(id) };
}

export async function reviewDispute(userId: string, id: string, input: {
  action: 'under_review' | 'awaiting_information' | 'resolve' | 'reject'; response?: string | null; resolution?: string | null;
}) {
  const d = await repo.getDispute(id);
  if (!d) throw new NotFoundError('Dispute not found');
  const manager = (await hasPlatformRole(userId, 'landlord') || await hasPlatformRole(userId, 'manager') || await isAdmin(userId)) && (await canAccessProperty(userId, d.propertyId)).allowed;
  if (!manager) throw new ForbiddenError('Only authorized reviewers may action disputes');
  const status = input.action === 'resolve' ? 'resolved' : input.action === 'reject' ? 'rejected' : input.action;
  await transaction(async (client) => {
    await repo.reviewDispute(client, id, { status, reviewerId: userId, response: input.response ?? null, resolution: input.resolution ?? null });
    await repo.logActivity(client, { invoiceId: d.invoiceId, propertyId: d.propertyId, tenantId: d.tenantId, action: `dispute_${status}`, actor: userId, detail: { disputeId: id } });
  });
  return repo.getDispute(id);
}

/** Withdraw a dispute (tenant owner or authorized manager). Never changes balances. */
export async function withdrawDispute(userId: string, id: string) {
  const d = await repo.getDispute(id);
  if (!d) throw new NotFoundError('Dispute not found');
  const tenant = await findTenantByUserId(userId);
  const isOwn = tenant && d.tenantId === tenant.id;
  const manager = (await hasPlatformRole(userId, 'landlord') || await hasPlatformRole(userId, 'manager') || await isAdmin(userId)) && (await canAccessProperty(userId, d.propertyId)).allowed;
  if (!isOwn && !manager) throw new ForbiddenError('Not authorized on this dispute');
  if (['resolved', 'rejected', 'withdrawn'].includes(d.status)) throw new ValidationError('Dispute is already closed');
  await transaction(async (client) => {
    await repo.withdrawDispute(client, id, userId);
    await repo.logActivity(client, { invoiceId: d.invoiceId, propertyId: d.propertyId, tenantId: d.tenantId, action: 'dispute_withdrawn', actor: userId, detail: { disputeId: id } });
  });
  return repo.getDispute(id);
}

// ---- Reminders ----

/** Insert a reminder idempotently and enqueue its notification (best-effort). */
async function insertReminderAndNotify(client: PoolClient, input: {
  invoiceId: string; tenantId: string | null; milestone: string;
  amountOutstanding?: string; currency?: string; eventType?: string;
}): Promise<boolean> {
  const ok = await repo.insertReminder(client, {
    invoiceId: input.invoiceId, tenantId: input.tenantId, milestone: input.milestone,
    idempotencyKey: `arrears:${input.invoiceId}:${input.milestone}`,
  });
  if (ok && input.tenantId) {
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `arrears.${input.eventType ?? 'reminder'}:${input.invoiceId}:${input.milestone}`,
      eventType: input.eventType ?? 'arrears.reminder',
      category: 'billing',
      priority: 'low',
      recipientUserIds: [input.tenantId],
      organisationId: null,
      resourceType: 'invoice',
      resourceId: input.invoiceId,
      payload: { invoiceId: input.invoiceId, milestone: input.milestone, amountOutstanding: input.amountOutstanding ?? null, currency: input.currency ?? null },
      channels: ['in_app'],
      classification: 'best_effort',
    });
  }
  return ok;
}

/** Sync promise fulfilment/missed status from actual allocations (never a balance change). */
export async function syncPromiseStatuses(propertyId?: string): Promise<{ updated: number }> {
  const today = calc.nairobiToday();
  const promises = await repo.listOpenPromises(propertyId);
  let updated = 0;
  for (const p of promises) {
    if (!p.invoiceId) continue;
    const allocations = await repo.allocationsForInvoice(p.invoiceId);
    const allocated = allocations.reduce((s, a) => s + toCents(a.amountAllocated), 0n);
    const promised = toCents(p.amount);
    let next = p.status;
    if (allocated >= promised && promised > 0n) next = 'fulfilled';
    else if (allocated > 0n) next = 'partially_fulfilled';
    else if (p.expectedDate < today) next = 'missed';
    if (next !== p.status) {
      // eslint-disable-next-line no-await-in-loop
      await repo.updatePromiseStatus(null, p.id, next, null);
      updated += 1;
    }
  }
  return { updated };
}

/**
 * Idempotent reminder sweep: invoice lifecycle (upcoming/due/overdue), promise
 * reminders, missed commitments, and resolution notices. Safe to run repeatedly
 * and concurrently (unique idempotency_key + ON CONFLICT DO NOTHING).
 */
export async function runReminderSweep(propertyId?: string): Promise<{ created: number }> {
  const today = calc.nairobiToday();
  const invoices = enrich(await repo.listPayableInvoicesAll({ propertyId, cap: MAX }), today);
  let created = 0;
  for (const inv of invoices) {
    const d = inv.daysOverdue;
    let milestone: string | null = null;
    let eventType = 'arrears.reminder';
    if (d < 0 && d >= -3) milestone = 'upcoming';
    else if (d === 0) milestone = 'due';
    else if (d > 0) {
      milestone = d >= 90 ? 'overdue_90' : d >= 60 ? 'overdue_60' : d >= 30 ? 'overdue_30' : d >= 14 ? 'overdue_14' : d >= 7 ? 'overdue_7' : null;
    }
    if (milestone && inv.tenantId) {
      // eslint-disable-next-line no-await-in-loop
      const ok = await transaction((client) => insertReminderAndNotify(client, {
        invoiceId: inv.id, tenantId: inv.tenantId, milestone, amountOutstanding: inv.amountOutstanding, currency: inv.currency, eventType,
      }));
      if (ok) created += 1;
    }
  }
  // Promise reminders + missed commitments.
  const promises = await repo.listOpenPromises(propertyId);
  for (const p of promises) {
    if (!p.invoiceId || !p.tenantId) continue;
    const fulfilled = p.status === 'fulfilled';
    if (fulfilled) continue;
    let milestone: string | null = null;
    let eventType = 'arrears.promise';
    if (p.expectedDate < today) { milestone = 'missed'; eventType = 'arrears.missed'; }
    else if (calc.daysBetween(today, p.expectedDate) <= 3) milestone = 'promise';
    if (milestone) {
      // eslint-disable-next-line no-await-in-loop
      const ok = await transaction((client) => insertReminderAndNotify(client, {
        invoiceId: p.invoiceId!, tenantId: p.tenantId, milestone, currency: p.currency, eventType,
      }));
      if (ok) created += 1;
    }
  }
  // Resolution notices for invoices that had reminders but are now settled.
  const resolved = await repo.listResolvedInvoicesWithReminders(propertyId);
  for (const inv of resolved) {
    if (!inv.tenantId) continue;
    // eslint-disable-next-line no-await-in-loop
    const ok = await transaction((client) => insertReminderAndNotify(client, {
      invoiceId: inv.id, tenantId: inv.tenantId, milestone: 'resolved', currency: inv.currency, eventType: 'arrears.resolved',
    }));
    if (ok) created += 1;
  }
  return { created };
}

/** Idempotently generate reminders for overdue invoices in scope (manager-gated). */
export async function generateReminders(userId: string, filter: { propertyId?: string } = {}): Promise<{ created: number }> {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else if (!(await isAdmin(userId))) throw new ForbiddenError('Reminder generation requires arrears access');
  await syncPromiseStatuses(filter.propertyId);
  return runReminderSweep(filter.propertyId);
}

export async function listReminders(userId: string, filter: { invoiceId?: string; limit: number; offset: number }) {
  const tenant = await findTenantByUserId(userId);
  if (tenant) return repo.listReminders({ tenantId: tenant.id, invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
  if (await isAdmin(userId)) return repo.listReminders({ invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
  throw new ForbiddenError('Not authorized');
}

export async function activity(userId: string, filter: { propertyId?: string; invoiceId?: string; limit: number; offset: number }) {
  if (filter.propertyId) await assertManager(userId, filter.propertyId);
  else if (!(await isAdmin(userId))) {
    const t = await tenantScope(userId);
    return repo.listActivity({ tenantId: t.id, invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
  }
  return repo.listActivity({ propertyId: filter.propertyId, invoiceId: filter.invoiceId, limit: filter.limit, offset: filter.offset });
}