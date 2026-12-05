// Landlord statements & financial reporting service (Task 14.6).
//
// Statements are DERIVED from authoritative records (invoices, verified
// payments, allocations, the financial ledger, property expenses, arrears) and
// persisted as immutable, versioned snapshots. No second ledger, no duplicate
// tables. Income recognition and cash receipts are kept distinct; expense
// recognition and cash payments are kept distinct; receivables and payables are
// separate; unapplied funds are separate; totals are per currency; money is
// integer cents.
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import { transaction } from '../../../db/tx.js';
import { pool } from '../../../db/pool.js';
import * as authz from '../../auth/authorization.service.js';
import { findPropertyOwnerships, findPropertyAssignments } from '../../auth/auth.repository.js';
import { toCents, centsToNumber } from '../billing/billing.calculations.js';
import * as calc from '../arrears/arrears.calculations.js';
import * as repo from './statements.repository.js';
import * as exp from './statements.export.js';
import { resolvePeriod, type PeriodPreset, type PeriodRange, CurrencyMap } from './statements.calculations.js';

export interface StatementMeta {
  scope: 'property' | 'portfolio';
  propertyId?: string | null;
  period: PeriodRange;
}
interface CurrencySection {
  currency: string;
  opening: { receivables: number; payables: number; cash: number; unapplied: number };
  period: { rentInvoiced: number; rentReceived: number; paymentReversals: number; rentAllocated: number; unappliedChange: number; refunds: number; expensesRecognized: number; supplierPayments: number; expenseReversals: number; expensesCancelled: number };
  closing: { receivables: number; payables: number; cash: number; unapplied: number };
}
export interface StatementTransaction {
  date: string; reference: string; description: string; propertyId: string; unitId: string | null;
  party: string | null; category: string; debit: number; credit: number; currency: string;
  sourceType: string; sourceId: string;
}
export interface ReconCheck { name: string; currency: string; status: 'balanced' | 'difference'; difference: number; references?: string[] }
export interface StatementSnapshot {
  reference: string; scope: string; propertyName: string | null; propertyIds: string[];
  period: { start: string; endExclusive: string; label: string };
  generatedAt: string; generatedBy: string; status: string; version: number;
  currencies: CurrencySection[];
  arrears: Array<{ currency: string; category: string; label: string; amount: number; count: number }>;
  reconciliation: { status: 'balanced' | 'differences'; checks: ReconCheck[]; openExceptions: number };
  transactions: StatementTransaction[];
}

// ---- Authorization (mirrors finance.service canManageProperty) ----
async function isAdmin(userId: string): Promise<boolean> {
  return authz.hasFinancialAdminAccess(userId);
}
async function canManageProperty(userId: string, propertyId: string): Promise<boolean> {
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) return false;
  // Finance administrators with property access may manage.
  if (await isAdmin(userId)) return true;
  const ownerships = await findPropertyOwnerships(propertyId);
  if (ownerships.some((o) => o.userId === userId && o.status === 'active')) return true;
  const assignments = await findPropertyAssignments(propertyId);
  return assignments.some((a) => a.userId === userId && a.status === 'active' && (a.assignment_type === 'property_manager' || a.assignment_type === 'letting_agent'));
}

function inPeriod(date: string | null | undefined, start: string, end: string): boolean {
  if (!date) return false;
  return date >= start && date < end;
}

