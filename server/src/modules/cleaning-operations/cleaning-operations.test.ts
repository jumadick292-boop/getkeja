// Task 13.13 — cleaning & property care operations integration tests.
// Exercises: accepted quotation -> job (exactly once) -> assessment (internal
// notes hidden from customer) -> checklist + area + material -> lifecycle with
// stage skipping -> completion -> customer confirmation; amendment approve;
// staff assign/revoke; strict category validation; authorization; invalid
// transitions; scheduling integration.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as authRepository from '../auth/auth.repository.js';
import { encryptSecret } from '../auth/crypto.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

interface Session { id: string; token: string }
interface CustomerSession extends Session { savedLocationId: string }

async function registerUser(role: string): Promise<Session> {
  const email = `cl_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Cl', lastName: 'Tester', email, password, role, termsAccepted: true,
  });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  await pool.query(
    `INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1, $2, 'global') ON CONFLICT DO NOTHING`,
    [userId, role],
  );
  const totpSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
  const mfaMethod = await authRepository.createMfaMethod(userId, 'totp', 'Cleaning integration test', true, {});
  await authRepository.updateMfaMethod(mfaMethod.id, { isVerified: true });
  await authRepository.createMfaTotpSecret(
    userId,
    mfaMethod.id,
    encryptSecret(totpSecret),
    'SHA1',
    6,
    30,
  );
  await authRepository.updateUserMfaEnrolled(userId, true);
  const login = await request(app).post('/api/auth/login/email').send({ email, password });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  expect(login.body.data.authenticationStatus).toBe('mfa_required');
  const { generate } = await import('otplib');
  const totpCode = await generate({ secret: totpSecret, period: 30, digits: 6, algorithm: 'sha1' });
  const verification = await request(app)
    .post('/api/v1/auth/mfa/verify')
    .set('X-Client-Platform', 'mobile')
    .send({ challengeId: login.body.data.challengeId, totpCode });
  expect(verification.status, JSON.stringify(verification.body)).toBe(200);
  expect(verification.headers['x-access-token']).toBeDefined();
  return { id: userId, token: verification.headers['x-access-token'] as string };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createApprovedProfile(
  userId: string,
  organizationId: string | null = null,
  category = 'cleaning_service_provider',
): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, organisation_id, business_name, verification_status)
     VALUES ($1, $2::profile_category, $3, $4, 'approved') RETURNING id`,
    [userId, category, organizationId, `${category} ${userId.slice(0, 8)}`],
  );
  return r.rows[0]!.id;
}

async function createOrganizationWithOwner(ownerId: string): Promise<string> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const result = await pool.query<{ id: string }>(
    `INSERT INTO organisations (name, slug, type) VALUES ($1, $2, 'other') RETURNING id`,
    [`Cleaning ${suffix}`, `cleaning-${suffix}`],
  );
  const organizationId = result.rows[0]!.id;
  await pool.query(
    `INSERT INTO organisation_members (organisation_id, user_id, role, status, joined_at)
     VALUES ($1, $2, 'owner', 'active', NOW())`,
    [organizationId, ownerId],
  );
  await pool.query(
    `INSERT INTO role_assignments (id, role_id, user_id, scope, organization_id)
     VALUES (gen_random_uuid(), 'organization_owner', $1, 'organization', $2)`,
    [ownerId, organizationId],
  );
  return organizationId;
}

