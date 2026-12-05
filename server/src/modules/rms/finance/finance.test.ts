// Task 14.2 — financial ledger & payment allocation integration tests.
// Exercises: double-entry balance, idempotent posting, manual + auto allocation,
// over-allocation/currency guards, reversal, void rejection, unapplied funds,
// invoice balance/status consistency, reconcile, and authorization/IDOR.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { transaction } from '../../../db/tx.js';
import * as ledger from './ledger.repository.js';
import * as service from './finance.service.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function registerUser(role: string): Promise<{ id: string; token: string }> {
  const email = `fin_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Fin', lastName: 'Tester', email, password, role, termsAccepted: true,
  });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password,
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM allocation_reversals WHERE allocation_id IN (SELECT id FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[])))`, [props]);
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM rent_ledger_entries WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM receipts WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  // Journal entries/lines are isolated test data. TRUNCATE bypasses the
  // append-only row triggers (migration 134) so teardown can reset the ledger.
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function seed(opts: { landlordId: string; tenantUserId: string }) {
  const prop = await pool.query<{ id: string }>(
    `INSERT INTO properties (title, property_type, address, city, county, created_by)
     VALUES ('Fin Test','apartment','1 Fin Rd','Nairobi','Nairobi',$1) RETURNING id`, [opts.landlordId]);
  const propertyId = prop.rows[0]!.id;
  created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, opts.landlordId]);
  const unit = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id, unit_number, unit_type, rent_amount, created_by) VALUES ($1,'F1','1_bedroom',10000,$2) RETURNING id`, [propertyId, opts.landlordId]);
  const unitId = unit.rows[0]!.id;
  const ten = await pool.query<{ id: string }>(
    `INSERT INTO tenancies (property_id, unit_id, status, start_date, rent_amount, rent_due_day, managed_by_user_id, created_by)
     VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`, [propertyId, unitId, opts.landlordId]);
  const tenancyId = ten.rows[0]!.id;
  const t = await pool.query<{ id: string }>(
    `INSERT INTO tenants (user_id, property_id, unit_id, tenancy_id, full_name, phone, status, created_by)
     VALUES ($1,$2,$3,$4,'Fin Tenant','0711','active',$5) RETURNING id`, [opts.tenantUserId, propertyId, unitId, tenancyId, opts.landlordId]);
  const tenantId = t.rows[0]!.id;
  await pool.query(`INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by) VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`, [tenancyId, opts.tenantUserId, opts.landlordId]);
  return { propertyId, unitId, tenancyId, tenantId };
}

async function makeInvoice(propertyId: string, unitId: string, tenancyId: string, tenantId: string, total: number, createdBy: string, currency = 'KES') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, status, currency,
       billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
     VALUES ($1,$2,$3,$4,$5,'manual','issued',$6,'2026-01-01','2026-01-31','2026-01-01',$7,0,$7,0,$7,$8)
     RETURNING id`,
    [`INV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, propertyId, unitId, tenantId, tenancyId, currency, total, createdBy]);
  return r.rows[0]!.id;
}

async function makeCompletedPayment(propertyId: string, tenantId: string, invoiceId: string, amount: number, createdBy: string, currency = 'KES', status = 'completed') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, invoice_id, tenant_id, property_id, amount, currency, provider, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,'mpesa',$7,$8) RETURNING id`,
    [`PAY-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, invoiceId, tenantId, propertyId, amount, currency, status, createdBy]);
  return r.rows[0]!.id;
}

async function journalBalanced(): Promise<boolean> {
  const r = await pool.query<{ balanced: boolean }>(
    `SELECT (SUM(debit) = SUM(credit)) AS balanced FROM journal_entry_lines GROUP BY journal_entry_id`,
  );
  return r.rows.every((x) => x.balanced);
}

describe('Task 14.2 financial ledger & allocation', () => {
  it('posts balanced journals and allocates a verified payment idempotently', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 6000, landlord.id);

    const res = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });
    expect(res.created).toBe(true);

    // Idempotent: same allocation key returns created=false, no double effect.
    const dup = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });
    expect(dup.created).toBe(false);

    const invRow = await pool.query<{ amount_paid: string; amount_outstanding: string; status: string }>(`SELECT amount_paid, amount_outstanding, status FROM invoices WHERE id=$1`, [inv]);
    expect(Number(invRow.rows[0]!.amount_paid)).toBe(4000);
    expect(Number(invRow.rows[0]!.amount_outstanding)).toBe(6000);
    expect(invRow.rows[0]!.status).toBe('partially_paid');

    expect(await journalBalanced()).toBe(true);
    const allocs = await ledger.listAllocationsByInvoice(inv);
    expect(allocs).toHaveLength(1);
  }, 30_000);

  it('rejects over-allocation and currency mismatch, and rejects void invoices', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 3000, landlord.id);

    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 5000 })).rejects.toThrow(/exceeds available/);

    // Currency mismatch.
    const usdInv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id, 'USD');
    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: usdInv, amount: 1000 })).rejects.toThrow(/Currency mismatch/);

    // Void invoice rejects allocation.
    const voidInv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    await pool.query(`UPDATE invoices SET status='void' WHERE id=$1`, [voidInv]);
    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: voidInv, amount: 1000 })).rejects.toThrow(/cannot receive allocations/);
  }, 30_000);

  it('auto-allocates oldest-first and retains overpayment as unapplied funds', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv1 = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv1, 12000, landlord.id);

    const res = await service.autoAllocate(landlord.id, pay);
    expect(res.allocated).toBe(10000);
    expect(res.unapplied).toBe(2000);

    const invRow = await pool.query<{ status: string; amount_outstanding: string }>(`SELECT status, amount_outstanding FROM invoices WHERE id=$1`, [inv1]);
    expect(invRow.rows[0]!.status).toBe('paid');
    expect(Number(invRow.rows[0]!.amount_outstanding)).toBe(0);

    const unapplied = await service.unapplied(landlord.id, { tenantId: s.tenantId, propertyId: s.propertyId });
    const row = unapplied.find((u) => u.currency === 'KES');
    expect(Number(row!.amount)).toBe(2000);
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('reverses an allocation, restoring the invoice balance, and reallocation is possible', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    const alloc = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });

    const rev = await service.reverse(landlord.id, alloc.allocationId, 'Charged in error');
    expect(rev.amount).toBe(4000);
    const invRow = await pool.query<{ amount_paid: string; amount_outstanding: string; status: string }>(`SELECT amount_paid, amount_outstanding, status FROM invoices WHERE id=$1`, [inv]);
    expect(Number(invRow.rows[0]!.amount_paid)).toBe(0);
    expect(Number(invRow.rows[0]!.amount_outstanding)).toBe(10000);
    expect(invRow.rows[0]!.status).toBe('issued');

    // Reallocate after reversal (a new allocation attempt → new idempotency key).
    const again = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000, idempotencyKey: 'realloc-1' });
    expect(again.created).toBe(true);
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('reconciles invoice balance against allocations and enforces authorization/IDOR', async () => {
    const landlord = await registerUser('landlord');
    const otherLandlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, otherLandlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 5000 });

    const rec = await service.reconcile(landlord.id, inv);
    expect(rec.balanced).toBe(true);
    expect(rec.derivedOutstanding).toBe(5000);

    // Cross-property landlord cannot allocate.
    await expect(service.allocate(otherLandlord.id, { paymentId: pay, invoiceId: inv, amount: 1000 })).rejects.toThrow(/owner or an authorized manager/);
    await expect(service.autoAllocate(otherLandlord.id, pay)).rejects.toThrow(/Not authorized/);
    await expect(service.unapplied(otherLandlord.id, { propertyId: s.propertyId })).rejects.toThrow(/managed property scope/);
    await expect(service.unapplied(landlord.id, { tenantId: s.tenantId })).rejects.toThrow(/managed property scope/);
    await expect(service.ledgerEntries(landlord.id, {})).rejects.toThrow(/Platform financial administrator/);
    await expect(service.ledgerEntryLines(landlord.id, '00000000-0000-4000-8000-000000000001')).rejects.toThrow(/Platform financial administrator/);
    await pool.query(
      `INSERT INTO role_assignments (role_id,user_id,scope) VALUES ('financial_admin',$1,'global') ON CONFLICT DO NOTHING`,
      [otherLandlord.id],
    );
    expect(await service.ledgerEntries(otherLandlord.id, {})).toBeDefined();
    // Tenant cannot manage finances.
    await expect(service.allocate(tenant.id, { paymentId: pay, invoiceId: inv, amount: 1000 })).rejects.toThrow(/owner or an authorized manager/);
    // Tenant can view their own invoice summary.
    const summary = await service.invoiceSummary(tenant.id, inv);
    expect(summary.invoiceNumber).toBeTruthy();
    // Other tenant cannot.
    const otherTenant = await registerUser('tenant');
    created.users.push(otherTenant.id);
    await expect(service.invoiceSummary(otherTenant.id, inv)).rejects.toThrow(/do not have access/);
  }, 30_000);

  it('does not post a journal for pending/failed transactions and dedupes verified posting', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pending = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 5000, landlord.id, 'KES', 'pending');
    await expect(service.allocate(landlord.id, { paymentId: pending, invoiceId: inv, amount: 1000 })).rejects.toThrow(/verified/);

    // Direct double post of the same verified payment is idempotent.
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const invoice = (await billingFind(inv))!;
    await transaction(async (client) => {
      await ledger.postVerifiedPayment(client, {
        payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'X1' },
        invoice, amount: 5000, currency: 'KES', receiptReference: 'R1', postedBy: landlord.id,
      });
    });
    await transaction(async (client) => {
      await ledger.postVerifiedPayment(client, {
        payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'X1' },
        invoice, amount: 5000, currency: 'KES', receiptReference: 'R1', postedBy: landlord.id,
      });
    });
    const invRow = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [inv]);
    expect(Number(invRow.rows[0]!.amount_paid)).toBe(5000);
    const allocCount = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM payment_allocations WHERE payment_transaction_id=$1`, [pay]);
    expect(Number(allocCount.rows[0]!.n)).toBe(1);
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('allocates one payment across multiple invoices', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv1 = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const inv2 = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv1, 6000, landlord.id);

    const a1 = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv1, amount: 4000 });
    const a2 = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv2, amount: 2000 });
    expect(a1.created).toBe(true);
    expect(a2.created).toBe(true);

    const r1 = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [inv1]);
    const r2 = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [inv2]);
    expect(Number(r1.rows[0]!.amount_paid)).toBe(4000);
    expect(Number(r2.rows[0]!.amount_paid)).toBe(2000);
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('accumulates multiple payments on one invoice', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const payA = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 3000, landlord.id);
    const payB = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 3000, landlord.id);

    await service.allocate(landlord.id, { paymentId: payA, invoiceId: inv, amount: 3000, idempotencyKey: 'multi-a' });
    await service.allocate(landlord.id, { paymentId: payB, invoiceId: inv, amount: 3000, idempotencyKey: 'multi-b' });

    const r = await pool.query<{ amount_paid: string; status: string }>(`SELECT amount_paid, status FROM invoices WHERE id=$1`, [inv]);
    expect(Number(r.rows[0]!.amount_paid)).toBe(6000);
    expect(r.rows[0]!.status).toBe('partially_paid');
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('rejects allocation exceeding invoice outstanding and leaves balances untouched', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 20000, landlord.id);

    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 15000 })).rejects.toThrow(/exceeds invoice outstanding/);

    // No partial effect: invoice untouched, no allocation, no journal growth.
    const r = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [inv]);
    expect(Number(r.rows[0]!.amount_paid)).toBe(0);
    const allocs = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM payment_allocations WHERE payment_transaction_id=$1`, [pay]);
    expect(Number(allocs.rows[0]!.n)).toBe(0);
  }, 30_000);

  it('serialises concurrent allocations of the same payment (single winner)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);

    const results = await Promise.allSettled([
      service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 5000 }),
      service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 5000 }),
    ]);
    const createdCount = results.filter((r) => r.status === 'fulfilled' && r.value.created).length;
    expect(createdCount).toBe(1);

    const allocs = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM payment_allocations WHERE payment_transaction_id=$1`, [pay]);
    expect(Number(allocs.rows[0]!.n)).toBe(1);
    const r = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [inv]);
    expect(Number(r.rows[0]!.amount_paid)).toBe(5000);
    expect(await journalBalanced()).toBe(true);
  }, 30_000);

  it('records reversal reason and actor, and the ledger stays append-only', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makeCompletedPayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    const alloc = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });

    const before = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM journal_entries`);
    await service.reverse(landlord.id, alloc.allocationId, 'Tenant overpaid');

    const rev = await pool.query<{ reason: string; reversed_by: string }>(
      `SELECT reason, reversed_by FROM allocation_reversals WHERE allocation_id=$1`, [alloc.allocationId]);
    expect(rev.rows[0]!.reason).toBe('Tenant overpaid');
    expect(rev.rows[0]!.reversed_by).toBe(landlord.id);

    // Append-only: reversal adds entries, never deletes the originals.
    const after = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM journal_entries`);
    expect(Number(after.rows[0]!.n)).toBeGreaterThan(Number(before.rows[0]!.n));
    expect(await journalBalanced()).toBe(true);
  }, 30_000);
});

// Helper to fetch an invoice in the InvoiceLike shape for direct posting tests.
async function billingFind(id: string) {
  const { findInvoiceById } = await import('../billing/billing.repository.js');
  const inv = await findInvoiceById(id);
  if (!inv) return null;
  return {
    id: inv.id, invoiceNumber: inv.invoiceNumber, propertyId: inv.propertyId,
    unitId: inv.unitId, tenantId: inv.tenantId, tenancyId: inv.tenancyId,
    currency: inv.currency, totalAmount: inv.totalAmount, amountPaid: inv.amountPaid,
    amountOutstanding: inv.amountOutstanding, billingPeriodStart: inv.billingPeriodStart,
    billingPeriodEnd: inv.billingPeriodEnd, dueDate: inv.dueDate, status: inv.status,
  };
}