interface Rows {
  invoices: repo.InvoiceRow[]; allocations: repo.AllocationRow[]; reversals: repo.AllocationReversalRow[];
  utilityAdjustments: repo.UtilityAdjustmentRow[];
  utilityCreditApplications: repo.UtilityCreditApplicationRow[];
  payments: repo.PaymentRow[]; paymentReversals: repo.PaymentReversalRow[];
  expenses: repo.ExpenseRow[]; expensePayments: repo.ExpensePaymentRow[];
  ledger: repo.LedgerBalance[]; global: Awaited<ReturnType<typeof repo.globalSourceSums>>; openExceptions: number;
  ledgerCashStart: Array<{ currency: string; balance: string }>;
  ledgerCashEnd: Array<{ currency: string; balance: string }>;
  globalCashMovement: Array<{ currency: string; amount: string }>;
}
async function loadRows(propertyIds: string[], start: string, end: string): Promise<Rows> {
  const [invoices, allocations, reversals, utilityAdjustments, utilityCreditApplications, payments, paymentReversals, expenses, expensePayments, ledger, global, openExceptions, ledgerCashStart, ledgerCashEnd, globalCashMovement] = await Promise.all([
    repo.invoicesForStatement(propertyIds), repo.allocationsForStatement(propertyIds), repo.allocationReversalsForStatement(propertyIds),
    repo.utilityAdjustmentsForStatement(propertyIds), repo.utilityCreditApplicationsForStatement(propertyIds),
    repo.paymentsForStatement(propertyIds), repo.paymentReversalsForStatement(propertyIds),
    repo.expensesForStatement(propertyIds), repo.expensePaymentsForStatement(propertyIds),
    repo.ledgerBalances(), repo.globalSourceSums(), repo.openReconciliationExceptions(),
    repo.ledgerCashByDate(start), repo.ledgerCashByDate(end), repo.globalCashMovement(start, end),
  ]);
  return { invoices, allocations, reversals, utilityAdjustments, utilityCreditApplications, payments, paymentReversals, expenses, expensePayments, ledger, global, openExceptions, ledgerCashStart, ledgerCashEnd, globalCashMovement };
}

