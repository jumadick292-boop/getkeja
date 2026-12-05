// Task 14.15 — company-issued driver accounts.
// Exercises the full lifecycle: invite (new email -> temp password, existing
// email -> acceptance link), first-login password change, activation, assignment,
// driver self-service progress + live location, suspension/reactivation with
// session revocation, and cross-tenant / wrong-email / expiry security guards.
// No public driver registration: accounts only exist via provider invitation.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createHash } from 'node:crypto';
import * as argon2 from 'argon2';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { generate } from 'otplib';
import * as authRepository from '../auth/auth.repository.js';
import { encryptSecret } from '../auth/crypto.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const testTotpSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

interface Session { id: string; token: string }
interface CustomerSession extends Session { savedLocationId: string }
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function registerUser(role: string): Promise<Session> {
  const email = `d15_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'D', lastName: 'T', email, password, role, termsAccepted: true,
  });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const token = await loginEmail(email, password);
  return { id: userId, token };
}

async function createApprovedProfile(userId: string): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, business_name, verification_status)
     VALUES ($1, 'moving_service_provider'::profile_category, $2, 'approved') RETURNING id`,
    [userId, `Biz ${userId}`],
  );
  return r.rows[0]!.id;
}

const created = { users: [] as string[], profiles: [] as string[] };
afterAll(async () => {
  await pool.query(
    `DELETE FROM marketplace_operations_handoffs
      WHERE service_request_id IN (
        SELECT id FROM service_requests WHERE customer_user_id = ANY($1::uuid[])
      )
         OR provider_profile_id = ANY($2::uuid[])`,
    [created.users, created.profiles],
  );
  await pool.query(
    `DELETE FROM invoices
      WHERE source = 'moving'
        AND created_by = ANY($1::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM wallet_ledger_entries entries WHERE entries.invoice_id = invoices.id
        )`,
    [created.users],
  );
  await pool.query(
    `DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`,
    [created.profiles, created.users],
  );
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM moving_vehicles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_drivers WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider() {
  const { id, token } = await registerUser('moving_company');
  created.users.push(id);
  const profileId = await createApprovedProfile(id);
  created.profiles.push(profileId);
  await request(app).post('/api/v1/provider/services').set(auth(token)).send({
    profileId, domain: 'moving', categoryId: 'moving_household', title: 'Moves', status: 'active',
  });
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

async function makeJob(customer: CustomerSession, provider: Session & { profileId: string }) {
  const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household', description: 'Move a house', details: { rooms: 2 },
    serviceCounty: 'Nairobi', savedLocationId: customer.savedLocationId,
  });
  const requestId = created1.body.data.id as string;
  const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId,
    items: [{ description: 'Move', quantity: 1, unitPrice: 15000, amount: 15000 }],
    subtotalAmount: 15000, totalAmount: 15000, validUntil: future,
  });
  const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
  await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
  const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({
    quotationId, origin: { address: 'A' }, destination: { address: 'B' },
    agreedMoveDate: moveDate, scope: { serviceCategories: ['moving_household'] },
  });
  expect(job.status).toBe(201);
  return { jobId: job.body.data.id as string, requestId, quotationId };
}

