// Task 14.7.3 — meter readings, consumption, rollover, replacement, corrections, anomalies (real DB + HTTP).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';
import * as ledger from '../finance/ledger.repository.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const UT = '/api/v1/rms/utilities';

const created = { users: [] as string[], properties: [] as string[], providers: [] as string[], tariffs: [] as string[] };
afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    const posted = await pool.query<{ propertyId: string }>(
      `SELECT DISTINCT property_id AS "propertyId"
         FROM utility_billing_runs WHERE property_id = ANY($1::uuid[]) AND status='posted'`,
      [props],
    );
    const retainedProps = posted.rows.map((r) => r.propertyId);
    const retainedSet = new Set(retainedProps);
    const cleanupProps = props.filter((id) => !retainedSet.has(id));
    if (cleanupProps.length) {
      const runs = await pool.query<{ id: string }>(
        `SELECT id FROM utility_billing_runs WHERE property_id = ANY($1::uuid[])`, [cleanupProps],
      );
      const runIds = runs.rows.map((r) => r.id);
      if (runIds.length) {
        await pool.query(`DELETE FROM utility_billing_allocations WHERE billing_run_id = ANY($1::uuid[])`, [runIds]);
        await pool.query(`DELETE FROM utility_billing_runs WHERE id = ANY($1::uuid[])`, [runIds]);
      }
      await pool.query(`DELETE FROM rent_ledger_entries WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]) AND source='utility')`, [cleanupProps]);
      await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]) AND source='utility')`, [cleanupProps]);
      await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[]) AND source='utility'`, [cleanupProps]);
      await pool.query(`DELETE FROM meter_reading_anomalies WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM meter_reading_corrections WHERE original_reading_id IN (SELECT id FROM meter_readings WHERE property_id = ANY($1::uuid[]))`, [cleanupProps]);
      await pool.query(`DELETE FROM meter_consumption_periods WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM meter_readings WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM utility_meters WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM tenancy_history WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [cleanupProps]);
      await pool.query(`DELETE FROM tenancy_participant_history WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [cleanupProps]);
      await pool.query(`DELETE FROM unit_occupancy_history WHERE unit_id IN (SELECT id FROM units WHERE property_id = ANY($1::uuid[]))`, [cleanupProps]);
      await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [cleanupProps]);
      await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [cleanupProps]);
      await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [cleanupProps]);
    }

    const retainedUsers = retainedProps.length
      ? await pool.query<{ id: string }>(
        `SELECT created_by AS id FROM properties WHERE id = ANY($1::uuid[])
         UNION SELECT user_id AS id FROM tenants WHERE property_id = ANY($1::uuid[])
         UNION SELECT tp.user_id AS id FROM tenancy_participants tp
                JOIN tenancies t ON t.id = tp.tenancy_id WHERE t.property_id = ANY($1::uuid[])
         UNION SELECT created_by AS id FROM utility_tariffs
                WHERE id IN (SELECT tariff_id FROM utility_billing_runs WHERE property_id = ANY($1::uuid[]) AND status='posted')
         UNION SELECT created_by AS id FROM utility_providers
                WHERE id IN (SELECT provider_id FROM utility_tariffs
                              WHERE id IN (SELECT tariff_id FROM utility_billing_runs WHERE property_id = ANY($1::uuid[]) AND status='posted'))`,
        [retainedProps],
      )
      : { rows: [] as { id: string }[] };
    const retainedUserSet = new Set(retainedUsers.rows.map((r) => r.id));
    const retainedTariffs = retainedProps.length
      ? await pool.query<{ id: string }>(
        `SELECT DISTINCT tariff_id AS id FROM utility_billing_runs
          WHERE property_id = ANY($1::uuid[]) AND status='posted' AND tariff_id IS NOT NULL`,
        [retainedProps],
      )
      : { rows: [] as { id: string }[] };
    const retainedTariffSet = new Set(retainedTariffs.rows.map((r) => r.id));
    for (const id of created.tariffs) {
      if (!retainedTariffSet.has(id)) await pool.query(`DELETE FROM utility_tariffs WHERE id=$1`, [id]);
    }
    const retainedProviders = retainedTariffSet.size
      ? await pool.query<{ id: string }>(
        `SELECT DISTINCT provider_id AS id FROM utility_tariffs WHERE id = ANY($1::uuid[])`,
        [[...retainedTariffSet]],
      )
      : { rows: [] as { id: string }[] };
    const retainedProviderSet = new Set(retainedProviders.rows.map((r) => r.id));
    for (const id of created.providers) {
      if (!retainedProviderSet.has(id)) await pool.query(`DELETE FROM utility_providers WHERE id=$1`, [id]);
    }
    for (const u of created.users) {
      if (!retainedUserSet.has(u)) {
        await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]);
        await pool.query(`DELETE FROM users WHERE id=$1`, [u]);
      }
    }
  }
});

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `r3_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'R3', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
async function seedProperty(ownerId: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL,'R3 Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$1) RETURNING id`, [ownerId]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}
async function makeActiveMeter(token: string, propertyId: string, ref: string, precision = 3): Promise<string> {
  const m = await request(app).post(`${UT}/meters`).set(auth(token)).send({ meterReference: ref, meterNumber: ref, utilityType: 'water', propertyId, precision, unitOfMeasure: 'm3', activationDate: '2026-10-01' });
  expect(m.status, JSON.stringify(m.body)).toBe(201);
  const id = m.body.data.id as string;
  await request(app).post(`${UT}/meters/${id}/lifecycle`).set(auth(token)).send({ action: 'activate' });
  return id;
}

async function seedUtilityBilling(
  owner: { id: string; token: string },
  propertyId: string,
  suffix: string,
  rate = 2,
  tenantUserId = owner.id,
  responsibilityArrangement = 'landlord_recharge',
) {
  const unit = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id,unit_number,unit_type,bedrooms,bathrooms,area_sqm,rent_amount,deposit_amount,status,created_by)
     VALUES ($1,$2,'1_bedroom',1,1,50,10000,10000,'occupied',$3) RETURNING id`,
    [propertyId, `UB-${suffix}`, owner.id],
  );
  const unitId = unit.rows[0]!.id;
  const tenancy = await pool.query<{ id: string }>(
    `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,deposit_amount,created_by)
     VALUES ($1,$2,'active','2026-10-01',10000,0,$3) RETURNING id`,
    [propertyId, unitId, owner.id],
  );
  const tenant = await pool.query<{ id: string }>(
    `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
     VALUES ($1,$2,$3,$4,'Utility Billing Tenant','0700000000','active',$5) RETURNING id`,
    [tenantUserId, propertyId, unitId, tenancy.rows[0]!.id, owner.id],
  );
  await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id,user_id,role,is_primary,status,added_by)
     VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`,
    [tenancy.rows[0]!.id, tenantUserId, owner.id],
  );

  const config = await request(app).post(`${UT}/configurations`).set(auth(owner.token)).send({
    propertyId,
    utilityType: 'water',
    responsibilityArrangement,
    effectiveStart: '2026-01-01',
    vacantUnitPolicy: 'owner',
    tenancyDayProration: true,
    paymentTermsDays: 7,
    ...(responsibilityArrangement === 'shared_allocated' ? { sharedAcrossUnits: true } : {}),
  });
  expect(config.status, JSON.stringify(config.body)).toBe(201);

  const provider = await request(app).post(`${UT}/providers`).set(auth(owner.token)).send({
    code: `ub-${suffix}`,
    name: `Utility Provider ${suffix}`,
    utilityType: 'water',
  });
  expect(provider.status, JSON.stringify(provider.body)).toBe(201);
  const providerId = provider.body.data.id as string;
  created.providers.push(providerId);
  const tariff = await request(app).post(`${UT}/tariffs`).set(auth(owner.token)).send({
    providerId,
    utilityType: 'water',
    name: `Water tariff ${suffix}`,
    currency: 'KES',
    fixedCharge: 0,
    ratePerUnit: rate,
    unitOfMeasure: 'm3',
    effectiveStart: '2026-01-01',
    tierCalculationMethod: 'progressive',
    fixedChargeFrequency: 'monthly',
  });
  expect(tariff.status, JSON.stringify(tariff.body)).toBe(201);
  created.tariffs.push(tariff.body.data.id as string);
  const meterId = await makeActiveMeter(owner.token, propertyId, `UB-${suffix}`);
  await pool.query(
    `UPDATE utility_meters SET provider_id=$2,unit_id=$3 WHERE id=$1`,
    [meterId, providerId, unitId],
  );
  return { unitId, tenancyId: tenancy.rows[0]!.id, tenantId: tenant.rows[0]!.id, meterId, providerId };
}