function computeSnapshot(meta: StatementMeta, rows: Rows, propertyNames: Map<string, string>, reference: string, generatedBy: string, version: number, status: string, generatedAt: string): StatementSnapshot {
  const { start, end } = meta.period;
  const cm = new CurrencyMap();
  // Effective-dated allocations (active + reversed). An allocation reduces a
  // receivable only while ACTIVE at the cutoff: allocated before it and not yet
  // reversed by it. This reconstructs historical balances, not today's state.
  const activeAt = (a: repo.AllocationRow, asOf: string): boolean =>
    a.allocatedAt < asOf && (a.reversedAt === null || a.reversedAt >= asOf);
  const allocByInvoice = new Map<string, repo.AllocationRow[]>();
  for (const a of rows.allocations) {
    const arr = allocByInvoice.get(a.invoiceId) ?? [];
    arr.push(a);
    allocByInvoice.set(a.invoiceId, arr);
  }
  const appliedAt = (invoiceId: string, asOf: string): bigint => {
    let s = 0n;
    for (const a of allocByInvoice.get(invoiceId) ?? []) if (activeAt(a, asOf)) s += toCents(a.amountAllocated);
    for (const application of rows.utilityCreditApplications) {
      if (application.invoiceId === invoiceId && application.appliedAt < asOf) s += toCents(application.amount);
    }
    return s;
  };
  const issuedDate = (inv: repo.InvoiceRow): string => (inv.issuedAt ?? inv.createdAt).slice(0, 10);

  const invoiceOutstanding = new Map<string, number>();
  for (const inv of rows.invoices) {
    const issued = issuedDate(inv);
    const total = toCents(inv.totalAmount);
    if (inPeriod(issued, start, end)) cm.add(inv.currency, 'rentInvoiced', inv.totalAmount);
    // Opening: only invoices issued before start, outstanding immediately before start.
    if (issued < start) {
      const out = total - appliedAt(inv.id, start);
      cm.add(inv.currency, 'openingReceivables', out > 0n ? centsToNumber(out) : 0);
    }
    // Closing: only invoices issued before end (excludes future-issued), outstanding before end.
    if (issued < end) {
      const out = total - appliedAt(inv.id, end);
      cm.add(inv.currency, 'closingReceivables', out > 0n ? centsToNumber(out) : 0);
      invoiceOutstanding.set(inv.id, centsToNumber(out > 0n ? out : 0n));
    }
  }
  for (const adjustment of rows.utilityAdjustments) {
    if (adjustment.adjustmentType === 'credit' && inPeriod(adjustment.createdAt, start, end)) {
      cm.add(adjustment.currency, 'rentInvoiced', -centsToNumber(toCents(adjustment.amount)));
    }
  }
  // Allocation and reversal events are both shown in-period; their net movement
  // is reflected in the outstanding balance reconstructed at each cutoff.
  for (const a of rows.allocations) {
    if (inPeriod(a.allocatedAt, start, end)) cm.add(a.currency, 'rentAllocated', a.amountAllocated);
    if (activeAt(a, start)) cm.add(a.currency, 'allocOpening', a.amountAllocated);
  }
  for (const r of rows.reversals) if (inPeriod(r.reversedAt, start, end)) cm.add(r.currency, 'refunds', r.amount);

  // Tenant cash receipts and completed payment reversals are effective-dated
  // separately so historical balances retain both events.
  for (const p of rows.payments) {
    if (inPeriod(p.paymentDate, start, end)) cm.add(p.currency, 'rentReceived', p.amount);
    if (p.paymentDate < start) cm.add(p.currency, 'cashOpeningIn', p.amount);
  }
  for (const r of rows.paymentReversals) {
    if (inPeriod(r.reversedAt, start, end)) cm.add(r.currency, 'paymentReversals', r.amount);
    if (r.reversedAt < start) cm.add(r.currency, 'paymentReversalOpening', r.amount);
  }

  // Expenses (recognition) and payables.
  for (const e of rows.expenses) {
    const recognized = e.status === 'approved' || e.status === 'partially_paid' || e.status === 'paid';
    if (recognized && inPeriod(e.approvedAt, start, end)) cm.add(e.currency, 'expensesRecognized', e.amount);
    if (recognized && (e.approvedAt ?? '') < start) cm.add(e.currency, 'payableOpening', e.amount);
    if (e.cancelledAt && inPeriod(e.cancelledAt, start, end)) cm.add(e.currency, 'expensesCancelled', e.amount);
  }
  // Supplier cash: a completed-then-reversed payment is cash out at payment_date
  // and cash back at reversed_at (effective-dated, correct across periods).
  for (const ep of rows.expensePayments) {
    const wasCompleted = ep.status === 'completed' || ep.status === 'reversed';
    if (wasCompleted) {
      if (inPeriod(ep.paymentDate, start, end)) cm.add(ep.currency, 'supplierPayments', ep.amount);
      if (ep.paymentDate < start) cm.add(ep.currency, 'expensePayOpening', ep.amount);
    }
    if (ep.status === 'reversed' && ep.reversedAt) {
      if (inPeriod(ep.reversedAt, start, end)) cm.add(ep.currency, 'expenseReversals', ep.amount);
      if (ep.reversedAt < start) cm.add(ep.currency, 'expenseReversalOpening', ep.amount);
    }
  }

  const currencies: CurrencySection[] = cm.done().map((b) => {
    const cur = String(b.currency);
    const g = (k: string) => Number(b[k] ?? 0);
    const cashOpening = g('cashOpeningIn') - g('paymentReversalOpening') - g('expensePayOpening') + g('expenseReversalOpening');
    const rentReceived = g('rentReceived');
    const paymentReversals = g('paymentReversals');
    const supplierPayments = g('supplierPayments');
    const expenseReversals = g('expenseReversals');
    const cashClosing = cashOpening + rentReceived - paymentReversals - supplierPayments + expenseReversals;
    const unappliedOpening = g('cashOpeningIn') - g('paymentReversalOpening') - g('allocOpening');
    const unappliedClosing = (g('cashOpeningIn') + rentReceived) - (g('paymentReversalOpening') + paymentReversals + g('allocOpening') + g('rentAllocated') - g('refunds'));
    const openingPayables = g('payableOpening') - g('expensePayOpening') + g('expenseReversalOpening');
    return {
      currency: cur,
      opening: { receivables: g('openingReceivables'), payables: openingPayables, cash: cashOpening, unapplied: unappliedOpening },
      period: { rentInvoiced: g('rentInvoiced'), rentReceived, paymentReversals, rentAllocated: g('rentAllocated'), unappliedChange: unappliedClosing - unappliedOpening, refunds: g('refunds'), expensesRecognized: g('expensesRecognized'), supplierPayments, expenseReversals, expensesCancelled: g('expensesCancelled') },
      closing: { receivables: g('closingReceivables'), payables: openingPayables + g('expensesRecognized') - supplierPayments + expenseReversals, cash: cashClosing, unapplied: unappliedClosing },
    };
  });

  // Arrears ageing as of period end (period-accurate).
  const ageMap = new Map<string, { amount: bigint; count: number }>();
  for (const inv of rows.invoices) {
    const out = invoiceOutstanding.get(inv.id) ?? 0;
    if (out <= 0) continue;
    const days = calc.daysBetween(inv.dueDate, end);
    const cat = calc.ageingCategory(days);
    const key = `${inv.currency}|${cat}`;
    const cur = ageMap.get(key) ?? { amount: 0n, count: 0 };
    cur.amount += toCents(out); cur.count += 1; ageMap.set(key, cur);
  }
  const arrears = [...ageMap.entries()].map(([k, v]) => {
    const [currency, category] = k.split('|');
    return { currency: currency ?? '', category: category ?? '', label: calc.AGEING_LABELS[category as calc.AgeingCategory] ?? '', amount: centsToNumber(v.amount), count: v.count };
  });

  // Reconciliation (internal per-currency identities + global ledger tie-out).
  const checks: ReconCheck[] = [];
  const ledgerCashStart = new Map(rows.ledgerCashStart.map((r) => [r.currency, toCents(r.balance)]));
  const ledgerCashEnd = new Map(rows.ledgerCashEnd.map((r) => [r.currency, toCents(r.balance)]));
  const globalCashMove = new Map(rows.globalCashMovement.map((r) => [r.currency, toCents(r.amount)]));
  for (const c of currencies) {
    // Real cash-movement identity: Δcash == receipts − supplier payments + reversals.
    const cashMove = toCents(c.closing.cash) - toCents(c.opening.cash);
    const cashMoveExpected = toCents(c.period.rentReceived) - toCents(c.period.paymentReversals) - toCents(c.period.supplierPayments) + toCents(c.period.expenseReversals);
    checks.push({ name: 'cash-movement', currency: c.currency, status: cashMove === cashMoveExpected ? 'balanced' : 'difference', difference: centsToNumber(cashMove - cashMoveExpected), references: ['payment_transactions', 'payment_reversals', 'expense_payments'] });
    const identity = centsToNumber(toCents(c.period.rentReceived) - toCents(c.period.paymentReversals) - toCents(c.period.rentAllocated) + toCents(c.period.refunds) - toCents(c.period.unappliedChange));
    checks.push({ name: 'allocations-coverage', currency: c.currency, status: identity === 0 ? 'balanced' : 'difference', difference: identity, references: ['payment_allocations', 'payment_transactions'] });
    const stored = rows.invoices.filter((i) => i.currency === c.currency && issuedDate(i) < end).reduce((s, i) => s + toCents(i.amountOutstanding), 0n);
    const derived = toCents(c.closing.receivables);
    checks.push({ name: 'invoice-outstanding', currency: c.currency, status: stored === derived ? 'balanced' : 'difference', difference: centsToNumber(stored - derived), references: ['invoices', 'payment_allocations'] });
  }
  // Global ledger tie-out per currency.
  const ledgerBal = new Map<string, bigint>();
  for (const l of rows.ledger) ledgerBal.set(`${l.accountCode}|${l.currency}`, toCents(l.balance));
  const gsum = (arr: Array<{ currency: string; amount: string }>, cur: string) => arr.filter((x) => x.currency === cur).reduce((s, x) => s + toCents(x.amount), 0n);
  const allCurrencies = new Set<string>([...currencies.map((c) => c.currency), ...rows.ledger.map((l) => l.currency)]);
  for (const cur of allCurrencies) {
    const cashLedger = ledgerBal.get(`CASH|${cur}`) ?? 0n;
    const cashSource = gsum(rows.global.payments, cur) - gsum(rows.global.paymentReversals, cur) - gsum(rows.global.expensePayments, cur);
    checks.push({ name: 'ledger-cash', currency: cur, status: cashLedger === cashSource ? 'balanced' : 'difference', difference: centsToNumber(cashLedger - cashSource), references: ['journal_entry_lines:CASH'] });
    const apLedger = -(ledgerBal.get(`ACCOUNTS_PAYABLE|${cur}`) ?? 0n); // liability credit balance
    const apSource = gsum(rows.global.approvedExpenses, cur) - gsum(rows.global.expensePayments, cur);
    checks.push({ name: 'ledger-payables', currency: cur, status: apLedger === apSource ? 'balanced' : 'difference', difference: centsToNumber(apLedger - apSource), references: ['journal_entry_lines:ACCOUNTS_PAYABLE'] });
    const cfLedger = -(ledgerBal.get(`CUSTOMER_FUNDS|${cur}`) ?? 0n);
    const cfSource = gsum(rows.global.payments, cur) - gsum(rows.global.paymentReversals, cur) - gsum(rows.global.allocations, cur);
    checks.push({ name: 'ledger-unapplied', currency: cur, status: cfLedger === cfSource ? 'balanced' : 'difference', difference: centsToNumber(cfLedger - cfSource), references: ['journal_entry_lines:CUSTOMER_FUNDS'] });
    // Income: RENTAL_INCOME (credit normal) vs global invoiced (non-void).
    const incomeLedger = -(ledgerBal.get(`RENTAL_INCOME|${cur}`) ?? 0n);
    const incomeSource = gsum(rows.global.invoiced, cur);
    checks.push({ name: 'ledger-income', currency: cur, status: incomeLedger === incomeSource ? 'balanced' : 'difference', difference: centsToNumber(incomeLedger - incomeSource), references: ['journal_entry_lines:RENTAL_INCOME', 'invoices'] });
    // Cash movement: ledger Δcash over period vs source operational cash movement.
    const ledgerMove = (ledgerCashEnd.get(cur) ?? 0n) - (ledgerCashStart.get(cur) ?? 0n);
    const sourceMove = globalCashMove.get(cur) ?? 0n;
    checks.push({ name: 'ledger-cash-movement', currency: cur, status: ledgerMove === sourceMove ? 'balanced' : 'difference', difference: centsToNumber(ledgerMove - sourceMove), references: ['journal_entry_lines:CASH', 'payment_transactions', 'payment_reversals', 'expense_payments'] });
  }
  const hasDiff = checks.some((c) => c.status === 'difference');

  // Transactions (period-filtered, bounded).
  const txns: StatementTransaction[] = [];
  const pname = (id: string) => propertyNames.get(id) ?? id;
  void pname;
  for (const inv of rows.invoices) {
    const issued = (inv.issuedAt ?? inv.createdAt).slice(0, 10);
    if (inPeriod(issued, start, end)) txns.push({ date: issued, reference: inv.invoiceNumber, description: `Invoice ${inv.invoiceNumber}`, propertyId: inv.propertyId, unitId: inv.unitId, party: inv.tenantId, category: 'income', debit: Number(inv.totalAmount), credit: 0, currency: inv.currency, sourceType: 'invoice', sourceId: inv.id });
  }
  for (const p of rows.payments) if (inPeriod(p.paymentDate, start, end)) txns.push({ date: p.paymentDate, reference: p.providerTransactionId ?? p.id, description: `Payment received (${p.provider})`, propertyId: p.propertyId, unitId: null, party: p.tenantId, category: 'cash_in', debit: Number(p.amount), credit: 0, currency: p.currency, sourceType: 'payment', sourceId: p.id });
  for (const r of rows.paymentReversals) if (inPeriod(r.reversedAt, start, end)) txns.push({ date: r.reversedAt, reference: r.reversalReference, description: 'Payment reversal', propertyId: r.propertyId, unitId: null, party: r.tenantId, category: 'cash_out', debit: 0, credit: Number(r.amount), currency: r.currency, sourceType: 'payment_reversal', sourceId: r.id });
  for (const a of rows.allocations) if (inPeriod(a.allocatedAt.slice(0, 10), start, end)) txns.push({ date: a.allocatedAt.slice(0, 10), reference: a.id, description: 'Allocation to invoice', propertyId: a.propertyId, unitId: null, party: null, category: 'allocation', debit: Number(a.amountAllocated), credit: 0, currency: a.currency, sourceType: 'allocation', sourceId: a.id });
  for (const adjustment of rows.utilityAdjustments) {
    if (adjustment.adjustmentType === 'credit' && inPeriod(adjustment.createdAt.slice(0, 10), start, end)) {
      txns.push({
        date: adjustment.createdAt.slice(0, 10),
        reference: adjustment.id,
        description: `Utility credit adjustment ${adjustment.adjustmentId}`,
        propertyId: adjustment.propertyId,
        unitId: adjustment.unitId,
        party: adjustment.tenantId,
        category: 'credit_adjustment',
        debit: 0,
        credit: Number(adjustment.amount),
        currency: adjustment.currency,
        sourceType: 'utility_adjustment',
        sourceId: adjustment.id,
      });
    }
  }
  for (const application of rows.utilityCreditApplications) {
    if (inPeriod(application.appliedAt.slice(0, 10), start, end)) {
      txns.push({
        date: application.appliedAt.slice(0, 10),
        reference: application.id,
        description: 'Utility credit applied to invoice',
        propertyId: application.propertyId,
        unitId: application.unitId,
        party: application.tenantId,
        category: 'credit_application',
        debit: Number(application.amount),
        credit: 0,
        currency: application.currency,
        sourceType: 'utility_credit_application',
        sourceId: application.id,
      });
    }
  }
  for (const r of rows.reversals) if (inPeriod(r.reversedAt.slice(0, 10), start, end)) txns.push({ date: r.reversedAt.slice(0, 10), reference: r.invoiceId, description: 'Allocation reversal', propertyId: r.propertyId, unitId: null, party: null, category: 'reversal', debit: 0, credit: Number(r.amount), currency: r.currency, sourceType: 'allocation_reversal', sourceId: r.invoiceId });
  for (const e of rows.expenses) if (e.status !== 'cancelled' && inPeriod((e.approvedAt ?? e.expenseDate).slice(0, 10), start, end)) txns.push({ date: (e.approvedAt ?? e.expenseDate).slice(0, 10), reference: e.id, description: `Expense: ${e.description}`, propertyId: e.propertyId, unitId: null, party: null, category: 'expense', debit: Number(e.amount), credit: 0, currency: e.currency, sourceType: 'expense', sourceId: e.id });
  for (const ep of rows.expensePayments) if (ep.status === 'completed' && inPeriod(ep.paymentDate, start, end)) txns.push({ date: ep.paymentDate, reference: ep.id, description: 'Supplier payment', propertyId: ep.propertyId, unitId: null, party: null, category: 'cash_out', debit: 0, credit: Number(ep.amount), currency: ep.currency, sourceType: 'expense_payment', sourceId: ep.id });
  txns.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    reference, scope: meta.scope, propertyName: meta.propertyId ? (propertyNames.get(meta.propertyId) ?? null) : null,
    propertyIds: meta.propertyId ? [meta.propertyId] : [...propertyNames.keys()],
    period: { start, endExclusive: end, label: meta.period.label }, generatedAt, generatedBy, status, version,
    currencies, arrears,
    reconciliation: { status: hasDiff ? 'differences' : 'balanced', checks, openExceptions: rows.openExceptions },
    transactions: txns.slice(0, 5000),
  };
}

