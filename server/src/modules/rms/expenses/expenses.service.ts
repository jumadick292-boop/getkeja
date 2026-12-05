// Property expenses service (Task 14.5).
//
// Accounting model (accrual, double-entry, append-only, idempotent via postJournal):
//   approve  : Dr EXPENSES / Cr ACCOUNTS_PAYABLE      (expense recognition + payable)
//   payment  : Dr ACCOUNTS_PAYABLE / Cr CASH          (supplier outflow)
//   reversal : Dr CASH / Cr ACCOUNTS_PAYABLE          (compensating)
//   cancel   : Dr ACCOUNTS_PAYABLE / Cr EXPENSES      (reverse recognition; only if approved)
// An expense is never charged to a tenant automatically. No real provider calls.
import { pool } from '../../../db/pool.js';
import type { PoolClient } from 'pg';
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import * as authz from '../../auth/authorization.service.js';
import { findPropertyOwnerships, findPropertyAssignments } from '../../auth/auth.repository.js';
import { enqueueOutboxEventTransactional } from '../../auth/transactional-outbox.service.js';
import { toCents, centsToNumber } from '../billing/billing.calculations.js';
import * as ledger from '../finance/ledger.repository.js';
import * as repo from './expenses.repository.js';

const VALID_TRANSITIONS: Record<string, string[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['approved', 'rejected', 'cancelled'],
  approved: ['partially_paid', 'cancelled'],
  partially_paid: ['paid', 'cancelled'],
  paid: [],
  rejected: [],
  cancelled: [],
};

function assertTransition(from: string, to: string): void {
  if (!(VALID_TRANSITIONS[from] ?? []).includes(to)) {
    throw new ValidationError(`Invalid expense transition ${from} -> ${to}`);
  }
}

async function canManageProperty(userId: string, propertyId: string): Promise<boolean> {
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) return false;
  if (await authz.hasFinancialAdminAccess(userId)) {
    // Admins still need a property relationship (ownership/assignment/org) — basic.allowed covers org.
    if (basic.allowed) return true;
  }
  const ownerships = await findPropertyOwnerships(propertyId);
  if (ownerships.some((o) => o.userId === userId && o.status === 'active')) return true;
  const assignments = await findPropertyAssignments(propertyId);
  return assignments.some(
    (a) => a.userId === userId && a.status === 'active' &&
      (a.assignment_type === 'property_manager' || a.assignment_type === 'letting_agent'),
  );
}

async function assertManage(userId: string, propertyId: string): Promise<void> {
  if (!(await canManageProperty(userId, propertyId))) {
    throw new ForbiddenError('Only the property owner or an authorized manager may manage expenses');
  }
}

function num(v: string | number | null | undefined): number { return v == null ? 0 : Number(v); }

function nairobiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function validateUtilitySupplierExpense(input: {
  propertyId: string;
  utilityProviderId?: string | null;
  supplierId?: string | null;
  referenceNumber?: string | null;
  attachmentDocumentId?: string | null;
  expenseDate: string;
}): Promise<void> {
  if (!input.utilityProviderId) return;
  if (!input.supplierId || !input.referenceNumber?.trim() || !input.attachmentDocumentId) {
    throw new ValidationError('A utility supplier expense requires a registered supplier, bill reference, and supporting document');
  }
  const account = await pool.query(
    `SELECT 1
       FROM utility_provider_accounts a
       JOIN utility_providers p ON p.id = a.provider_id
      WHERE a.provider_id = $1 AND a.property_id = $2
        AND a.status = 'active' AND p.status = 'active'
        AND p.utility_type = a.utility_type
        AND a.effective_start <= $3::date
        AND (a.effective_end IS NULL OR a.effective_end >= $3::date)
      LIMIT 1`,
    [input.utilityProviderId, input.propertyId, input.expenseDate],
  );
  if (!account.rowCount) {
    throw new ValidationError('The utility provider must have an active account for this property and expense date');
  }
  const document = await pool.query(
    `SELECT 1 FROM property_documents
      WHERE id=$1 AND property_id=$2 AND category='utility_bill' AND status='active'`,
    [input.attachmentDocumentId, input.propertyId],
  );
  if (!document.rowCount) throw new ValidationError('The utility bill document must belong to this property');
}