async function seedApprovedUtilityExpense(
  owner: { id: string; token: string },
  propertyId: string,
  providerId: string,
  meterId: string,
  amount: number,
  suffix: string,
  existingProviderAccountId?: string,
) {
  const supplier = await pool.query<{ id: string }>(
    `INSERT INTO expense_suppliers (name, created_by) VALUES ($1,$2) RETURNING id`,
    [`Utility Supplier ${suffix}`, owner.id],
  );
  const accountId = existingProviderAccountId ?? (await pool.query<{ id: string }>(
    `INSERT INTO utility_provider_accounts
       (provider_id,property_id,utility_type,account_reference_encrypted,account_reference_masked,
        status,effective_start,created_by)
     VALUES ($1,$2,'water','test-encrypted-reference','****1234','active','2026-01-01',$3)
     RETURNING id`,
    [providerId, propertyId, owner.id],
  )).rows[0]!.id;
  await pool.query(
    `UPDATE utility_meters SET provider_account_id=$2 WHERE id=$1`,
    [meterId, accountId],
  );
  const document = await pool.query<{ id: string }>(
    `INSERT INTO property_documents
       (property_id,title,category,visibility,file_path,file_name,file_size,mime_type,file_hash,uploaded_by)
     VALUES ($1,$2::text,'utility_bill','owner','private/test.pdf','test.pdf',10,'application/pdf',
             md5($2),$3)
     RETURNING id`,
    [propertyId, `Bill ${suffix}`, owner.id],
  );
  const expense = await pool.query<{ id: string }>(
    `INSERT INTO property_expenses
       (property_id,category,description,amount,currency,expense_date,status,supplier_id,
        utility_provider_id,reference_number,attachment_document_id,created_by,approved_by,approved_at)
     VALUES ($1,'utilities',$2,$3,'KES','2026-11-08','approved',$4,$5,$6,$7,$8,$8,NOW())
     RETURNING id`,
    [propertyId, `Utility expense ${suffix}`, amount, supplier.rows[0]!.id, providerId, `INV-${suffix}`, document.rows[0]!.id, owner.id],
  );
  await transaction((client) => ledger.postJournal(client, {
    sourceType: 'expense',
    sourceEventId: `expense:${expense.rows[0]!.id}`,
    currency: 'KES',
    description: `Approved utility expense ${suffix}`,
    postedBy: owner.id,
    lines: [
      { account: 'EXPENSES', debit: amount },
      { account: 'ACCOUNTS_PAYABLE', credit: amount },
    ],
  }));
  return { expenseId: expense.rows[0]!.id, providerAccountId: accountId };
}

describe('14.7.3 — submit & verify readings', () => {
  it('submits, verifies, computes decimal-safe consumption; validates precision and duplicates', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M1');

    const r1 = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z' });
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    expect(r1.body.data.status).toBe('submitted');
    const verifiedR1 = await request(app).post(`${UT}/readings/${r1.body.data.id}/verify`).set(auth(owner.token));
    expect(verifiedR1.body.data.status).toBe('verified');
    expect(verifiedR1.body.data.verifiedBy).toBe(owner.id);
    expect(verifiedR1.body.data.verifiedAt).toBeTruthy();

    const r2 = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '130.500', readingAt: '2026-11-08T08:00:00.000Z' });
    expect(r2.status).toBe(201);
    await request(app).post(`${UT}/readings/${r2.body.data.id}/verify`).set(auth(owner.token));

    const readings = await request(app).get(`${UT}/readings?propertyId=${propertyId}`).set(auth(owner.token));
    expect(readings.status).toBe(200);
    expect(readings.body.data.some((r: { id: string }) => r.id === r1.body.data.id)).toBe(true);
    expect((await request(app).get(`${UT}/readings?propertyId=${propertyId}`).set(auth(other.token))).status).toBe(403);
    const pending = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '131.000', readingAt: '2026-11-09T08:00:00.000Z' });
    expect(pending.status).toBe(201);
    const rejected = await request(app).post(`${UT}/readings/${pending.body.data.id}/reject`).set(auth(owner.token)).send({ reason: 'Meter photo was unreadable' });
    expect(rejected.status, JSON.stringify(rejected.body)).toBe(200);
    expect(rejected.body.data.status).toBe('rejected');
    const pending2 = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '132.000', readingAt: '2026-11-10T08:00:00.000Z' });
    expect(pending2.status).toBe(201);
    expect((await request(app).post(`${UT}/readings/${pending2.body.data.id}/reject`).set(auth(other.token)).send({ reason: 'denied' })).status).toBe(403);

    // Consumption = 30.500 (decimal-safe, no float drift).
    const cons = await request(app).get(`${UT}/meters/${meterId}/consumption`).set(auth(owner.token));
    expect(cons.body.data.periods.length).toBe(2);
    expect(cons.body.data.periods[1].consumptionValue).toBe('30.500');
    expect(cons.body.data.periods[1].method).toBe('normal');

    // Precision violation rejected.
    const bad = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '130.5000', readingAt: '2026-11-09T08:00:00.000Z' });
    expect(bad.status).toBe(400);
    // Duplicate timestamp rejected.
    const dup = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '140.000', readingAt: '2026-11-08T08:00:00.000Z' });
    expect(dup.status).toBe(409);
  });
});

describe('14.7.3 — rollover', () => {
  it('computes rollover consumption without double counting', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M2');
    await pool.query(`UPDATE utility_meters SET rollover_enabled=TRUE, max_register_value=1000 WHERE id=$1`, [meterId]);

    const a = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '995.000', readingAt: '2026-11-01T08:00:00.000Z' });
    await request(app).post(`${UT}/readings/${a.body.data.id}/verify`).set(auth(owner.token));
    const b = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '5.000', readingAt: '2026-11-08T08:00:00.000Z' });
    expect(b.status).toBe(201);
    await request(app).post(`${UT}/readings/${b.body.data.id}/verify`).set(auth(owner.token));

    const cons = await request(app).get(`${UT}/meters/${meterId}/consumption`).set(auth(owner.token));
    expect(cons.body.data.periods[1].method).toBe('rollover');
    expect(cons.body.data.periods[1].rolloverCount).toBe(1);
    expect(cons.body.data.periods[1].consumptionValue).toBe('10.000');
  });
});