async function resolveScope(userId: string, meta: StatementMeta): Promise<{ propertyIds: string[]; names: Map<string, string> }> {
  const admin = await isAdmin(userId);
  let ids: string[];
  if (meta.propertyId) {
    if (!(await canManageProperty(userId, meta.propertyId))) throw new ForbiddenError('You do not have access to this property');
    ids = [meta.propertyId];
  } else if (admin) {
    ids = await repo.allPropertyIds();
  } else {
    ids = await repo.authorizedPropertyIds(userId);
  }
  const names = new Map<string, string>();
  if (ids.length) {
    const r = await pool.query<{ id: string; title: string }>(`SELECT id, title FROM properties WHERE id = ANY($1::uuid[])`, [ids]);
    for (const row of r.rows) names.set(row.id, row.title);
  }
  return { propertyIds: ids, names };
}

export async function preview(userId: string, input: { scope: 'property' | 'portfolio'; propertyId?: string | null; preset: PeriodPreset; custom?: { start?: string; end?: string } }): Promise<StatementSnapshot> {
  const period = resolvePeriod(input.preset, input.custom);
  const meta: StatementMeta = { scope: input.scope, propertyId: input.propertyId ?? null, period };
  const { propertyIds, names } = await resolveScope(userId, meta);
  const rows = await loadRows(propertyIds, period.start, period.end);
  return computeSnapshot(meta, rows, names, 'PREVIEW', userId, 0, 'preview', new Date().toISOString());
}