async function addVehicle(provider: Session & { profileId: string }, reg: string) {
  const r = await request(app).post('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
    registrationNumber: reg, vehicleType: '7-ton lorry', status: 'available',
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}

// Simulate the credential email by setting a known temp password on the new
// driver's identity (the email transport is a stub in tests).
async function setKnownTempPassword(driverId: string, plain: string) {
  const hash = await argon2.hash(plain);
  await pool.query(
    `UPDATE user_login_identities SET password_hash = $1
      WHERE user_id = (SELECT user_id FROM moving_drivers WHERE id = $2) AND provider = 'email'`,
    [hash, driverId],
  );
}

async function loginEmail(email: string, password: string): Promise<string> {
  const r = await request(app).post('/api/auth/login/email').send({ email, password });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  let current = r;
  if (current.body.data.authenticationStatus === 'mfa_enrollment_required') {
    const user = await authRepository.findUserByEmail(email);
    expect(user).toBeDefined();
    const method = await authRepository.createMfaMethod(user!.id, 'totp', 'Test fixture', true, {});
    await authRepository.updateMfaMethod(method.id, { isVerified: true });
    await authRepository.createMfaTotpSecret(user!.id, method.id, encryptSecret(testTotpSecret), 'SHA1', 6, 30);
    await authRepository.updateUserMfaEnrolled(user!.id, true);
    current = await request(app).post('/api/auth/login/email').send({ email, password });
  }
  expect(current.body.data.authenticationStatus, JSON.stringify(current.body)).toBe('mfa_required');
  const code = await generate({ secret: testTotpSecret, period: 30, digits: 6, algorithm: 'sha1' });
  const verified = await request(app).post('/api/v1/auth/mfa/verify')
    .send({ challengeId: current.body.data.challengeId, totpCode: code });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return verified.headers['x-access-token'] as string;
}

describe('Task 14.15 company-issued driver accounts', { timeout: 60000 }, () => {
  it('1. invite (new email) creates a pending account with temp password + driver code', async () => {
    const provider = await newProvider();
    const email = `newdriver_${Date.now()}@example.com`;
    const r = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
      fullName: 'New Driver', email, phone: '+254711111111',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.data.mode).toBe('credentials');
    expect(r.body.data.driver.accountStatus).toBe('pending_activation');
    expect(r.body.data.driver.mustChangePassword).toBe(true);
    expect(r.body.data.driver.driverCode).toMatch(/^DRV-/);
    expect(r.body.data.driver.email).toBe(email);
    expect(r.body.data.driver.userId).toBeTruthy();
    // No public registration: a real user row now exists with the driver role.
    const u = await pool.query<{ account_status: string; mfa_enrollment_required: boolean }>(
      'SELECT account_status, mfa_enrollment_required FROM users WHERE email = $1', [email],
    );
    expect(u.rows[0]!.account_status).toBe('active');
    expect(u.rows[0]!.mfa_enrollment_required).toBe(true);

    const driverId = r.body.data.driver.id as string;
    await setKnownTempPassword(driverId, 'TempPass-123!');
    const primary = await request(app).post('/api/auth/login/email').send({ email, password: 'TempPass-123!' });
    expect(primary.body.data.authenticationStatus).toBe('mfa_enrollment_required');
    expect(primary.headers['x-access-token']).toBeUndefined();
    expect(primary.body.data.accessToken).toBeUndefined();
    expect(primary.body.data.refreshToken).toBeUndefined();
    const protectedDriverApi = await request(app).get('/api/v1/moving/driver/me')
      .set('Authorization', `MFA-Enrollment ${primary.body.data.enrollmentToken}`);
    expect(protectedDriverApi.status).toBe(401);
  });

  it('2. driver logs in with temp password, must change it, then becomes active', async () => {
    const provider = await newProvider();
    const email = `changepw_${Date.now()}@example.com`;
    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
      fullName: 'Change Me', email,
    });
    const driverId = invite.body.data.driver.id as string;
    await setKnownTempPassword(driverId, 'TempPass-123!');

    const token = await loginEmail(email, 'TempPass-123!');
    const me = await request(app).get('/api/v1/moving/driver/me').set(auth(token));
    expect(me.status).toBe(200);
    expect(me.body.data.driver.mustChangePassword).toBe(true);
    expect(me.body.data.tempPasswordExpired).toBe(false);

    // Wrong current password rejected.
    const bad = await request(app).post('/api/v1/moving/driver/change-password').set(auth(token)).send({ currentPassword: 'nope', newPassword: 'BrandNew-456!' });
    expect(bad.status).toBe(400);

    const change = await request(app).post('/api/v1/moving/driver/change-password').set(auth(token)).send({ currentPassword: 'TempPass-123!', newPassword: 'BrandNew-456!' });
    expect(change.status, JSON.stringify(change.body)).toBe(200);
    expect(change.body.data.mustChangePassword).toBe(false);
    expect(change.body.data.accountStatus).toBe('active');

    // Old temp password no longer works; new one does.
    const oldLogin = await request(app).post('/api/auth/login/email').send({ email, password: 'TempPass-123!' });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/auth/login/email').send({ email, password: 'BrandNew-456!' });
    expect(newLogin.status).toBe(200);
  });

  it('3. existing user is invited by acceptance link (no password overwrite) and linked on accept', async () => {
    const provider = await newProvider();
    const existing = await registerUser('tenant'); // pre-existing account
    created.users.push(existing.id);
    const email = `existing_${Date.now()}@example.com`;
    // Point the existing user's email at a known address for the invite.
    await pool.query(`UPDATE users SET email = $1 WHERE id = $2`, [email, existing.id]);
    await pool.query(`UPDATE user_login_identities SET identifier = $1 WHERE user_id = $2 AND provider = 'email'`, [email, existing.id]);

    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
      fullName: 'Existing User', email,
    });
    expect(invite.status, JSON.stringify(invite.body)).toBe(201);
    expect(invite.body.data.mode).toBe('accept');
    expect(invite.body.data.driver.accountStatus).toBe('invited');
    expect(invite.body.data.driver.mustChangePassword).toBe(false);
    expect(invite.body.data.driver.userId).toBeNull();
    const driverId = invite.body.data.driver.id as string;

    // Force a known token (raw token only travels by email).
    const token = 'known-accept-token-abcdef123456';
    await pool.query(`UPDATE moving_drivers SET invitation_token_hash = $1, invitation_expires_at = NOW() + INTERVAL '1 day' WHERE id = $2`, [sha256(token), driverId]);

    // A different logged-in user cannot accept someone else's invitation.
    const stranger = await newCustomer();
    const wrong = await request(app).post('/api/v1/moving/driver/accept-invitation').set(auth(stranger.token)).send({ token });
    expect(wrong.status).toBe(403);

    const accept = await request(app).post('/api/v1/moving/driver/accept-invitation').set(auth(existing.token)).send({ token });
    expect(accept.status, JSON.stringify(accept.body)).toBe(200);
    expect(accept.body.data.accountStatus).toBe('active');
    expect(accept.body.data.userId).toBe(existing.id);
    expect(accept.body.data.mustChangePassword).toBe(false);

    // Token is single-use.
    const reuse = await request(app).post('/api/v1/moving/driver/accept-invitation').set(auth(existing.token)).send({ token });
    expect(reuse.status).toBe(404);
  });

  it('4. invited driver can be assigned, sees the job, drives progress and shares live location', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJob(customer, provider);
    const vehicleId = await addVehicle(provider, 'KAA 100A');
    const email = `activedriver_${Date.now()}@example.com`;
    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'Active Driver', email });
    const driverId = invite.body.data.driver.id as string;
    await setKnownTempPassword(driverId, 'TempPass-123!');
    const driverToken = await loginEmail(email, 'TempPass-123!');
    await request(app).post('/api/v1/moving/driver/change-password').set(auth(driverToken)).send({ currentPassword: 'TempPass-123!', newPassword: 'Active-123!' });
    // Approve verification so the driver is assignable.
    await request(app).patch(`/api/v1/moving/provider/drivers/${driverId}`).set(auth(provider.token)).send({ verificationStatus: 'approved' });

    // Unverified/active guard passes now.
    const assign = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId, vehicleId });
    expect(assign.status, JSON.stringify(assign.body)).toBe(200);

    // Driver sees the assigned job.
    const jobs = await request(app).get('/api/v1/moving/driver/jobs').set(auth(driverToken));
    expect(jobs.body.data.some((j: { id: string }) => j.id === jobId)).toBe(true);

    // Driver drives progress to an active tracking state.
    for (const to of ['preparation', 'ready_for_move', 'heading_to_pickup']) {
      const r = await request(app).post(`/api/v1/moving/driver/jobs/${jobId}/progress`).set(auth(driverToken)).send({ toStatus: to });
      expect(r.status, `to=${to} ${JSON.stringify(r.body)}`).toBe(200);
    }

    // Driver shares location; customer reads it.
    const share = await request(app).post(`/api/v1/moving/driver/jobs/${jobId}/location`).set(auth(driverToken)).send({ latitude: -1.29, longitude: 36.82, accuracyMeters: 8 });
    expect(share.status, JSON.stringify(share.body)).toBe(200);
    const custLoc = await request(app).get(`/api/v1/moving/jobs/${jobId}/location`).set(auth(customer.token));
    expect(custLoc.body.data.location.latitude).toBeCloseTo(-1.29, 2);
    expect(custLoc.body.data.trackingActive).toBe(true);
  });

  it('5. a driver cannot touch a job they are not assigned to', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJob(customer, provider);
    const email = `otherdriver_${Date.now()}@example.com`;
    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'Other Driver', email });
    const driverId = invite.body.data.driver.id as string;
    await setKnownTempPassword(driverId, 'TempPass-123!');
    const driverToken = await loginEmail(email, 'TempPass-123!');
    await request(app).post('/api/v1/moving/driver/change-password').set(auth(driverToken)).send({ currentPassword: 'TempPass-123!', newPassword: 'Other-123!' });

    const detail = await request(app).get(`/api/v1/moving/driver/jobs/${jobId}`).set(auth(driverToken));
    expect(detail.status).toBe(403);
    const progress = await request(app).post(`/api/v1/moving/driver/jobs/${jobId}/progress`).set(auth(driverToken)).send({ toStatus: 'preparation' });
    expect(progress.status).toBe(403);
  });

  it('6. suspending a driver revokes access and sessions; reactivation restores', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJob(customer, provider);
    const email = `suspenddriver_${Date.now()}@example.com`;
    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'Suspend Me', email });
    const driverId = invite.body.data.driver.id as string;
    await setKnownTempPassword(driverId, 'TempPass-123!');
    const driverToken = await loginEmail(email, 'TempPass-123!');
    await request(app).post('/api/v1/moving/driver/change-password').set(auth(driverToken)).send({ currentPassword: 'TempPass-123!', newPassword: 'Suspend-123!' });
    // Sanity: driver self works while active.
    expect((await request(app).get('/api/v1/moving/driver/me').set(auth(driverToken))).status).toBe(200);

    const suspend = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/status`).set(auth(provider.token)).send({ status: 'suspended' });
    expect(suspend.status, JSON.stringify(suspend.body)).toBe(200);
    expect(suspend.body.data.accountStatus).toBe('suspended');

    // Sessions were revoked -> driver token is now rejected.
    const after = await request(app).get('/api/v1/moving/driver/me').set(auth(driverToken));
    expect(after.status).toBe(401);
    // Driver jobs list is empty for the (now session-less) account.
    const jobs = await request(app).get('/api/v1/moving/driver/jobs').set(auth(driverToken));
    expect(jobs.status).toBe(401);

    // Reactivate.
    const react = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/status`).set(auth(provider.token)).send({ status: 'active' });
    expect(react.status).toBe(200);
    expect(react.body.data.accountStatus).toBe('active');
  });

  it('7. resend and revoke invitation; cross-provider and expiry guards', async () => {
    const provider = await newProvider();
    const otherProvider = await newProvider();
    const email = `resend_${Date.now()}@example.com`;
    const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'Resend Me', email });
    const driverId = invite.body.data.driver.id as string;

    // Cross-provider cannot resend/revoke.
    const x1 = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/resend-invitation`).set(auth(otherProvider.token));
    expect(x1.status).toBe(403);
    const x2 = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/revoke-invitation`).set(auth(otherProvider.token));
    expect(x2.status).toBe(403);

    // Resend works and keeps it pending.
    const resend = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/resend-invitation`).set(auth(provider.token));
    expect(resend.status, JSON.stringify(resend.body)).toBe(200);
    expect(resend.body.data.accountStatus).toBe('pending_activation');

    // Expired invitation cannot be accepted.
    await pool.query(`UPDATE moving_drivers SET invitation_expires_at = NOW() - INTERVAL '1 day' WHERE id = $1`, [driverId]);
    const token = 'expired-token-abcdef123456';
    await pool.query(`UPDATE moving_drivers SET invitation_token_hash = $1 WHERE id = $2`, [sha256(token), driverId]);
    const me = await registerUser('tenant');
    const expired = await request(app).post('/api/v1/moving/driver/accept-invitation').set(auth(me.token)).send({ token });
    expect(expired.status).toBe(409);

    // Revoke terminates the invitation.
    const revoke = await request(app).post(`/api/v1/moving/provider/drivers/${driverId}/revoke-invitation`).set(auth(provider.token));
    expect(revoke.status).toBe(200);
    expect(revoke.body.data.accountStatus).toBe('revoked');
  });
});