describe('14.7.3 — replacement continuity', () => {
  it('continues consumption across a meter replacement without resetting to zero', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const oldId = await makeActiveMeter(owner.token, propertyId, 'R3-OLD');
    const a = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId: oldId, readingValue: '500.000', readingAt: '2026-11-01T08:00:00.000Z' });
    await request(app).post(`${UT}/readings/${a.body.data.id}/verify`).set(auth(owner.token));

    const newMeter = await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ meterReference: 'R3-NEW', meterNumber: 'R3-NEW', utilityType: 'water', propertyId, precision: 3, unitOfMeasure: 'm3', activationDate: '2026-10-01' });
    const newId = newMeter.body.data.id as string;
    await request(app).post(`${UT}/meters/${oldId}/lifecycle`).set(auth(owner.token)).send({ action: 'replace', replacementMeterId: newId });
    await request(app).post(`${UT}/meters/${newId}/lifecycle`).set(auth(owner.token)).send({ action: 'activate' });

    const b = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId: newId, readingValue: '520.000', readingAt: '2026-11-08T08:00:00.000Z' });
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    await request(app).post(`${UT}/readings/${b.body.data.id}/verify`).set(auth(owner.token));

    const cons = await request(app).get(`${UT}/meters/${newId}/consumption`).set(auth(owner.token));
    expect(cons.body.data.periods.length).toBe(1);
    expect(cons.body.data.periods[0].consumptionValue).toBe('20.000');
    expect(cons.body.data.periods[0].previousReadingId).toBe(a.body.data.id);
  });
});

describe('14.7.3 — corrections preserve originals', () => {
  it('supersedes the original, keeps it, and records a correction; blocks double correction', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M3');
    const r = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '200.000', readingAt: '2026-11-01T08:00:00.000Z' });
    await request(app).post(`${UT}/readings/${r.body.data.id}/verify`).set(auth(owner.token));
    const originalId = r.body.data.id as string;

    const corr = await request(app).post(`${UT}/readings/${originalId}/correct`).set(auth(owner.token)).send({ readingValue: '210.000', reason: 'Misread digit' });
    expect(corr.status, JSON.stringify(corr.body)).toBe(201);
    expect(corr.body.data.supersedesId).toBe(originalId);
    expect(corr.body.data.status).toBe('submitted');

    // Original preserved but superseded.
    const orig = await request(app).get(`${UT}/readings/${originalId}`).set(auth(owner.token));
    expect(orig.body.data.status).toBe('superseded');
    expect(orig.body.data.readingValue).toBe('200.000000');
    expect(orig.body.data.supersededById).toBe(corr.body.data.id);
    // Correction audit row exists.
    const c = await pool.query(`SELECT 1 FROM meter_reading_corrections WHERE original_reading_id=$1`, [originalId]);
    expect(c.rowCount).toBe(1);
    // Double correction rejected.
    expect((await request(app).post(`${UT}/readings/${originalId}/correct`).set(auth(owner.token)).send({ readingValue: '220.000', reason: 'again' })).status).toBe(409);
  });
});

describe('14.7.3 — estimates & anomalies', () => {
  it('requires a reason for estimates and flags estimated readings', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M4');
    const noReason = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '10.000', readingAt: '2026-11-01T08:00:00.000Z', classification: 'estimated' });
    expect(noReason.status).toBe(400);
    const est = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '10.000', readingAt: '2026-11-01T08:00:00.000Z', classification: 'estimated', estimateMethod: 'previous', estimateReason: 'Meter inaccessible' });
    expect(est.status, JSON.stringify(est.body)).toBe(201);
    expect(est.body.data.classification).toBe('estimated');
    const anomalies = await request(app).get(`${UT}/anomalies?meterId=${meterId}`).set(auth(owner.token));
    expect(anomalies.body.data.some((a: any) => a.flagType === 'estimated_reading')).toBe(true);
  });

  it('flags a consumption decrease and supports review resolution', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M5');
    const a = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '300.000', readingAt: '2026-11-01T08:00:00.000Z' });
    await request(app).post(`${UT}/readings/${a.body.data.id}/verify`).set(auth(owner.token));
    const b = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({ meterId, readingValue: '250.000', readingAt: '2026-11-08T08:00:00.000Z' });
    expect(b.status).toBe(201);
    const anomalies = await request(app).get(`${UT}/anomalies?meterId=${meterId}&reviewStatus=open`).set(auth(owner.token));
    const dec = anomalies.body.data.find((x: any) => x.flagType === 'consumption_decrease');
    expect(dec).toBeTruthy();
    const resolved = await request(app).post(`${UT}/anomalies/${dec.id}/resolve`).set(auth(owner.token)).send({ reviewStatus: 'resolved', reason: 'Confirmed meter reset' });
    expect(resolved.body.data.reviewStatus).toBe('resolved');
  });
});