export async function generate(userId: string, input: { scope: 'property' | 'portfolio'; propertyId?: string | null; preset: PeriodPreset; custom?: { start?: string; end?: string }; correctionReason?: string | null }): Promise<{ id: string; reference: string; version: number; status: string; reconciliation: string }> {
  const period = resolvePeriod(input.preset, input.custom);
  const meta: StatementMeta = { scope: input.scope, propertyId: input.propertyId ?? null, period };
  const { propertyIds, names } = await resolveScope(userId, meta);
  const rows = await loadRows(propertyIds, period.start, period.end);
  const scopeKey = `${[...propertyIds].sort().join(',')}|${period.start}|${period.end}`;
  const id = await transaction(async (client) => {
    // Serialize generation for this scope so version assignment + supersede are atomic.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [scopeKey]);
    const version = (await repo.latestVersionForScope(propertyIds, period.start, period.end)) + 1;
    if (version > 1 && !(input.correctionReason && input.correctionReason.trim())) {
      throw new ValidationError('A correction reason is required when reissuing a statement');
    }
    const scopeId = meta.propertyId ? meta.propertyId.slice(0, 8) : 'portfolio';
    const reference = `FS-${period.start.replace(/-/g, '')}-${period.end.replace(/-/g, '')}-${scopeId}-v${version}`;
    const generatedAt = new Date().toISOString();
    const snapshot = computeSnapshot(meta, rows, names, reference, userId, version, 'issued', generatedAt);
    const reconStatus = snapshot.reconciliation.status;
    const currencies = snapshot.currencies.map((c) => ({ ...c }));
    if (version > 1) await repo.supersedeScope(client, propertyIds, period.start, period.end);
    const ins = await repo.insertStatement(client, {
      reference, scope: meta.scope, propertyId: meta.propertyId ?? null, propertyIds,
      organisationId: null, periodStart: period.start, periodEnd: period.end, currencies,
      snapshot, reconciliationStatus: reconStatus, status: 'issued', version,
      supersedesId: null, correctionReason: input.correctionReason ?? null, generatedBy: userId,
    });
    return { ins, version, reference, reconStatus };
  });
  // Audit after commit so the statement row is visible to the FK.
  await repo.logAccess({ statementId: id.ins.id, userId, action: id.version > 1 ? 'reissue' : 'generate', detail: { reference: id.reference, version: id.version } });
  return { id: id.ins.id, reference: id.reference, version: id.version, status: 'issued', reconciliation: id.reconStatus };
}