const created = { users: [] as string[], profiles: [] as string[], organizations: [] as string[] };
afterAll(async () => {
  await pool.query(
    `DELETE FROM marketplace_operations_handoffs
      WHERE service_request_id IN (
        SELECT id FROM service_requests WHERE customer_user_id = ANY($1::uuid[])
      )
         OR provider_profile_id = ANY($2::uuid[])`,
    [created.users, created.profiles],
  );
  await pool.query(`DELETE FROM cleaning_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`, [created.profiles, created.users]);
  for (const p of created.profiles) await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  if (created.organizations.length) {
    await pool.query(`DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])`, [created.organizations]);
    await pool.query(`DELETE FROM organisations WHERE id = ANY($1::uuid[])`, [created.organizations]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider(categoryId = 'clean_home', domain = 'cleaning') {
  const { id, token } = await registerUser('service_provider');
  created.users.push(id);
  const profileCategory = domain === 'pest_control'
    ? 'pest_control_service_provider'
    : 'cleaning_service_provider';
  const profileId = await createApprovedProfile(id, null, profileCategory);
  created.profiles.push(profileId);
  const offering = await request(app).post('/api/v1/provider/services').set(auth(token)).send({
    profileId, domain, categoryId, title: 'Cleaning', status: 'active',
  });
  expect(offering.status, JSON.stringify(offering.body)).toBe(201);
  return { id, token, profileId };
}

async function newCustomer(): Promise<CustomerSession> {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  const location = await pool.query<{ id: string }>(
    `INSERT INTO saved_locations
       (user_id, location_type, location_source, label, latitude, longitude, formatted_address)
     VALUES ($1, 'personal_residential', 'manual_map_pin', 'Home', -1.2921, 36.8219, 'Nairobi')
     RETURNING id`,
    [id],
  );
  return { id, token, savedLocationId: location.rows[0]!.id };
}

async function acceptedQuotation(customer: CustomerSession, provider: Session & { profileId: string }, categoryId = 'clean_home', details: Record<string, unknown> = {}) {
  const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId,
    description: 'Request for cleaning service at my property',
    details,
    serviceCounty: 'Nairobi',
    savedLocationId: customer.savedLocationId,
  });
  expect(created1.status, JSON.stringify(created1.body)).toBe(201);
  const requestId = created1.body.data.id as string;
  const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId,
    items: [{ description: 'Clean property', quantity: 1, unitPrice: 5000, amount: 5000 }],
    subtotalAmount: 5000, totalAmount: 5000, validUntil: future, terms: 'On completion',
  });
  expect(quote.status, JSON.stringify(quote.body)).toBe(201);
  const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
  const accepted = await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
  expect(accepted.status).toBe(200);
  return { requestId, quotationId };
}