describe('14.7.3 — authorization', () => {
  it('lets a caretaker submit but forbids verification; blocks cross-property reads', async () => {
    const owner = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const meterId = await makeActiveMeter(owner.token, propertyId, 'R3-M6');
    await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,'caretaker',$2,'active',$3)`, [propertyId, caretaker.id, owner.id]);

    const sub = await request(app).post(`${UT}/readings`).set(auth(caretaker.token)).send({ meterId, readingValue: '50.000', readingAt: '2026-11-01T08:00:00.000Z' });
    expect(sub.status, JSON.stringify(sub.body)).toBe(201);
    // Caretaker cannot verify.
    expect((await request(app).post(`${UT}/readings/${sub.body.data.id}/verify`).set(auth(caretaker.token))).status).toBe(403);
    // Other landlord cannot read.
    expect((await request(app).get(`${UT}/meters/${meterId}/consumption`).set(auth(other.token))).status).toBe(403);
  });
});

describe('14.7.4 — utility charges', () => {
  it('holds tenant recovery until an approved supplier expense can be linked', async () => {
    const owner = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const otherOwner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(owner, propertyId, `bill-${Date.now()}`, 2, tenantUser.id);
    const first = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    await request(app).post(`${UT}/readings/${first.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    expect(current.status, JSON.stringify(current.body)).toBe(201);
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));

    const denied = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(otherOwner.token));
    expect(denied.status).toBe(403);

    const firstBill = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(firstBill.status, JSON.stringify(firstBill.body)).toBe(200);
    expect(firstBill.body.data.status).toBe('held');
    expect(firstBill.body.data.reason).toContain('supplier expense');
    const duplicateBills = await Promise.all([
      request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token)),
      request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token)),
    ]);
    for (const duplicate of duplicateBills) {
      expect(duplicate.status, JSON.stringify(duplicate.body)).toBe(200);
      expect(duplicate.body.data.billingRunId).toBe(firstBill.body.data.billingRunId);
      expect(duplicate.body.data.status).toBe('held');
    }

    const run = await pool.query<{
      total_charge: string;
      owner_charge: string;
      calculation_snapshot: { tenantRecoveryPreview?: string; allocationsPreview?: Array<{ tenantId: string; amount: string; ownerLiability: boolean }> };
    }>(
      `SELECT total_charge::text, owner_charge::text, calculation_snapshot
         FROM utility_billing_runs WHERE id=$1`,
      [firstBill.body.data.billingRunId],
    );
    expect(run.rows[0]!.total_charge).toBe('20.00');
    expect(run.rows[0]!.owner_charge).toBe('0.00');
    expect(run.rows[0]!.calculation_snapshot.tenantRecoveryPreview).toBe('20.00');
    expect(run.rows[0]!.calculation_snapshot.allocationsPreview).toEqual([
      expect.objectContaining({ tenantId: setup.tenantId, amount: '20.00', ownerLiability: false }),
    ]);
    const financialRecords = await pool.query<{ invoices: string; allocations: string; journals: string }>(
      `SELECT
         (SELECT COUNT(*) FROM invoices WHERE property_id=$1 AND source='utility')::text AS invoices,
         (SELECT COUNT(*) FROM utility_billing_allocations WHERE billing_run_id=$2)::text AS allocations,
         (SELECT COUNT(*) FROM journal_entries WHERE source_type='invoice' AND source_event_id LIKE $3)::text AS journals`,
      [propertyId, firstBill.body.data.billingRunId, `utility:${firstBill.body.data.billingRunId}:%`],
    );
    expect(financialRecords.rows[0]).toEqual({ invoices: '0', allocations: '0', journals: '0' });
  });

  it('posts only after an evidenced approved supplier bill is fully linked and reconciles owner cost', async () => {
    const owner = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const otherOwner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(owner, propertyId, `supplier-post-${Date.now()}`, 2, tenantUser.id);
    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
    const held = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(held.body.data.status).toBe('held');

    const bill = await seedApprovedUtilityExpense(owner, propertyId, setup.providerId, setup.meterId, 25, `post-${Date.now()}`);
    const forbidden = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
      .set(auth(otherOwner.token))
      .send({ expenseId: bill.expenseId, providerAccountId: bill.providerAccountId, allocatedAmount: 25 });
    expect(forbidden.status).toBe(403);

    const overAllocated = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
      .set(auth(owner.token))
      .send({ expenseId: bill.expenseId, providerAccountId: bill.providerAccountId, allocatedAmount: 26 });
    expect(overAllocated.status).toBe(400);

    await pool.query(
      `UPDATE utility_provider_accounts SET effective_end='2026-11-07' WHERE id=$1`,
      [bill.providerAccountId],
    );
    const expiredAccount = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
      .set(auth(owner.token))
      .send({ expenseId: bill.expenseId, providerAccountId: bill.providerAccountId, allocatedAmount: 25 });
    expect(expiredAccount.status).toBe(400);
    await pool.query(
      `UPDATE utility_provider_accounts SET effective_end=NULL WHERE id=$1`,
      [bill.providerAccountId],
    );

    const linked = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
      .set(auth(owner.token))
      .send({
        expenseId: bill.expenseId,
        providerAccountId: bill.providerAccountId,
        allocatedAmount: 20,
        unreconciledAmount: 5,
        unreconciledReason: 'Provider tax classification pending',
      });
    expect(linked.status, JSON.stringify(linked.body)).toBe(201);
    const unclassified = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(unclassified.body.data.status).toBe('held');
    expect(unclassified.body.data.reason).toContain('unreconciled amount');
    const reversed = await request(app).post(`${UT}/supplier-bill-allocations/${linked.body.data.id}/reverse`)
      .set(auth(owner.token))
      .send({ reason: 'Corrected supplier invoice classification' });
    expect(reversed.status, JSON.stringify(reversed.body)).toBe(200);
    const replacement = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
      .set(auth(owner.token))
      .send({ expenseId: bill.expenseId, providerAccountId: bill.providerAccountId, allocatedAmount: 25 });
    expect(replacement.status, JSON.stringify(replacement.body)).toBe(201);
    const [posted, concurrentRetry] = await Promise.all([
      request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token)),
      request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token)),
    ]);
    expect(posted.status, JSON.stringify(posted.body)).toBe(200);
    expect(posted.body.data.status).toBe('posted');
    expect(posted.body.data.supplierExpenseId).toBe(bill.expenseId);
    expect(posted.body.data.invoiceIds).toHaveLength(1);
    expect(concurrentRetry.body.data.invoiceIds).toEqual(posted.body.data.invoiceIds);

    const postedRun = await pool.query<{ owner_charge: string; status: string }>(
      `SELECT owner_charge::text, status FROM utility_billing_runs WHERE id=$1`,
      [held.body.data.billingRunId],
    );
    expect(postedRun.rows[0]).toEqual({ owner_charge: '5.00', status: 'posted' });
    const invoice = await pool.query<{ total_amount: string; status: string; source: string }>(
      `SELECT total_amount::text, status, source FROM invoices WHERE id=$1`,
      [posted.body.data.invoiceIds[0]],
    );
    expect(invoice.rows[0]).toEqual({ total_amount: '20.00', status: 'issued', source: 'utility' });
    const posting = await pool.query<{ allocations: string; journalLines: string; outbox: string; history: string }>(
      `SELECT
         (SELECT COUNT(*) FROM utility_billing_allocations WHERE billing_run_id=$1)::text AS allocations,
         (SELECT COUNT(*) FROM journal_entry_lines l JOIN journal_entries j ON j.id=l.journal_entry_id
           WHERE j.source_type='invoice' AND j.source_event_id=$2)::text AS "journalLines",
         (SELECT COUNT(*) FROM notification_outbox WHERE idempotency_key=$3)::text AS outbox,
         (SELECT COUNT(*) FROM utility_supplier_bill_allocation_history h
           JOIN utility_supplier_bill_allocations a ON a.id=h.allocation_id
          WHERE a.billing_run_id=$1 AND h.action='created')::text AS history,
         (SELECT COUNT(*) FROM utility_supplier_bill_allocation_history h
           JOIN utility_supplier_bill_allocations a ON a.id=h.allocation_id
          WHERE a.billing_run_id=$1 AND h.action='reversed')::text AS reversals`,
      [
        held.body.data.billingRunId,
        `inv:${posted.body.data.invoiceIds[0]}`,
        `invoice.issued:${posted.body.data.invoiceIds[0]}`,
      ],
    );
    expect(posting.rows[0]).toEqual({ allocations: '1', journalLines: '2', outbox: '1', history: '2', reversals: '1' });
    const retry = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(retry.body.data.status).toBe('posted');
    expect(retry.body.data.invoiceIds).toEqual(posted.body.data.invoiceIds);
    const duplicateInvoice = await pool.query(`SELECT id FROM invoices WHERE source_event LIKE $1`, [`utility:${held.body.data.billingRunId}:%`]);
    expect(duplicateInvoice.rowCount).toBe(1);
  });

  it('previews shared-meter allocations and holds them pending supplier expense linkage', async () => {
    const owner = await registerUser('landlord');
    const firstTenant = await registerUser('tenant');
    const secondTenant = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(
      owner, propertyId, `shared-${Date.now()}`, 2, firstTenant.id, 'shared_allocated',
    );
    const secondUnit = await pool.query<{ id: string }>(
      `INSERT INTO units (property_id,unit_number,unit_type,bedrooms,bathrooms,area_sqm,rent_amount,deposit_amount,status,created_by)
       VALUES ($1,'UB-SHARED-2','1_bedroom',1,1,50,10000,0,'occupied',$2) RETURNING id`,
      [propertyId, owner.id],
    );
    const secondTenancy = await pool.query<{ id: string }>(
      `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,deposit_amount,created_by)
       VALUES ($1,$2,'active','2026-10-01',10000,0,$3) RETURNING id`,
      [propertyId, secondUnit.rows[0]!.id, owner.id],
    );
    const secondTenantProfile = await pool.query<{ id: string }>(
      `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
       VALUES ($1,$2,$3,$4,'Second Utility Tenant','0700000001','active',$5) RETURNING id`,
      [secondTenant.id, propertyId, secondUnit.rows[0]!.id, secondTenancy.rows[0]!.id, owner.id],
    );
    await pool.query(
      `INSERT INTO tenancy_participants (tenancy_id,user_id,role,is_primary,status,added_by)
       VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`,
      [secondTenancy.rows[0]!.id, secondTenant.id, owner.id],
    );

    const group = await request(app).post(`${UT}/groups`).set(auth(owner.token)).send({
      propertyId, utilityType: 'water', name: 'Shared billing group', effectiveStart: '2026-01-01',
    });
    expect(group.status, JSON.stringify(group.body)).toBe(201);
    const groupId = group.body.data.id as string;
    for (const unitId of [setup.unitId, secondUnit.rows[0]!.id]) {
      const added = await request(app).post(`${UT}/groups/${groupId}/units`).set(auth(owner.token)).send({ unitId });
      expect(added.status, JSON.stringify(added.body)).toBe(201);
    }
    const allocation = await request(app).patch(`${UT}/groups/${groupId}/allocation`).set(auth(owner.token)).send({
      allocationMethod: 'equal', vacantUnitPolicy: null, tenancyDayProration: true,
    });
    expect(allocation.status, JSON.stringify(allocation.body)).toBe(200);
    await pool.query(`UPDATE utility_meters SET meter_group_id=$2,unit_id=NULL WHERE id=$1`, [setup.meterId, groupId]);

    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    expect(previous.status).toBe(201);
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    expect(current.status).toBe(201);
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
    const bill = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(bill.status, JSON.stringify(bill.body)).toBe(200);
    expect(bill.body.data.status).toBe('held');
    expect(bill.body.data.reason).toContain('supplier expense');
    const run = await pool.query<{
      calculation_snapshot: { allocationsPreview?: Array<{ tenantId: string; amount: string; ownerLiability: boolean }> };
    }>(
      `SELECT calculation_snapshot FROM utility_billing_runs WHERE id=$1`,
      [bill.body.data.billingRunId],
    );
    const preview = run.rows[0]!.calculation_snapshot.allocationsPreview!;
    expect(preview).toHaveLength(2);
    expect(preview.map((entry) => entry.amount)).toEqual(['10.00', '10.00']);
    expect(preview.map((entry) => entry.tenantId).sort()).toEqual(
      [setup.tenantId, secondTenantProfile.rows[0]!.id].sort(),
    );
    expect(preview.every((entry) => !entry.ownerLiability)).toBe(true);
    const financialRecords = await pool.query<{ invoices: string; allocations: string }>(
      `SELECT
         (SELECT COUNT(*) FROM invoices WHERE property_id=$1 AND source='utility')::text AS invoices,
         (SELECT COUNT(*) FROM utility_billing_allocations WHERE billing_run_id=$2)::text AS allocations`,
      [propertyId, bill.body.data.billingRunId],
    );
    expect(financialRecords.rows[0]).toEqual({ invoices: '0', allocations: '0' });
  });

  it('holds tenant recoveries when vacancy creates an unbooked owner liability', async () => {
    const owner = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(owner, propertyId, `owner-liability-${Date.now()}`, 2, tenantUser.id);
    await pool.query(
      `UPDATE tenancies SET status='terminated', end_date='2026-11-04' WHERE id=$1`,
      [setup.tenancyId],
    );

    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));

    const result = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body.data.status).toBe('held');
    expect(result.body.data.reason).toContain('supplier expense');

    const retry = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(retry.status, JSON.stringify(retry.body)).toBe(200);
    expect(retry.body.data.status).toBe('held');
    expect(retry.body.data.billingRunId).toBe(result.body.data.billingRunId);

    const run = await pool.query<{
      owner_charge: string;
      total_charge: string;
      calculation_snapshot: { allocationsPreview?: Array<{ unitId: string; amount: string; ownerLiability: boolean }> };
    }>(
      `SELECT owner_charge::text, total_charge::text, calculation_snapshot
         FROM utility_billing_runs WHERE id=$1`,
      [result.body.data.billingRunId],
    );
    expect(Number(run.rows[0]!.owner_charge)).toBeGreaterThan(0);
    expect(Number(run.rows[0]!.total_charge)).toBe(20);
    expect(run.rows[0]!.calculation_snapshot.allocationsPreview).toHaveLength(2);
    expect(run.rows[0]!.calculation_snapshot.allocationsPreview!.filter((entry) => entry.ownerLiability)).toHaveLength(1);
    expect(run.rows[0]!.calculation_snapshot.allocationsPreview!.find((entry) => entry.ownerLiability)!.unitId).toBe(setup.unitId);

    const related = await pool.query<{ invoices: string; allocations: string; journals: string }>(
      `SELECT
         (SELECT COUNT(*) FROM invoices WHERE property_id=$1 AND source='utility')::text AS invoices,
         (SELECT COUNT(*) FROM utility_billing_allocations WHERE billing_run_id=$2)::text AS allocations,
         (SELECT COUNT(*) FROM journal_entries WHERE source_type='invoice' AND source_event_id LIKE $3)::text AS journals`,
      [propertyId, result.body.data.billingRunId, `utility:${result.body.data.billingRunId}:%`],
    );
    expect(related.rows[0]).toEqual({ invoices: '0', allocations: '0', journals: '0' });
  });

  it('holds shared-meter billing until an allocation method is configured', async () => {
    const owner = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(
      owner, propertyId, `no-allocation-${Date.now()}`, 2, tenantUser.id, 'shared_allocated',
    );
    const group = await request(app).post(`${UT}/groups`).set(auth(owner.token)).send({
      propertyId, utilityType: 'water', name: 'Unconfigured shared group', effectiveStart: '2026-01-01',
    });
    expect(group.status, JSON.stringify(group.body)).toBe(201);
    const groupId = group.body.data.id as string;
    const member = await request(app).post(`${UT}/groups/${groupId}/units`).set(auth(owner.token)).send({
      unitId: setup.unitId,
    });
    expect(member.status, JSON.stringify(member.body)).toBe(201);
    await pool.query(`UPDATE utility_meters SET meter_group_id=$2,unit_id=NULL WHERE id=$1`, [setup.meterId, groupId]);
    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));

    const result = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(result.status).toBe(200);
    expect(result.body.data.status).toBe('held');
    expect(result.body.data.reason).toContain('allocation method');
    const invoices = await pool.query(
      `SELECT 1 FROM invoices WHERE property_id=$1 AND source='utility'`,
      [propertyId],
    );
    expect(invoices.rowCount).toBe(0);
  });

  it('posts idempotent debit and credit adjustments, preserves invoices, and carries credits forward', async () => {
    const owner = await registerUser('landlord');
    const stranger = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const expectJournalLines = async (sourceType: string, sourceEventId: string) => {
      const journal = await pool.query<{ account_code: string; debit: string; credit: string }>(
        `SELECT l.account_code, l.debit::text, l.credit::text
           FROM journal_entries j
           JOIN journal_entry_lines l ON l.journal_entry_id=j.id
          WHERE j.source_type=$1 AND j.source_event_id=$2
          ORDER BY l.account_code`,
        [sourceType, sourceEventId],
      );
      expect(journal.rows).toHaveLength(2);
      expect(journal.rows.reduce((sum, line) => sum + Number(line.debit), 0))
        .toBe(journal.rows.reduce((sum, line) => sum + Number(line.credit), 0));
      return journal.rows;
    };
    const makePostedBill = async (label: string) => {
      const propertyId = await seedProperty(owner.id);
      const suffix = `${label}-${Date.now() % 1_000_000}`;
      const setup = await seedUtilityBilling(owner, propertyId, suffix, 2, tenantUser.id);
      const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
        meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
      });
      expect(previous.status).toBe(201);
      await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
      const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
        meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
      });
      expect(current.status).toBe(201);
      await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
      const held = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
      expect(held.body.data.status).toBe('held');
      const bill = await seedApprovedUtilityExpense(owner, propertyId, setup.providerId, setup.meterId, 25, suffix);
      const linked = await request(app).post(`${UT}/billing-runs/${held.body.data.billingRunId}/supplier-bill`)
        .set(auth(owner.token))
        .send({ expenseId: bill.expenseId, providerAccountId: bill.providerAccountId, allocatedAmount: 25 });
      expect(linked.status, JSON.stringify(linked.body)).toBe(201);
      const posted = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
      expect(posted.body.data.status).toBe('posted');
      return {
        propertyId,
        setup,
        currentReadingId: current.body.data.id as string,
        originalRunId: held.body.data.billingRunId as string,
        invoiceId: posted.body.data.invoiceIds[0] as string,
        providerAccountId: bill.providerAccountId,
      };
    };

    const higher = await makePostedBill('adjust-debit');
    const forbiddenCorrection = await request(app).post(`${UT}/readings/${higher.currentReadingId}/correct`)
      .set(auth(stranger.token))
      .send({ readingValue: '112.000', reason: 'Unauthorized correction attempt' });
    expect(forbiddenCorrection.status).toBe(403);
    await pool.query(
      `UPDATE utility_tariffs
          SET rate_per_unit='5.00'
        WHERE id=(SELECT tariff_id FROM utility_billing_runs WHERE id=$1)`,
      [higher.originalRunId],
    );
    const originalJournal = await pool.query(
      `SELECT l.account_code, l.debit::text, l.credit::text
         FROM journal_entries j JOIN journal_entry_lines l ON l.journal_entry_id=j.id
        WHERE j.source_type='invoice' AND j.source_event_id=$1 ORDER BY l.account_code`,
      [`inv:${higher.invoiceId}`],
    );
    const debitCorrection = await request(app).post(`${UT}/readings/${higher.currentReadingId}/correct`)
      .set(auth(owner.token))
      .send({ readingValue: '112.000', reason: 'Meter photo confirms higher reading' });
    expect(debitCorrection.status).toBe(201);
    await request(app).post(`${UT}/readings/${debitCorrection.body.data.id}/verify`).set(auth(owner.token));
    const [debit, duplicateDebit] = await Promise.all([
      request(app).post(`${UT}/readings/${debitCorrection.body.data.id}/bill`).set(auth(owner.token)),
      request(app).post(`${UT}/readings/${debitCorrection.body.data.id}/bill`).set(auth(owner.token)),
    ]);
    expect(debit.body.data.status).toBe('adjusted');
    expect(duplicateDebit.body.data.adjustmentId).toBe(debit.body.data.adjustmentId);
    expect(debit.body.data.debitInvoiceIds).toHaveLength(1);
    const debitInvoice = await pool.query<{ total_amount: string; amount_outstanding: string }>(
      `SELECT total_amount::text, amount_outstanding::text FROM invoices WHERE id=$1`,
      [debit.body.data.debitInvoiceIds[0]],
    );
    expect(debitInvoice.rows[0]).toEqual({ total_amount: '4.00', amount_outstanding: '4.00' });
    const debitAdjustmentJournal = await expectJournalLines('invoice', `inv:${debit.body.data.debitInvoiceIds[0]}`);
    expect(debitAdjustmentJournal).toContainEqual({
      account_code: 'RENTAL_RECEIVABLE', debit: '4.00', credit: '0.00',
    });
    expect(debitAdjustmentJournal).toContainEqual({
      account_code: 'UTILITY_INCOME', debit: '0.00', credit: '4.00',
    });
    const invoiceStillOriginal = await pool.query<{ total_amount: string; amount_paid: string }>(
      `SELECT total_amount::text, amount_paid::text FROM invoices WHERE id=$1`,
      [higher.invoiceId],
    );
    expect(invoiceStillOriginal.rows[0]).toEqual({ total_amount: '20.00', amount_paid: '0.00' });
    const originalJournalAfter = await pool.query(
      `SELECT l.account_code, l.debit::text, l.credit::text
         FROM journal_entries j JOIN journal_entry_lines l ON l.journal_entry_id=j.id
        WHERE j.source_type='invoice' AND j.source_event_id=$1 ORDER BY l.account_code`,
      [`inv:${higher.invoiceId}`],
    );
    expect(originalJournalAfter.rows).toEqual(originalJournal.rows);

    const lowerPartial = await makePostedBill('adjust-credit-partial');
    await pool.query(
      `UPDATE invoices SET amount_paid=10, amount_outstanding=10, status='partially_paid' WHERE id=$1`,
      [lowerPartial.invoiceId],
    );
    const partialCorrection = await request(app).post(`${UT}/readings/${lowerPartial.currentReadingId}/correct`)
      .set(auth(owner.token))
      .send({ readingValue: '108.000', reason: 'Meter photo confirms lower reading' });
    await request(app).post(`${UT}/readings/${partialCorrection.body.data.id}/verify`).set(auth(owner.token));
    const partialAdjustment = await request(app).post(`${UT}/readings/${partialCorrection.body.data.id}/bill`).set(auth(owner.token));
    expect(partialAdjustment.body.data).toMatchObject({ status: 'adjusted', creditTotal: '4.00' });
    const partiallyPaidInvoice = await pool.query<{ amount_paid: string; amount_outstanding: string; status: string }>(
      `SELECT amount_paid::text, amount_outstanding::text, status::text FROM invoices WHERE id=$1`,
      [lowerPartial.invoiceId],
    );
    expect(partiallyPaidInvoice.rows[0]).toEqual({ amount_paid: '10.00', amount_outstanding: '6.00', status: 'partially_paid' });
    const partialCreditLine = await pool.query<{ id: string }>(
      `SELECT id FROM utility_billing_adjustment_lines WHERE adjustment_id=$1`,
      [partialAdjustment.body.data.adjustmentId],
    );
    const partialCreditJournal = await expectJournalLines(
      'utility_adjustment', `utility-adjustment:${partialCreditLine.rows[0]!.id}`,
    );
    expect(partialCreditJournal).toContainEqual({
      account_code: 'UTILITY_INCOME', debit: '4.00', credit: '0.00',
    });
    expect(partialCreditJournal).toContainEqual({
      account_code: 'RENTAL_RECEIVABLE', debit: '0.00', credit: '4.00',
    });

    const lowerPaid = await makePostedBill('adjust-credit-paid');
    await pool.query(`UPDATE invoices SET amount_paid=20, amount_outstanding=0, status='paid' WHERE id=$1`, [lowerPaid.invoiceId]);
    const paidTransaction = await pool.query<{ id: string }>(
      `INSERT INTO payment_transactions
         (transaction_reference, invoice_id, tenant_id, property_id, amount, currency,
          provider, status, payment_date, created_by)
       VALUES ($1,$2,$3,$4,20,'KES','mpesa','completed','2026-11-07',$5)
       RETURNING id`,
      [`utility-test-payment-${Date.now()}`, lowerPaid.invoiceId, lowerPaid.setup.tenantId, lowerPaid.propertyId, owner.id],
    );
    await pool.query(
      `INSERT INTO payment_allocations
         (payment_transaction_id, invoice_id, amount_allocated, currency, status,
          allocated_by, idempotency_key, source_event)
       VALUES ($1,$2,20,'KES','active',$3,$4,$5)`,
      [
        paidTransaction.rows[0]!.id,
        lowerPaid.invoiceId,
        owner.id,
        `utility-test-payment-${paidTransaction.rows[0]!.id}`,
        `payment:${paidTransaction.rows[0]!.id}`,
      ],
    );
    await transaction(async (client) => {
      await ledger.postJournal(client, {
        sourceType: 'payment',
        sourceEventId: `payment:${paidTransaction.rows[0]!.id}`,
        currency: 'KES',
        description: 'Utility correction test payment',
        postedBy: owner.id,
        lines: [
          { account: 'CASH', debit: 20 },
          { account: 'CUSTOMER_FUNDS', credit: 20 },
        ],
      });
      await ledger.postJournal(client, {
        sourceType: 'allocation',
        sourceEventId: `payment:${paidTransaction.rows[0]!.id}`,
        currency: 'KES',
        description: 'Utility correction test payment allocation',
        postedBy: owner.id,
        lines: [
          { account: 'CUSTOMER_FUNDS', debit: 20 },
          { account: 'RENTAL_RECEIVABLE', credit: 20 },
        ],
      });
    });
    const paidCorrection = await request(app).post(`${UT}/readings/${lowerPaid.currentReadingId}/correct`)
      .set(auth(owner.token))
      .send({ readingValue: '108.000', reason: 'Meter photo confirms lower reading' });
    await request(app).post(`${UT}/readings/${paidCorrection.body.data.id}/verify`).set(auth(owner.token));
    const paidAdjustment = await request(app).post(`${UT}/readings/${paidCorrection.body.data.id}/bill`).set(auth(owner.token));
    expect(paidAdjustment.body.data).toMatchObject({ status: 'adjusted', creditTotal: '4.00' });
    const creditBalance = await pool.query<{ available: string }>(
      `SELECT (c.amount - COALESCE(SUM(a.amount),0))::text AS available
         FROM utility_customer_credits c
         LEFT JOIN utility_credit_applications a ON a.credit_id=c.id
        JOIN utility_billing_adjustment_lines l ON l.id=c.adjustment_line_id
        WHERE l.adjustment_id=$1 GROUP BY c.id`,
      [paidAdjustment.body.data.adjustmentId],
    );
    expect(creditBalance.rows[0]?.available).toBe('4.00');
    const paidCreditLine = await pool.query<{ id: string }>(
      `SELECT id FROM utility_billing_adjustment_lines WHERE adjustment_id=$1`,
      [paidAdjustment.body.data.adjustmentId],
    );
    const paidCreditJournal = await expectJournalLines(
      'utility_adjustment', `utility-adjustment:${paidCreditLine.rows[0]!.id}`,
    );
    expect(paidCreditJournal).toContainEqual({
      account_code: 'UTILITY_INCOME', debit: '4.00', credit: '0.00',
    });
    expect(paidCreditJournal).toContainEqual({
      account_code: 'UTILITY_CREDITS', debit: '0.00', credit: '4.00',
    });

    const futureMeterId = await makeActiveMeter(
      owner.token, lowerPaid.propertyId, `future-${Date.now() % 1_000_000}`,
    );
    await pool.query(
      `UPDATE utility_meters SET provider_id=$2,unit_id=$3,provider_account_id=$4 WHERE id=$1`,
      [futureMeterId, lowerPaid.setup.providerId, lowerPaid.setup.unitId, lowerPaid.providerAccountId],
    );
    const futurePrevious = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: futureMeterId, readingValue: '100.000', readingAt: '2026-11-15T08:00:00.000Z',
    });
    expect(futurePrevious.status).toBe(201);
    await request(app).post(`${UT}/readings/${futurePrevious.body.data.id}/verify`).set(auth(owner.token));
    const next = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: futureMeterId, readingValue: '110.000', readingAt: '2026-11-22T08:00:00.000Z',
    });
    expect(next.status).toBe(201);
    await request(app).post(`${UT}/readings/${next.body.data.id}/verify`).set(auth(owner.token));
    const nextHeld = await request(app).post(`${UT}/readings/${next.body.data.id}/bill`).set(auth(owner.token));
    const nextSupplierBill = await seedApprovedUtilityExpense(
      owner, lowerPaid.propertyId, lowerPaid.setup.providerId, futureMeterId, 25,
      `future-${Date.now()}`, lowerPaid.providerAccountId,
    );
    const nextLink = await request(app).post(`${UT}/billing-runs/${nextHeld.body.data.billingRunId}/supplier-bill`)
      .set(auth(owner.token))
      .send({ expenseId: nextSupplierBill.expenseId, providerAccountId: nextSupplierBill.providerAccountId, allocatedAmount: 25 });
    expect(nextLink.status, JSON.stringify(nextLink.body)).toBe(201);
    const nextPosted = await request(app).post(`${UT}/readings/${next.body.data.id}/bill`).set(auth(owner.token));
    const futureInvoice = await pool.query<{ total_amount: string; amount_outstanding: string }>(
      `SELECT total_amount::text, amount_outstanding::text FROM invoices WHERE id=$1`,
      [nextPosted.body.data.invoiceIds[0]],
    );
    expect(futureInvoice.rows[0]).toEqual({ total_amount: '20.00', amount_outstanding: '16.00' });
    const futureCreditApplication = await pool.query<{ id: string }>(
      `SELECT id FROM utility_credit_applications WHERE invoice_id=$1`,
      [nextPosted.body.data.invoiceIds[0]],
    );
    const futureCreditJournal = await expectJournalLines(
      'utility_credit_application',
      `utility-credit-application:${futureCreditApplication.rows[0]!.id}`,
    );
    expect(futureCreditJournal).toContainEqual({
      account_code: 'UTILITY_CREDITS', debit: '4.00', credit: '0.00',
    });
    expect(futureCreditJournal).toContainEqual({
      account_code: 'RENTAL_RECEIVABLE', debit: '0.00', credit: '4.00',
    });
    const statement = await request(app).post('/api/v1/rms/statements/preview').set(auth(owner.token)).send({
      scope: 'property',
      propertyId: lowerPaid.propertyId,
      preset: 'custom',
      custom: { start: '2026-01-01', end: '2026-12-31' },
    });
    expect(statement.status, JSON.stringify(statement.body)).toBe(200);
    const statementCurrency = statement.body.data.currencies.find((currency: { currency: string }) => currency.currency === 'KES');
    expect(statementCurrency.period.rentInvoiced).toBe(36);
    expect(statementCurrency.closing.receivables).toBe(16);

    const rollbackBill = await makePostedBill('adjust-rollback');
    const rollbackCorrection = await request(app).post(`${UT}/readings/${rollbackBill.currentReadingId}/correct`)
      .set(auth(owner.token))
      .send({ readingValue: '112.000', reason: 'Meter photo confirms higher reading' });
    expect(rollbackCorrection.status).toBe(201);
    await request(app).post(`${UT}/readings/${rollbackCorrection.body.data.id}/verify`).set(auth(owner.token));
    await pool.query(`
      CREATE OR REPLACE FUNCTION test_utility_adjustment_outbox_fail() RETURNS trigger AS $$
      BEGIN
        IF NEW.idempotency_key LIKE 'utility-adjustment:%' THEN
          RAISE EXCEPTION 'simulated utility adjustment outbox failure';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql`);
    await pool.query(`DROP TRIGGER IF EXISTS trg_utility_adjustment_outbox_fail ON notification_outbox`);
    await pool.query(`
      CREATE TRIGGER trg_utility_adjustment_outbox_fail BEFORE INSERT ON notification_outbox
      FOR EACH ROW EXECUTE FUNCTION test_utility_adjustment_outbox_fail()`);
    try {
      const failedAdjustment = await request(app)
        .post(`${UT}/readings/${rollbackCorrection.body.data.id}/bill`)
        .set(auth(owner.token));
      expect(failedAdjustment.status).toBeGreaterThanOrEqual(500);
      const rolledBack = await pool.query<{ adjustmentCount: string; invoiceCount: string }>(
        `SELECT
           (SELECT COUNT(*) FROM utility_billing_adjustments WHERE corrected_reading_id=$1)::text AS "adjustmentCount",
           (SELECT COUNT(*) FROM invoices WHERE property_id=$2 AND source='utility'
             AND source_event LIKE 'utility-adjustment:%')::text AS "invoiceCount"`,
        [rollbackCorrection.body.data.id, rollbackBill.propertyId],
      );
      expect(rolledBack.rows[0]).toEqual({ adjustmentCount: '0', invoiceCount: '0' });
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS trg_utility_adjustment_outbox_fail ON notification_outbox`);
      await pool.query(`DROP FUNCTION IF EXISTS test_utility_adjustment_outbox_fail()`);
    }
    const retriedAdjustment = await request(app)
      .post(`${UT}/readings/${rollbackCorrection.body.data.id}/bill`)
      .set(auth(owner.token));
    expect(retriedAdjustment.body.data.status).toBe('adjusted');
  });

  it('holds a bill when there is no effective tariff and creates no invoice', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const missing = await request(app).post(`${UT}/readings/00000000-0000-4000-8000-000000000000/bill`).set(auth(owner.token));
    expect(missing.status).toBe(404);
    const unit = await pool.query<{ id: string }>(
      `INSERT INTO units (property_id,unit_number,unit_type,bedrooms,bathrooms,area_sqm,rent_amount,deposit_amount,status,created_by)
       VALUES ($1,'UB-NOTARIFF','1_bedroom',1,1,50,10000,0,'occupied',$2) RETURNING id`,
      [propertyId, owner.id],
    );
    const tenancy = await pool.query<{ id: string }>(
      `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,deposit_amount,created_by)
       VALUES ($1,$2,'active','2026-10-01',10000,0,$3) RETURNING id`,
      [propertyId, unit.rows[0]!.id, owner.id],
    );
    await pool.query(
      `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
       VALUES ($1,$2,$3,$4,'Tenant','0700000000','active',$1)`,
      [owner.id, propertyId, unit.rows[0]!.id, tenancy.rows[0]!.id],
    );
    await request(app).post(`${UT}/configurations`).set(auth(owner.token)).send({
      propertyId, utilityType: 'water', responsibilityArrangement: 'landlord_recharge', effectiveStart: '2026-01-01',
    });
    const meterId = await makeActiveMeter(owner.token, propertyId, `UB-NOTARIFF-${Date.now()}`);
    await pool.query(`UPDATE utility_meters SET unit_id=$2 WHERE id=$1`, [meterId, unit.rows[0]!.id]);
    const first = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId, readingValue: '1.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${first.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId, readingValue: '2.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
    const result = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(result.status).toBe(200);
    expect(result.body.data.status).toBe('held');
    expect(result.body.data.reason).toContain('tariff');
    const invoices = await pool.query(`SELECT 1 FROM invoices WHERE property_id=$1 AND source='utility'`, [propertyId]);
    expect(invoices.rowCount).toBe(0);
  });

  it('previews prorated allocations across a tenancy change but holds unverified recovery', async () => {
    const owner = await registerUser('landlord');
    const firstTenant = await registerUser('tenant');
    const secondTenant = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(owner, propertyId, `tenancy-change-${Date.now()}`, 2, firstTenant.id);
    await pool.query(
      `UPDATE tenancies SET status='terminated', end_date='2026-11-04' WHERE id=$1`,
      [setup.tenancyId],
    );
    await pool.query(`UPDATE tenants SET status='inactive' WHERE id=$1`, [setup.tenantId]);
    const nextTenancy = await pool.query<{ id: string }>(
      `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,deposit_amount,created_by)
       VALUES ($1,$2,'active','2026-11-05',10000,0,$3) RETURNING id`,
      [propertyId, setup.unitId, owner.id],
    );
    const nextTenant = await pool.query<{ id: string }>(
      `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
       VALUES ($1,$2,$3,$4,'Replacement Tenant','0700000002','active',$5) RETURNING id`,
      [secondTenant.id, propertyId, setup.unitId, nextTenancy.rows[0]!.id, owner.id],
    );
    await pool.query(
      `INSERT INTO tenancy_participants (tenancy_id,user_id,role,is_primary,status,added_by)
       VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`,
      [nextTenancy.rows[0]!.id, secondTenant.id, owner.id],
    );
    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '100.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '110.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
    const bill = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(bill.status, JSON.stringify(bill.body)).toBe(200);
    expect(bill.body.data.status).toBe('held');
    expect(bill.body.data.reason).toContain('supplier expense');
    const run = await pool.query<{
      calculation_snapshot: { allocationsPreview?: Array<{ tenantId: string; amount: string; ownerLiability: boolean }> };
    }>(
      `SELECT calculation_snapshot FROM utility_billing_runs WHERE id=$1`,
      [bill.body.data.billingRunId],
    );
    const allocations = run.rows[0]!.calculation_snapshot.allocationsPreview!;
    expect(allocations.map((entry) => entry.amount)).toEqual(['8.57', '11.43']);
    const chargesByTenant = new Map(allocations.map((entry) => [entry.tenantId, entry.amount]));
    expect(chargesByTenant.get(setup.tenantId)).toBe('8.57');
    expect(chargesByTenant.get(nextTenant.rows[0]!.id)).toBe('11.43');
    expect(allocations.every((entry) => !entry.ownerLiability)).toBe(true);
  });

  it('holds a recovery that exceeds the representable supplier bill before financial posting', async () => {
    const owner = await registerUser('landlord');
    const tenantUser = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id);
    const setup = await seedUtilityBilling(owner, propertyId, `rollback-${Date.now()}`, 1_000_000, tenantUser.id);
    const previous = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '1.000', readingAt: '2026-11-01T08:00:00.000Z',
    });
    expect(previous.status).toBe(201);
    await request(app).post(`${UT}/readings/${previous.body.data.id}/verify`).set(auth(owner.token));
    const current = await request(app).post(`${UT}/readings`).set(auth(owner.token)).send({
      meterId: setup.meterId, readingValue: '10000001.000', readingAt: '2026-11-08T08:00:00.000Z',
    });
    expect(current.status, JSON.stringify(current.body)).toBe(201);
    await request(app).post(`${UT}/readings/${current.body.data.id}/verify`).set(auth(owner.token));
    const failed = await request(app).post(`${UT}/readings/${current.body.data.id}/bill`).set(auth(owner.token));
    expect(failed.status).toBe(200);
    expect(failed.body.data.status).toBe('held');
    expect(failed.body.data.reason).toContain('supported amount');
    const safelyHeld = await pool.query<{ invoices: string; runs: string; postedRuns: string }>(
      `SELECT
         (SELECT COUNT(*) FROM invoices WHERE property_id=$1 AND source='utility')::text AS invoices,
         (SELECT COUNT(*) FROM utility_billing_runs WHERE current_reading_id=$2)::text AS runs,
         (SELECT COUNT(*) FROM utility_billing_runs WHERE current_reading_id=$2 AND status='posted')::text AS "postedRuns"`,
      [propertyId, current.body.data.id],
    );
    expect(safelyHeld.rows[0]).toEqual({ invoices: '0', runs: '1', postedRuns: '0' });
  });
});