export async function history(userId: string, filter: { propertyId?: string; status?: string; limit: number; offset: number }) {
  const admin = await isAdmin(userId);
  const authorized = new Set(await repo.authorizedPropertyIds(userId));
  let rows = await repo.listStatements({ propertyId: filter.propertyId, status: filter.status, limit: filter.limit + 1, offset: filter.offset });
  if (!admin) {
    rows = rows.filter((r) => {
      const pid = r.propertyId as string | null;
      const pids = (r.propertyIds as string[] | undefined) ?? [];
      if (pid) return authorized.has(pid);
      return pids.some((x) => authorized.has(x));
    });
  }
  const hasMore = rows.length > filter.limit;
  return { data: rows.slice(0, filter.limit), hasMore };
}

export async function detail(userId: string, id: string) {
  const row = await repo.getStatement(id);
  if (!row) throw new NotFoundError('Statement not found');
  const propertyIds = (row.property_ids as string[]) ?? [];
  const admin = await isAdmin(userId);
  if (!admin) {
    const authorized = new Set(await repo.authorizedPropertyIds(userId));
    const ok = propertyIds.some((p) => authorized.has(p));
    if (!ok) throw new ForbiddenError('You do not have access to this statement');
  }
  await repo.logAccess({ statementId: id, userId, action: 'view' });
  return { id: row.id, reference: row.reference, scope: row.scope, status: row.status, version: row.version, reconciliationStatus: row.reconciliation_status, generatedAt: row.generated_at, snapshot: row.snapshot };
}