/** Add months to a YYYY-MM-DD, clamping to month-end (Nairobi calendar). */
function addMonths(date: string, months: number): string {
  const parts = date.split('-').map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const base = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  const yy = base.getUTCFullYear();
  const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}-${String(day).padStart(2, '0')}`;
}

export async function createExpense(userId: string, input: {
  propertyId: string; unitId?: string | null; expenseCategoryId?: string | null; category?: string;
  description: string; amount: number; currency: string; expenseDate: string; dueDate?: string | null;
  recurrence?: string; supplierId?: string | null; vendorName?: string | null; referenceNumber?: string | null;
  attachmentDocumentId?: string | null; utilityProviderId?: string | null; notes?: string | null;
}) {
  if (!(input.amount > 0)) throw new ValidationError('Amount must be positive');
  await assertManage(userId, input.propertyId);
  const property = await pool.query<{ organisation_id: string | null }>(`SELECT organisation_id FROM properties WHERE id=$1`, [input.propertyId]);
  const recurrence = input.recurrence ?? 'one_off';
  const category = input.category ?? 'other';
  await validateUtilitySupplierExpense(input);
  return transaction(async (client) => {
    const row = await repo.createExpense(client, {
      propertyId: input.propertyId, unitId: input.unitId ?? null, expenseCategoryId: input.expenseCategoryId ?? null,
      category, description: input.description, amount: input.amount, currency: input.currency,
      expenseDate: input.expenseDate, dueDate: input.dueDate ?? null, recurrence,
      supplierId: input.supplierId ?? null, vendorName: input.vendorName ?? null,
      referenceNumber: input.referenceNumber ?? null, attachmentDocumentId: input.attachmentDocumentId ?? null,
      organisationId: property.rows[0]?.organisation_id ?? null, notes: input.notes ?? null,
      createdBy: userId, recurrenceScheduleId: null, utilityProviderId: input.utilityProviderId ?? null,
    });
    await repo.logActivity(client, { expenseId: row.id, propertyId: row.propertyId, action: 'expense_created', actor: userId, detail: { amount: input.amount, currency: input.currency } });
    return row;
  });
}

export async function updateExpense(userId: string, id: string, patch: Parameters<typeof repo.updateExpense>[2]) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  if (!['draft', 'submitted'].includes(e.status)) throw new ConflictError('Only draft or submitted expenses can be edited');
  await validateUtilitySupplierExpense({
    propertyId: e.propertyId,
    utilityProviderId: patch.utilityProviderId ?? e.utilityProviderId,
    supplierId: patch.supplierId ?? e.supplierId,
    referenceNumber: patch.referenceNumber ?? e.referenceNumber,
    attachmentDocumentId: patch.attachmentDocumentId ?? e.attachmentDocumentId,
    expenseDate: patch.expenseDate ?? e.expenseDate,
  });
  return transaction(async (client) => {
    const row = await repo.updateExpense(client, id, patch, userId);
    await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_updated', actor: userId, detail: {} });
    return row;
  });
}

export async function submitExpense(userId: string, id: string) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  assertTransition(e.status, 'submitted');
  await transaction(async (client) => {
    await repo.setStatus(client, id, 'submitted');
    await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_submitted', actor: userId, detail: {} });
  });
  return repo.getExpense(id);
}

export async function approveExpense(userId: string, id: string) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  if (e.createdBy === userId) throw new ForbiddenError('You cannot approve your own expense');
  assertTransition(e.status, 'approved');
  await transaction(async (client) => {
    await repo.lockExpense(client, id);
    const fresh = await repo.getExpense(id);
    if (!fresh || fresh.status !== 'submitted') throw new ConflictError('Expense is not pending approval');
    await ledger.postJournal(client, {
      sourceType: 'expense', sourceEventId: `expense:${id}`, currency: e.currency,
      description: `Expense recognition ${e.description}`, postedBy: userId,
      lines: [
        { account: 'EXPENSES', debit: e.amount, memo: 'Expense accrual' },
        { account: 'ACCOUNTS_PAYABLE', credit: e.amount, memo: 'Supplier payable' },
      ],
    });
    await repo.setStatus(client, id, 'approved', { approvedBy: userId });
    await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_approved', actor: userId, detail: { amount: e.amount, currency: e.currency } });
  });
  return repo.getExpense(id);
}

export async function rejectExpense(userId: string, id: string, reason: string) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  if (!reason.trim()) throw new ValidationError('Rejection reason is required');
  assertTransition(e.status, 'rejected');
  await transaction(async (client) => {
    await repo.setStatus(client, id, 'rejected', { rejectionReason: reason });
    await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_rejected', actor: userId, detail: { reason } });
  });
  return repo.getExpense(id);
}

export async function cancelExpense(userId: string, id: string, reason: string) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  if (!reason.trim()) throw new ValidationError('Cancellation reason is required');
  assertTransition(e.status, 'cancelled');
  const wasApproved = ['approved', 'partially_paid'].includes(e.status);
  return transaction(async (client) => {
    if (wasApproved) {
      // Reverse the recognition (payable + expense). Payments, if any, remain traceable.
      await ledger.postJournal(client, {
        sourceType: 'expense_cancel', sourceEventId: `expense_cancel:${id}`, currency: e.currency,
        description: `Expense cancellation ${e.description}`, postedBy: userId,
        lines: [
          { account: 'ACCOUNTS_PAYABLE', debit: e.amount, memo: 'Reverse payable' },
          { account: 'EXPENSES', credit: e.amount, memo: 'Reverse expense' },
        ],
      });
    }
    await repo.setStatus(client, id, 'cancelled', { cancelledBy: userId, cancellationReason: reason });
    await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_cancelled', actor: userId, detail: { reason } });
  });
  return repo.getExpense(id);
}

export async function recordPayment(userId: string, id: string, input: {
  amount: number; currency: string; paymentMethod: string; paymentDate: string;
  reference?: string | null; providerTransactionId?: string | null; documentId?: string | null; notes?: string | null;
}) {
  if (!(input.amount > 0)) throw new ValidationError('Payment amount must be positive');
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  if (!['approved', 'partially_paid'].includes(e.status)) throw new ConflictError('Only approved expenses can be paid');
  if (input.currency !== e.currency) throw new ValidationError('Payment currency must match the expense currency');
  const expenseCents = toCents(e.amount);
  const newCents = toCents(input.amount);

  return transaction(async (client) => {
    // Serialize concurrent payments on this expense and recompute paid inside the
    // transaction so the overpayment guard cannot be bypassed by a race.
    await repo.lockExpense(client, id);
    const paidCents = await repo.activePaidCentsClient(client, id);
    if (paidCents + newCents > expenseCents) throw new ValidationError('Payment exceeds the outstanding payable amount');
    const idempotencyKey = input.providerTransactionId
      ? `expense_payment:${input.providerTransactionId}`
      : `expense_payment:${id}:${input.paymentDate}:${input.amount}:${input.reference ?? 'ref'}`;
    const { payment, created } = await repo.createPayment(client, {
      expenseId: id, amount: input.amount, currency: input.currency, paymentMethod: input.paymentMethod,
      paymentDate: input.paymentDate, reference: input.reference ?? null,
      providerTransactionId: input.providerTransactionId ?? null, documentId: input.documentId ?? null,
      idempotencyKey, sourceEvent: idempotencyKey, notes: input.notes ?? null, createdBy: userId,
    });
    if (created) {
      await ledger.postJournal(client, {
        sourceType: 'expense_payment', sourceEventId: `expense_payment:${payment.id}`, currency: e.currency,
        description: `Expense payment ${e.description}`, postedBy: userId,
        lines: [
          { account: 'ACCOUNTS_PAYABLE', debit: input.amount, memo: 'Settle payable' },
          { account: 'CASH', credit: input.amount, memo: 'Cash outflow' },
        ],
      });
      const totalPaid = paidCents + newCents;
      const nextStatus = totalPaid >= expenseCents ? 'paid' : 'partially_paid';
      if (nextStatus !== e.status) await repo.setStatus(client, id, nextStatus);
      await repo.logActivity(client, { expenseId: id, propertyId: e.propertyId, action: 'expense_payment', actor: userId, detail: { paymentId: payment.id, amount: input.amount, currency: input.currency } });
      await enqueueOutboxEventTransactional(client, {
        idempotencyKey: `expense.payment:${payment.id}`, eventType: 'expense.payment', category: 'billing',
        priority: 'normal', recipientUserIds: [e.createdBy], organisationId: e.organisationId,
        resourceType: 'expense', resourceId: id, payload: { expenseId: id, amount: input.amount, currency: input.currency },
        channels: ['in_app'], classification: 'best_effort',
      });
    }
    return { payment, created };
  });
}

export async function reversePayment(userId: string, expenseId: string, paymentId: string, reason: string) {
  const e = await repo.getExpense(expenseId);
  if (!e) throw new NotFoundError('Expense not found');
  await assertManage(userId, e.propertyId);
  const p = await repo.getPayment(paymentId);
  if (!p || p.expenseId !== expenseId) throw new NotFoundError('Payment not found');
  if (p.status !== 'completed') throw new ConflictError('Payment is not active');
  if (!reason.trim()) throw new ValidationError('Reversal reason is required');
  const expenseCents = toCents(e.amount);
  await transaction(async (client) => {
    await repo.lockExpense(client, expenseId);
    const cur = await client.query<{ status: string }>(`SELECT status FROM expense_payments WHERE id=$1 FOR UPDATE`, [paymentId]);
    if (!cur.rows[0] || cur.rows[0]!.status !== 'completed') throw new ConflictError('Payment is not active');
    const paidCents = await repo.activePaidCentsClient(client, expenseId);
    const remaining = paidCents - toCents(p.amount);
    const nextStatus = remaining <= 0n ? 'approved' : remaining >= expenseCents ? 'paid' : 'partially_paid';
    await ledger.postJournal(client, {
      sourceType: 'expense_payment_reversal', sourceEventId: `expense_reversal:${paymentId}`, currency: e.currency,
      description: `Expense payment reversal ${reason}`, postedBy: userId,
      lines: [
        { account: 'CASH', debit: p.amount, memo: 'Reverse cash outflow' },
        { account: 'ACCOUNTS_PAYABLE', credit: p.amount, memo: 'Reinstate payable' },
      ],
    });
    await repo.markPaymentReversed(client, paymentId);
    await repo.setStatus(client, expenseId, nextStatus);
    await repo.logActivity(client, { expenseId, propertyId: e.propertyId, action: 'expense_payment_reversed', actor: userId, detail: { paymentId, reason } });
  });
  return repo.getExpense(expenseId);
}

export async function getExpense(userId: string, id: string) {
  const e = await repo.getExpense(id);
  if (!e) throw new NotFoundError('Expense not found');
  if (!(await canManageProperty(userId, e.propertyId))) throw new ForbiddenError('You do not have access to this expense');
  const [payments, activity] = await Promise.all([
    repo.listPayments(id),
    repo.listActivity({ expenseId: id, limit: 100, offset: 0 }),
  ]);
  const paidCents = payments.filter((p) => p.status === 'completed').reduce((s, p) => s + toCents(p.amount), 0n);
  const expenseCents = toCents(e.amount);
  return {
    expense: e,
    payments,
    activity,
    totalPaid: centsToNumber(paidCents),
    outstanding: centsToNumber(expenseCents - paidCents),
  };
}

export async function listExpenses(userId: string, filters: {
  propertyId?: string; unitId?: string; expenseCategoryId?: string; supplierId?: string;
  status?: string; currency?: string; from?: string; to?: string; limit: number; offset: number;
}) {
  if (filters.propertyId) await assertManage(userId, filters.propertyId);
  else if (!(await authz.hasFinancialAdminAccess(userId))) {
    throw new ForbiddenError('A propertyId is required');
  }
  return repo.listExpenses(filters);
}

export async function listSuppliers(userId: string) {
  if (!(await authz.hasFinancialAdminAccess(userId)) && !(await authz.hasPlatformRole(userId, 'landlord'))) {
    throw new ForbiddenError('Not authorized');
  }
  return repo.listSuppliers();
}

export async function createSupplier(userId: string, input: {
  name: string; contactName?: string | null; contactPhone?: string | null; contactEmail?: string | null;
  reference?: string | null; notes?: string | null;
}) {
  if (!(await authz.hasFinancialAdminAccess(userId)) && !(await authz.hasPlatformRole(userId, 'landlord'))) {
    throw new ForbiddenError('Not authorized');
  }
  if (!input.name.trim()) throw new ValidationError('Supplier name is required');
  return transaction((client) => repo.createSupplier(client, {
    name: input.name, contactName: input.contactName ?? null, contactPhone: input.contactPhone ?? null,
    contactEmail: input.contactEmail ?? null, reference: input.reference ?? null, notes: input.notes ?? null, createdBy: userId,
  }));
}

// ---- Recurring ----
export async function createSchedule(userId: string, input: {
  propertyId: string; unitId?: string | null; expenseCategoryId?: string | null; supplierId?: string | null;
  description: string; amount: number; currency: string; frequency: string; startDate: string; endDate?: string | null;
}) {
  if (!(input.amount > 0)) throw new ValidationError('Amount must be positive');
  if (!['monthly', 'quarterly', 'yearly'].includes(input.frequency)) throw new ValidationError('Unsupported frequency');
  await assertManage(userId, input.propertyId);
  const property = await pool.query<{ organisation_id: string | null }>(`SELECT organisation_id FROM properties WHERE id=$1`, [input.propertyId]);
  const months = input.frequency === 'monthly' ? 1 : input.frequency === 'quarterly' ? 3 : 12;
  const next = addMonths(input.startDate, months);
  return transaction((client) => repo.createSchedule(client, {
    propertyId: input.propertyId, unitId: input.unitId ?? null, expenseCategoryId: input.expenseCategoryId ?? null,
    supplierId: input.supplierId ?? null, organisationId: property.rows[0]?.organisation_id ?? null,
    description: input.description, amount: input.amount, currency: input.currency, frequency: input.frequency,
    startDate: input.startDate, endDate: input.endDate ?? null, nextGenerationDate: next, createdBy: userId,
  }));
}

export async function listSchedules(userId: string, propertyId?: string) {
  if (propertyId) await assertManage(userId, propertyId);
  else if (!(await authz.hasFinancialAdminAccess(userId))) throw new ForbiddenError('A propertyId is required');
  return repo.listSchedules(propertyId);
}

export async function setScheduleStatus(userId: string, id: string, status: string) {
  const s = await repo.getSchedule(id);
  if (!s) throw new NotFoundError('Schedule not found');
  await assertManage(userId, s.propertyId);
  if (!['active', 'paused', 'cancelled'].includes(status)) throw new ValidationError('Invalid schedule status');
  await transaction(async (client) => {
    await repo.setScheduleStatus(client, id, status);
    await repo.logActivity(client, { expenseId: null, propertyId: s.propertyId, action: `schedule_${status}`, actor: userId, detail: { scheduleId: id } });
  });
  return repo.getSchedule(id);
}

/** Generate due recurring expenses as DRAFTS (idempotent). Never auto-approve/pay. */
export async function generateDueExpenses(): Promise<{ created: number }> {
  const today = nairobiToday();
  const due = await repo.findDueSchedules(today);
  let created = 0;
  for (const s of due) {
    // eslint-disable-next-line no-await-in-loop
    const row = await transaction(async (client) => {
      // Lock the schedule and re-read it FRESH inside the transaction. A second
      // worker (or a duplicate/retried job) blocks on this lock, then observes
      // the advanced next_generation_date / last_generated_key and skips — the
      // stale pre-transaction snapshot must never be trusted for the decision.
      const sched = await repo.lockSchedule(client, s.id);
      if (!sched || sched.status !== 'active') return null; // paused/cancelled/removed
      if (sched.nextGenerationDate > today) return null; // already advanced by a peer
      const key = `${sched.id}:${sched.nextGenerationDate}`;
      const generatedKey = `schedule:${key}`;
      if (sched.lastGeneratedKey === generatedKey) return null; // occurrence already generated
      try {
        const exp = await repo.createExpense(client, {
          propertyId: sched.propertyId, unitId: sched.unitId, expenseCategoryId: sched.expenseCategoryId, category: 'other',
          description: sched.description, amount: num(sched.amount), currency: sched.currency, expenseDate: sched.nextGenerationDate,
          dueDate: sched.nextGenerationDate, recurrence: 'recurring', supplierId: sched.supplierId, vendorName: null,
          referenceNumber: generatedKey, attachmentDocumentId: null, organisationId: sched.organisationId, notes: 'Auto-generated from recurring schedule',
          createdBy: sched.createdBy, recurrenceScheduleId: sched.id,
        });
        const months = sched.frequency === 'monthly' ? 1 : sched.frequency === 'quarterly' ? 3 : 12;
        let next = addMonths(sched.nextGenerationDate, months);
        const end = sched.endDate;
        let status = 'active';
        if (end && next > end) status = 'cancelled';
        await repo.setScheduleNext(client, sched.id, next, generatedKey);
        if (status === 'cancelled') await repo.setScheduleStatus(client, sched.id, 'cancelled');
        await repo.logActivity(client, { expenseId: exp.id, propertyId: sched.propertyId, action: 'expense_generated', actor: null, detail: { scheduleId: sched.id, period: sched.nextGenerationDate } });
        return exp;
      } catch (error) {
        // DB-level idempotency guard (uq_property_expenses_schedule_occurrence):
        // a concurrent/duplicate generation already created this occurrence.
        if ((error as { code?: string }).code === '23505') return null;
        throw error;
      }
    });
    if (row) created += 1;
  }
  return { created };
}

// ---- Reports ----
export async function reports(userId: string, filters: { propertyId?: string; from?: string; to?: string }) {
  if (filters.propertyId) await assertManage(userId, filters.propertyId);
  else if (!(await authz.hasFinancialAdminAccess(userId))) throw new ForbiddenError('A propertyId is required');
  const [byCategory, byProperty] = await Promise.all([
    repo.reportByCategory({ propertyId: filters.propertyId, from: filters.from, to: filters.to }),
    filters.propertyId ? Promise.resolve([]) : repo.reportByProperty({ from: filters.from, to: filters.to }),
  ]);
  const paidOutstanding = filters.propertyId ? await repo.reportPaidOutstanding(filters.propertyId) : [];
  return {
    byCategory: byCategory.map((r) => ({ ...r, total: num(r.total), count: num(r.count) })),
    byProperty: byProperty.map((r) => ({ ...r, total: num(r.total), count: num(r.count) })),
    paidOutstanding: paidOutstanding.map((r) => ({ currency: r.currency, total: num(r.total), paid: num(r.paid), outstanding: num(r.total) - num(r.paid) })),
  };
}