describe('Task 13.13 cleaning & property care operations', () => {
  it('1. accepted quotation creates exactly one job (idempotent)', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider, 'clean_home', { propertyType: 'residential', cleaningType: 'deep', rooms: 3 });
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    expect(job.status, JSON.stringify(job.body)).toBe(201);
    expect(job.body.data.status).toBe('confirmed');
    expect(job.body.data.agreedPrice).toBe('5000.00');
    const jobId = job.body.data.id as string;
    const dup = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    expect(dup.status).toBe(201);
    expect(dup.body.data.id).toBe(jobId);
  });

  it('2. strict category validation rejects invalid details', async () => {
    const customer = await newCustomer();
    const bad = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'pest_control_general',
      description: 'Pest problem at the office',
      details: { unknownField: 'x', severity: 'extreme' },
      serviceCounty: 'Nairobi',
    });
    expect(bad.status).toBe(400);
  });

  it('3. lifecycle with stage skipping + customer confirmation', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    // Simple clean: skip assessment, go straight to in_progress.
    const start = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ to: 'in_progress' });
    expect(start.status, JSON.stringify(start.body)).toBe(200);
    expect(start.body.data.status).toBe('in_progress');

    await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ to: 'quality_check' });
    const done = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/completion`).set(auth(provider.token)).send({ notes: 'Property cleaned' });
    expect(done.status).toBe(200);
    expect(done.body.data.status).toBe('completed_pending_confirmation');

    const confirm = await request(app).post(`/api/v1/cleaning-operations/jobs/${jobId}/confirm-completion`).set(auth(customer.token)).send({ confirm: true });
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.status).toBe('completed');

    const reopen = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ to: 'in_progress' });
    expect(reopen.status).toBe(409);
  });

  it('4. assessment internal notes hidden + checklist + area + material', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    const insp = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/assessments`).set(auth(provider.token)).send({
      findings: 'Heavy soiling', scopeAssessment: 'Full deep clean', customerVisibleReport: 'Deep clean required',
      internalNotes: 'SECRET internal margin', complete: true,
    });
    expect(insp.status, JSON.stringify(insp.body)).toBe(200);

    const cl = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/checklists`).set(auth(provider.token)).send({
      title: 'Deep clean checklist',
      items: [{ id: 'k1', label: 'Kitchen' }, { id: 'k2', label: 'Bathroom' }],
    });
    expect(cl.status, JSON.stringify(cl.body)).toBe(200);
    const checklistId = cl.body.data.checklists[cl.body.data.checklists.length - 1].id as string;
    const tick = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/checklists/${checklistId}/items`).set(auth(provider.token)).send({ itemId: 'k1', done: true });
    expect(tick.status).toBe(200);
    expect(tick.body.data.checklists.find((c: { id: string }) => c.id === checklistId).completedCount).toBe(1);

    const area = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/areas`).set(auth(provider.token)).send({ name: 'Living room', areaType: 'room', status: 'done' });
    expect(area.status).toBe(200);

    const mat = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/materials`).set(auth(provider.token)).send({ description: 'Detergent', quantity: 2, proposedCost: 300 });
    expect(mat.status).toBe(201);

    const providerView = await request(app).get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`).set(auth(provider.token));
    expect(providerView.body.data.assessments[0].internalNotes).toContain('SECRET');

    const customerView = await request(app).get(`/api/v1/cleaning-operations/jobs/${jobId}`).set(auth(customer.token));
    expect(customerView.status).toBe(200);
    expect(customerView.body.data.assessments[0].internalNotes).toBeNull();
    expect(customerView.body.data.assessments[0].customerVisibleReport).toBe('Deep clean required');
  });

  it('5. amendment proposed by provider + approved by customer', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    const amend = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/amendments`).set(auth(provider.token)).send({ reason: 'Extra balcony area', additionalCost: 1000 });
    expect(amend.status, JSON.stringify(amend.body)).toBe(201);
    const amendmentId = amend.body.data.amendments[amend.body.data.amendments.length - 1].id as string;

    const decide = await request(app).post(`/api/v1/cleaning-operations/jobs/${jobId}/amendments/${amendmentId}/decide`).set(auth(customer.token)).send({ decision: 'approve' });
    expect(decide.status).toBe(200);
    expect(decide.body.data.amendments.find((a: { id: string }) => a.id === amendmentId).status).toBe('approved');
  });

  it('6. staff assignment + revocation removes access', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    const staff = await newProvider();
    const assign = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/staff`).set(auth(provider.token)).send({ userId: staff.id, label: 'Cleaner' });
    expect(assign.status, JSON.stringify(assign.body)).toBe(200);

    const staffView = await request(app).get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`).set(auth(staff.token));
    expect(staffView.status).toBe(200);

    const revoke = await request(app).delete(`/api/v1/cleaning-operations/provider/jobs/${jobId}/staff/${staff.id}`).set(auth(provider.token));
    expect(revoke.status).toBe(200);
    const after = await request(app).get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`).set(auth(staff.token));
    expect(after.status).toBe(403);
  });

  it('7. scheduling integration + resource isolation', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    const start = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const sched = await request(app).post('/api/v1/scheduling/activities').set(auth(provider.token)).send({
      domain: 'cleaning', resourceId: jobId, startAt: start.toISOString(), endAt: end.toISOString(),
      timeZone: 'Africa/Nairobi', allDay: false,
    });
    expect(sched.status, JSON.stringify(sched.body)).toBe(201);
    expect(sched.body.data.domain).toBe('cleaning');
    expect(sched.body.data.cleaningJobId).toBe(jobId);
  });

  it('8. authorization + invalid transition', async () => {
    const customer = await newCustomer();
    const other = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const job = await request(app).post('/api/v1/cleaning-operations/provider/jobs').set(auth(provider.token)).send({ quotationId });
    const jobId = job.body.data.id as string;

    const forbidden = await request(app).get(`/api/v1/cleaning-operations/jobs/${jobId}`).set(auth(other.token));
    expect(forbidden.status).toBe(403);

    const otherProvider = await newProvider();
    const pForbidden = await request(app).get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`).set(auth(otherProvider.token));
    expect(pForbidden.status).toBe(403);

    const bad = await request(app).post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ to: 'completed' });
    expect(bad.status).toBe(409);
  });

  it('9. organization owner can manage a Cleaning job but membership alone cannot', async () => {
    const owner = await registerUser('service_provider');
    const customer = await newCustomer();
    created.users.push(owner.id);
    const organizationId = await createOrganizationWithOwner(owner.id);
    created.organizations.push(organizationId);
    const profileId = await createApprovedProfile(owner.id, organizationId);
    created.profiles.push(profileId);

    const offering = await request(app).post('/api/v1/provider/services').set(auth(owner.token)).send({
      profileId, domain: 'cleaning', categoryId: 'clean_home', title: 'Organization cleaning', status: 'active',
    });
    expect(offering.status, JSON.stringify(offering.body)).toBe(201);
    const provider = { ...owner, profileId };
    const { quotationId } = await acceptedQuotation(customer, provider);
    const createdJob = await request(app)
      .post('/api/v1/cleaning-operations/provider/jobs')
      .set(auth(owner.token))
      .send({ quotationId });
    expect(createdJob.status, JSON.stringify(createdJob.body)).toBe(201);
    const jobId = createdJob.body.data.id as string;
    const ownerAccess = await request(app)
      .get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`)
      .set(auth(owner.token));
    expect(ownerAccess.status).toBe(200);
    expect(ownerAccess.body.data.permissions['provider.cleaning.update_progress']).toBe(true);

    const member = await newCustomer();
    const memberOrganization = await pool.query(
      `INSERT INTO organisation_members (organisation_id, user_id, role, status, joined_at)
       VALUES ($1, $2, 'member', 'active', NOW())`,
      [organizationId, member.id],
    );
    expect(memberOrganization.rowCount).toBe(1);
    const memberAccess = await request(app)
      .get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`)
      .set(auth(member.token));
    expect(memberAccess.status).toBe(403);

    await pool.query(
      `UPDATE organisation_members SET status = 'removed'
       WHERE organisation_id = $1 AND user_id = $2`,
      [organizationId, member.id],
    );
    const revokedMemberAccess = await request(app)
      .get(`/api/v1/cleaning-operations/provider/jobs/${jobId}`)
      .set(auth(member.token));
    expect(revokedMemberAccess.status).toBe(403);
  });

  it('10. material and amendment decisions are pending-only and update approved totals', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { quotationId } = await acceptedQuotation(customer, provider);
    const createdJob = await request(app)
      .post('/api/v1/cleaning-operations/provider/jobs')
      .set(auth(provider.token))
      .send({ quotationId });
    expect(createdJob.status).toBe(201);
    const jobId = createdJob.body.data.id as string;

    const material = await request(app)
      .post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/materials`)
      .set(auth(provider.token))
      .send({ description: 'Extra detergent', quantity: 2, unit: 'litre', proposedCost: 750 });
    expect(material.status).toBe(201);
    const materialId = material.body.data.materials[material.body.data.materials.length - 1].id as string;

    const duplicateMaterial = await request(app)
      .post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/materials`)
      .set(auth(provider.token))
      .send({ description: 'Extra detergent', quantity: 2, unit: 'litre', proposedCost: 750 });
    expect(duplicateMaterial.status).toBe(409);

    const approved = await request(app)
      .post(`/api/v1/cleaning-operations/jobs/${jobId}/materials/${materialId}/decide`)
      .set(auth(customer.token))
      .send({ decision: 'approve' });
    expect(approved.status).toBe(200);
    expect(Number(approved.body.data.agreedPrice)).toBe(5750);

    const repeated = await request(app)
      .post(`/api/v1/cleaning-operations/jobs/${jobId}/materials/${materialId}/decide`)
      .set(auth(customer.token))
      .send({ decision: 'reject' });
    expect(repeated.status).toBe(409);

    const amendment = await request(app)
      .post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/amendments`)
      .set(auth(provider.token))
      .send({ reason: 'Clean balcony', additionalCost: 500 });
    expect(amendment.status).toBe(201);
    const amendmentId = amendment.body.data.amendments[amendment.body.data.amendments.length - 1].id as string;

    const repeatedAmendment = await request(app)
      .post(`/api/v1/cleaning-operations/provider/jobs/${jobId}/amendments`)
      .set(auth(provider.token))
      .send({ reason: 'Clean balcony', additionalCost: 500 });
    expect(repeatedAmendment.status).toBe(409);

    const approvedAmendment = await request(app)
      .post(`/api/v1/cleaning-operations/jobs/${jobId}/amendments/${amendmentId}/decide`)
      .set(auth(customer.token))
      .send({ decision: 'approve' });
    expect(approvedAmendment.status).toBe(200);
    expect(Number(approvedAmendment.body.data.agreedPrice)).toBe(6250);

    const repeatedDecision = await request(app)
      .post(`/api/v1/cleaning-operations/jobs/${jobId}/amendments/${amendmentId}/decide`)
      .set(auth(customer.token))
      .send({ decision: 'reject' });
    expect(repeatedDecision.status).toBe(409);
  });

  it('11. saved Cleaning service locations are owner-scoped and use canonical details', async () => {
    const customer = await newCustomer();
    const otherCustomer = await newCustomer();
    const otherLocation = await pool.query<{ id: string }>(
      `INSERT INTO saved_locations
         (user_id, location_type, latitude, longitude, formatted_address, county, city, location_source)
       VALUES ($1, 'personal_residential', -1.2, 36.8, 'Other Road', 'Nairobi', 'Nairobi', 'text_entry')
       RETURNING id`,
      [otherCustomer.id],
    );
    const body = {
      categoryId: 'clean_home',
      description: 'Clean my home using saved service location',
      details: { propertyType: 'residential' },
      savedLocationId: otherLocation.rows[0]!.id,
      serviceAddress: 'Forged location',
      serviceCounty: 'Forged county',
    };
    const forbidden = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send(body);
    expect(forbidden.status).toBe(403);

    const ownLocation = await pool.query<{ id: string }>(
      `INSERT INTO saved_locations
         (user_id, location_type, latitude, longitude, formatted_address, county, city, location_source)
       VALUES ($1, 'personal_residential', -1.3, 36.9, 'Saved Home Road', 'Kiambu', 'Ruiru', 'text_entry')
       RETURNING id`,
      [customer.id],
    );
    const createdRequest = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({
        ...body,
        savedLocationId: ownLocation.rows[0]!.id,
      });
    expect(createdRequest.status, JSON.stringify(createdRequest.body)).toBe(201);
    expect(createdRequest.body.data.serviceAddress).toBe('Saved Home Road');
    expect(createdRequest.body.data.serviceCounty).toBe('Kiambu');
    expect(createdRequest.body.data.serviceCity).toBe('Ruiru');
  });

  it('12. Pest Control requires an authorized property or landlord approval workflow', async () => {
    const customer = await newCustomer();
    const createdRequest = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'pest_control_general',
      description: 'Inspection for suspected termites',
      details: {
        pestType: 'termite',
        affectedAreas: 'Roof and kitchen',
        severity: 'high',
        propertyOccupied: true,
        treatmentType: 'inspection',
        preferredDate: '2026-12-20',
      },
      serviceCounty: 'Nairobi',
    });
    expect(createdRequest.status).toBe(403);
    expect(createdRequest.body.message).toContain('authorized property or landlord approval workflow');
    const stored = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM service_requests WHERE customer_user_id = $1',
      [customer.id],
    );
    expect(Number(stored.rows[0]!.count)).toBe(0);
  });

  it('13. Landscaping requires an authorized property or landlord approval workflow', async () => {
    const customer = await newCustomer();
    const createdRequest = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'landscaping_general',
      description: 'Garden landscaping and lawn maintenance',
      details: {
        workType: 'maintenance',
        areaSize: '200 sq m',
        vegetation: 'Long grass and mature shrubs',
        requestedTasks: ['mowing', 'trimming'],
        frequency: 'fortnightly',
        siteConditions: 'Narrow side access',
        hazardsOrSpecialRequirements: 'Avoid planted beds',
        preferredDate: '2026-12-22',
      },
      serviceCounty: 'Nairobi',
    });
    expect(createdRequest.status).toBe(403);
    expect(createdRequest.body.message).toContain('authorized property or landlord approval workflow');
    const stored = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM service_requests WHERE customer_user_id = $1',
      [customer.id],
    );
    expect(Number(stored.rows[0]!.count)).toBe(0);
  });
});