export async function reconciliation(userId: string, id: string) {
  const row = await repo.getStatement(id);
  if (!row) throw new NotFoundError('Statement not found');
  const propertyIds = (row.property_ids as string[]) ?? [];
  if (!(await isAdmin(userId))) {
    const authorized = new Set(await repo.authorizedPropertyIds(userId));
    if (!propertyIds.some((p) => authorized.has(p))) throw new ForbiddenError('You do not have access to this statement');
  }
  const snap = row.snapshot as StatementSnapshot;
  return { status: row.reconciliation_status, checks: snap.reconciliation.checks, openExceptions: snap.reconciliation.openExceptions };
}

export async function exportStatement(userId: string, id: string, format: 'pdf' | 'csv') {
  const row = await repo.getStatement(id);
  if (!row) throw new NotFoundError('Statement not found');
  const propertyIds = (row.property_ids as string[]) ?? [];
  if (!(await isAdmin(userId))) {
    const authorized = new Set(await repo.authorizedPropertyIds(userId));
    if (!propertyIds.some((p) => authorized.has(p))) throw new ForbiddenError('You do not have access to this statement');
  }
  const snap = row.snapshot as StatementSnapshot;
  const version = Number(row.version);
  const existing = await repo.getExport(id, version, format);
  let content: string; let mime: string;
  if (existing) {
    content = existing.content as string; mime = existing.mime as string;
  } else {
    if (format === 'pdf') { content = exp.toPdfBase64(snap); mime = 'application/pdf'; }
    else { content = exp.toCsv(snap); mime = 'text/csv'; }
    await repo.insertExport({ statementId: id, version, format, mime, content, createdBy: userId });
  }
  await repo.logAccess({ statementId: id, userId, action: 'export', detail: { format } });
  const filename = `${snap.reference}.${format}`;
  return { content, mime, filename, format };
}

// ---- Dashboard summary ----
export async function dashboard(userId: string, propertyId?: string | null) {
  const period = resolvePeriod('current_month');
  const meta: StatementMeta = { scope: propertyId ? 'property' : 'portfolio', propertyId: propertyId ?? null, period };
  const { propertyIds, names } = await resolveScope(userId, meta);
  const rows = await loadRows(propertyIds, period.start, period.end);
  const snap = computeSnapshot(meta, rows, names, 'DASH', userId, 0, 'preview', new Date().toISOString());
  // Per-property currency summary + top expense categories.
  const byProperty = new Map<string, Map<string, { invoiced: bigint; received: bigint; expenses: bigint }>>();
  const ensureProp = (pid: string, cur: string) => {
    let m = byProperty.get(pid); if (!m) { m = new Map(); byProperty.set(pid, m); }
    let b = m.get(cur); if (!b) { b = { invoiced: 0n, received: 0n, expenses: 0n }; m.set(cur, b); }
    return b;
  };
  for (const inv of rows.invoices) { const d = (inv.issuedAt ?? inv.createdAt); if (inPeriod(d, period.start, period.end)) ensureProp(inv.propertyId, inv.currency).invoiced += toCents(inv.totalAmount); }
  for (const adjustment of rows.utilityAdjustments) {
    if (adjustment.adjustmentType === 'credit' && inPeriod(adjustment.createdAt, period.start, period.end)) {
      ensureProp(adjustment.propertyId, adjustment.currency).invoiced -= toCents(adjustment.amount);
    }
  }
  for (const p of rows.payments) if (inPeriod(p.paymentDate, period.start, period.end)) ensureProp(p.propertyId, p.currency).received += toCents(p.amount);
  for (const e of rows.expenses) if ((e.status === 'approved' || e.status === 'partially_paid' || e.status === 'paid') && inPeriod(e.approvedAt, period.start, period.end)) ensureProp(e.propertyId, e.currency).expenses += toCents(e.amount);
  const propertySummaries = [...byProperty.entries()].map(([pid, m]) => ({ propertyId: pid, propertyName: names.get(pid) ?? pid, byCurrency: [...m.entries()].map(([currency, b]) => ({ currency, invoiced: centsToNumber(b.invoiced), received: centsToNumber(b.received), expensesRecognized: centsToNumber(b.expenses) })) }));
  const catMap = new Map<string, bigint>();
  for (const e of rows.expenses) if ((e.status === 'approved' || e.status === 'partially_paid' || e.status === 'paid') && inPeriod(e.approvedAt, period.start, period.end)) catMap.set(e.category, (catMap.get(e.category) ?? 0n) + toCents(e.amount));
  const topExpenseCategories = [...catMap.entries()].map(([category, amount]) => ({ category, amount: centsToNumber(amount) })).sort((a, b) => b.amount - a.amount).slice(0, 5);
  return {
    period: { start: period.start, endExclusive: period.end, label: period.label },
    totals: snap.currencies.map((c) => ({ currency: c.currency, rentInvoiced: c.period.rentInvoiced, rentReceived: c.period.rentReceived, outstandingRent: c.closing.receivables, expensesRecognized: c.period.expensesRecognized, supplierPayments: c.period.supplierPayments, outstandingPayables: c.closing.payables, unapplied: c.closing.unapplied })),
    arrears: snap.arrears,
    byProperty: propertySummaries,
    topExpenseCategories,
    reconciliation: snap.reconciliation.status,
  };
}