// Task 13.5 — unified service marketplace integration tests.
// Covers: catalogue browse, customer request lifecycle, provider offering gate,
// quotation submit/revise, atomic single-winner acceptance (incl. concurrency),
// job progression, authorization isolation and strict details validation.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { pino } from 'pino';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as marketplaceRepository from './marketplace.repository.js';
import { NotificationService } from '../auth/notification.service.js';
import { invalidateUserPermissionCache } from '../auth/authorization.service.js';
import { providerDiscoveryQuerySchema } from '../location/provider-discovery.schema.js';
import { findProviders } from '../location/provider-discovery.repository.js';
import {
  startMarketplaceHandoffWorker,
  stopMarketplaceHandoffWorker,
} from './marketplace-handoff.worker.js';

const app = createApp({ nodeEnv: 'test' });
const notifications = new NotificationService();

interface Session {
  id: string;
  token: string;
}

async function registerUser(role: string): Promise<Session> {
  const email = `mkt_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Mkt',
    lastName: 'Tester',
    email,
    password,
    role,
    termsAccepted: true,
  });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(
    `UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`,
    [email],
  );
  const user = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const authRepository = await import('../auth/auth.repository.js');
  const { encryptSecret } = await import('../auth/crypto.js');
  const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
  const method = await authRepository.createMfaMethod(
    userId,
    'totp',
    'Marketplace test authenticator',
    true,
    {},
  );
  await authRepository.updateMfaMethod(method.id, { isVerified: true });
  await authRepository.createMfaTotpSecret(
    userId,
    method.id,
    encryptSecret(secret),
  );
  await pool.query(
    `UPDATE users
        SET mfa_enabled = TRUE, mfa_enrolled_at = NOW(), mfa_enrollment_required = FALSE
      WHERE id = $1`,
    [userId],
  );
  const login = await request(app).post('/api/auth/login/email').send({ email, password });
  expect(login.status).toBe(200);
  expect(login.body.data.challengeId).toBeDefined();
  const { generate } = await import('otplib');
  const totpCode = await generate({
    secret,
    period: 30,
    digits: 6,
    algorithm: 'sha1',
  });
  const verification = await request(app)
    .post('/api/auth/mfa/verify')
    .send({ challengeId: login.body.data.challengeId, totpCode });
  expect(verification.status).toBe(200);
  return {
    id: userId,
    token: verification.headers['x-access-token'] as string,
  };
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createApprovedProfile(userId: string, category = 'moving_service_provider'): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, business_name, verification_status)
     VALUES ($1, $2::profile_category, $3, 'approved') RETURNING id`,
    [userId, category, `Biz ${category}`],
  );
  return r.rows[0]!.id;
}

const created = {
  users: [] as string[],
  profiles: [] as string[],
  locations: [] as string[],
  organizations: [] as string[],
};

afterAll(async () => {
  const requests = await pool.query<{ id: string }>(
    'SELECT id FROM service_requests WHERE customer_user_id = ANY($1::uuid[])',
    [created.users],
  );
  const requestIds = requests.rows.map((row) => row.id);
  if (requestIds.length > 0) {
    await pool.query(
      `DELETE FROM notification_delivery_attempts
        WHERE notification_id IN (
          SELECT id FROM notifications WHERE user_id = ANY($1::uuid[])
        )`,
      [created.users],
    );
    await pool.query(
      'DELETE FROM notifications WHERE user_id = ANY($1::uuid[])',
      [created.users],
    );
    await pool.query(
      'DELETE FROM notification_outbox WHERE resource_id = ANY($1::uuid[])',
      [requestIds],
    );
    for (const table of [
      'cleaning_jobs',
      'finishing_jobs',
      'garbage_jobs',
      'home_maintenance_jobs',
      'installation_jobs',
      'laundry_orders',
      'moving_jobs',
    ]) {
      await pool.query(`DELETE FROM ${table} WHERE service_request_id = ANY($1::uuid[])`, [requestIds]);
    }
    await pool.query(
      'DELETE FROM marketplace_operations_handoffs WHERE service_request_id = ANY($1::uuid[])',
      [requestIds],
    );
    await pool.query('DELETE FROM service_requests WHERE id = ANY($1::uuid[])', [requestIds]);
  }
  // Targeted requests restrict profile deletion, so remove test requests first.
  for (const p of created.profiles) await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  for (const organizationId of created.organizations) {
    await pool.query('DELETE FROM organisations WHERE id = $1', [organizationId]);
  }
  for (const location of created.locations) {
    await pool.query('DELETE FROM saved_locations WHERE id = $1', [location]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider(category = 'moving_service_provider') {
  const { id, token } = await registerUser('service_provider');
  created.users.push(id);
  const profileId = await createApprovedProfile(id, category);
  created.profiles.push(profileId);
  return { id, token, profileId };
}

async function createCustomer() {
  const { id, token } = await registerUser('house_seeker');
  created.users.push(id);
  const location = await pool.query<{ id: string }>(
    `INSERT INTO saved_locations
       (user_id, location_type, latitude, longitude, county, city, location_source, is_confirmed, formatted_address)
     VALUES ($1, 'personal_residential', -1.2864, 36.8172, 'Nairobi', 'Nairobi', 'text_entry', TRUE, 'Nairobi')
     RETURNING id`,
    [id],
  );
  const savedLocationId = location.rows[0]!.id;
  created.locations.push(savedLocationId);
  return { id, token, savedLocationId };
}

const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

describe('Task 13.5 service marketplace', () => {
  it('1. exposes active marketplace categories only', async () => {
    const { token } = await createCustomer();
    const inactiveCategoryId = `test_inactive_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    await pool.query(
      `INSERT INTO service_categories (id, domain, name, description, is_active)
       VALUES ($1, 'cleaning', $2, 'Inactive test category', FALSE)`,
      [inactiveCategoryId, inactiveCategoryId],
    );
    try {
      const res = await request(app)
        .get('/api/v1/marketplace/categories')
        .set(auth(token));
      expect(res.status).toBe(200);
      const categories = res.body.data.categories as Array<{
        id: string;
        isActive: boolean;
      }>;
      const ids = categories.map((category) => category.id);
      for (const id of [
        'clean_home',
        'plumbing_general',
        'electrical_general',
        'handyman',
        'appliance_repair',
      ]) {
        expect(ids).toContain(id);
      }
      expect(ids).not.toContain(inactiveCategoryId);
      expect(categories.every((category) => category.isActive)).toBe(true);
    } finally {
      await pool.query('DELETE FROM service_categories WHERE id = $1', [
        inactiveCategoryId,
      ]);
    }
  });

  it('rejects House Seeker requests for explicitly commercial categories', async () => {
    const customer = await createCustomer();
    for (const [categoryId, domain] of [
      ['moving_office', 'moving'],
      ['moving_commercial', 'moving'],
      ['clean_office', 'cleaning'],
      ['laundry_commercial', 'laundry'],
    ]) {
      const response = await request(app)
        .post('/api/v1/marketplace/requests')
        .set(auth(customer.token))
        .send({
          categoryId,
          description: 'Commercial service request',
          savedLocationId: customer.savedLocationId,
          details: {},
        });
      expect(response.status, `${domain}/${categoryId}`).toBe(403);
    }
  });

  it('2. rejects unknown category detail keys (strict Zod)', async () => {
    const { token } = await createCustomer();
    const res = await request(app).post('/api/v1/marketplace/requests').set(auth(token)).send({
      categoryId: 'clean_home',
      description: 'Please clean my two bedroom house thoroughly',
      details: { rooms: 2, bogus: 'nope' },
    });
    expect(res.status).toBe(400);
  });

  it('3. full lifecycle: create -> quote -> revise -> accept -> progress', async () => {
    const customer = await createCustomer();
    const provider = await newProvider('cleaning_service_provider');

    // Provider offers the cleaning category.
    const offering = await request(app)
      .post('/api/v1/provider/services')
      .set(auth(provider.token))
      .send({ profileId: provider.profileId, domain: 'cleaning', categoryId: 'clean_home', title: 'Home cleaning', status: 'active' });
    expect(offering.status).toBe(201);

    // Customer creates a request.
    const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'clean_home',
      title: 'Deep clean 2-bedroom',
      description: 'Please deep clean my two bedroom apartment before move in',
      details: { rooms: 2, frequency: 'one_time' },
      savedLocationId: customer.savedLocationId,
      serviceCounty: 'Nairobi',
      serviceCity: 'Nairobi',
    });
    expect(created1.status).toBe(201);
    const requestId = created1.body.data.id as string;
    expect(created1.body.data.status).toBe('open');
    const creationEvents = await pool.query(
      `SELECT id FROM notification_outbox
        WHERE idempotency_key = $1`,
      [`service_request.created:${requestId}`],
    );
    expect(creationEvents.rowCount).toBe(0);

    // Provider sees it in the inbox (offering gate + open).
    const inbox = await request(app).get('/api/v1/marketplace/provider/inbox').set(auth(provider.token));
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.some((r: { id: string }) => r.id === requestId)).toBe(true);

    // Provider submits a quotation.
    const quoteBody = {
      profileId: provider.profileId,
      currency: 'KES',
      items: [{ description: 'Deep clean', quantity: 1, unitPrice: 4500, amount: 4500 }],
      subtotalAmount: 4500,
      totalAmount: 4500,
      validUntil: future,
      terms: 'Payment on completion',
    };
    const q1 = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send(quoteBody);
    expect(q1.status).toBe(201);
    expect(q1.body.data.status).toBe('quoted');
    const quotationId = q1.body.data.quotations[0].id as string;
    expect(q1.body.data.quotations[0].versionNumber).toBe(1);

    // Revise the quotation (new version, supersedes prior).
    const q2 = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
      ...quoteBody,
      totalAmount: 4200,
      subtotalAmount: 4200,
      items: [{ description: 'Deep clean (discounted)', quantity: 1, unitPrice: 4200, amount: 4200 }],
      expectedVersion: 1,
    });

      const target = await newProvider('cleaning_service_provider');
      const unrelated = await newProvider('cleaning_service_provider');
      const admin = await registerUser('service_provider');
      created.users.push(admin.id);
      const organization = await pool.query<{ id: string }>(
        `INSERT INTO organisations (name, slug, type)
         VALUES ('Targeted provider organization', $1, 'other') RETURNING id`,
        [`targeted-${Date.now()}-${Math.random().toString(36).slice(2)}`],
      );
      const organizationId = organization.rows[0]!.id;
      created.organizations.push(organizationId);
      await pool.query(
        `UPDATE organisations SET contact_phone = '+254712345678' WHERE id = $1`,
        [organizationId],
      );
      await pool.query(
        'UPDATE specialized_profiles SET organisation_id = $2 WHERE id = $1',
        [target.profileId, organizationId],
      );
      await pool.query(
        `INSERT INTO organisation_members (organisation_id, user_id, role, status)
         VALUES ($1, $2, 'owner', 'active'), ($1, $3, 'admin', 'active')`,
        [organizationId, target.id, admin.id],
      );
      for (const provider of [target, unrelated]) {
        const offering = await request(app)
          .post('/api/v1/provider/services')
          .set(auth(provider.token))
          .send({
            profileId: provider.profileId,
            domain: 'cleaning',
            categoryId: 'clean_home',
            title: 'Home cleaning',
            status: 'active',
          });
        expect(offering.status).toBe(201);
        await pool.query(
          `INSERT INTO provider_service_areas (specialized_profile_id, county, city, is_active)
           VALUES ($1, 'Nairobi', 'Nairobi', TRUE)`,
          [provider.profileId],
        );
      }

      const discoveryQuery = providerDiscoveryQuerySchema.parse({
        county: 'Nairobi',
        category: 'cleaning_service_provider',
      });
      const discoveryBeforeConsent = await findProviders(discoveryQuery);
      const publicProfileBeforeConsent = discoveryBeforeConsent.rows.find(
        (row) => row.profileId === target.profileId,
      );
      expect(publicProfileBeforeConsent).toMatchObject({
        providerProfileVerified: true,
        organizationVerified: false,
        isVerified: false,
        publicCallPhone: null,
      });
      expect(publicProfileBeforeConsent).not.toHaveProperty('contactPhone');

      const unauthorizedConsentUpdate = await request(app)
        .patch(`/api/v1/profile/organizations/${organizationId}/profile`)
        .set(auth(unrelated.token))
        .send({ publicCallEnabled: true });
      expect(unauthorizedConsentUpdate.status).not.toBe(200);
      expect(
        (
          await pool.query(
            'SELECT public_call_enabled FROM organisations WHERE id = $1',
            [organizationId],
          )
        ).rows[0]!.public_call_enabled,
      ).toBe(false);

      const enablePublicCall = await request(app)
        .patch(`/api/v1/profile/organizations/${organizationId}/profile`)
        .set(auth(target.token))
        .send({ publicCallEnabled: true });
      expect(enablePublicCall.status).toBe(200);
      const discoveryAfterConsent = await findProviders(discoveryQuery);
      expect(
        discoveryAfterConsent.rows.find((row) => row.profileId === target.profileId),
      ).toMatchObject({
        publicCallPhone: '+254712345678',
        organizationVerified: false,
        isVerified: false,
      });

      const disablePublicCall = await request(app)
        .patch(`/api/v1/profile/organizations/${organizationId}/profile`)
        .set(auth(target.token))
        .send({ publicCallEnabled: false });
      expect(disablePublicCall.status).toBe(200);
      expect(
        (await findProviders(discoveryQuery)).rows.find(
          (row) => row.profileId === target.profileId,
        ),
      ).toMatchObject({ publicCallPhone: null });

      const body = {
        idempotencyKey: `targeted-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        categoryId: 'clean_home',
        description: 'Please clean my two bedroom apartment before move in',
        details: { rooms: 2, frequency: 'one_time' },
        savedLocationId: customer.savedLocationId,
        targetProviderProfileId: target.profileId,
      };
      const createdRequest = await request(app)
        .post('/api/v1/marketplace/requests')
        .set(auth(customer.token))
        .send(body);
      expect(createdRequest.status).toBe(201);
      const targetedRequestId = createdRequest.body.data.id as string;
      const duplicate = await request(app)
        .post('/api/v1/marketplace/requests')
        .set(auth(customer.token))
        .send(body);
      expect(duplicate.status).toBe(201);
      expect(duplicate.body.data.id).toBe(targetedRequestId);

      const outbox = await pool.query<{
        id: string;
        recipients: string[];
      }>(
        `SELECT id, recipient_user_ids AS recipients FROM notification_outbox
          WHERE idempotency_key = $1`,
        [`service_request.created:${targetedRequestId}`],
      );
      expect(outbox.rowCount).toBe(1);
      expect(outbox.rows[0]!.recipients).toEqual(
        expect.arrayContaining([target.id, admin.id]),
      );
      expect(outbox.rows[0]!.recipients).not.toContain(unrelated.id);
      expect(outbox.rows[0]!.recipients).not.toContain(customer.id);

      await notifications.processOutboxEvent(outbox.rows[0]!.id);
      await pool.query(
        `UPDATE notification_outbox SET status = 'failed'
          WHERE id = $1`,
        [outbox.rows[0]!.id],
      );
      await notifications.processOutboxEvent(outbox.rows[0]!.id);
      const delivered = await pool.query<{ userId: string; count: string }>(
        `SELECT user_id AS "userId", COUNT(*)::text AS count
           FROM notifications
          WHERE event_type = 'service_request.created'
            AND metadata->>'resourceId' = $1
          GROUP BY user_id`,
        [targetedRequestId],
      );
      expect(delivered.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userId: target.id, count: '1' }),
          expect.objectContaining({ userId: admin.id, count: '1' }),
        ]),
      );
      expect(delivered.rows).toHaveLength(2);

      const targetInbox = await request(app)
        .get('/api/v1/marketplace/provider/inbox')
        .set(auth(target.token));
      const unrelatedInbox = await request(app)
        .get('/api/v1/marketplace/provider/inbox')
        .set(auth(unrelated.token));
      expect(targetInbox.body.data.some((row: { id: string }) => row.id === targetedRequestId)).toBe(true);
      expect(unrelatedInbox.body.data.some((row: { id: string }) => row.id === targetedRequestId)).toBe(false);

      await pool.query(
        `UPDATE specialized_profiles SET verification_status = 'suspended' WHERE id = $1`,
        [target.profileId],
      );
      const suspendedInbox = await request(app)
        .get('/api/v1/marketplace/provider/inbox')
        .set(auth(unrelated.token));
      expect(suspendedInbox.body.data.some((row: { id: string }) => row.id === targetedRequestId)).toBe(false);

      await expect(
        pool.query('DELETE FROM specialized_profiles WHERE id = $1', [target.profileId]),
      ).rejects.toMatchObject({ code: '23503' });
      const history = await pool.query(
        `SELECT id FROM service_request_history WHERE service_request_id = $1`,
        [targetedRequestId],
      );
      const retainedTarget = await pool.query(
        `SELECT targeted_provider_profile_id
           FROM service_requests WHERE id = $1`,
        [targetedRequestId],
      );
      expect(history.rowCount).toBeGreaterThan(0);
      expect(retainedTarget.rows[0]?.targeted_provider_profile_id).toBe(target.profileId);
      const customerHistory = await request(app)
        .get(`/api/v1/marketplace/requests/${targetedRequestId}`)
        .set(auth(customer.token));
      expect(customerHistory.status).toBe(200);
      expect(customerHistory.body.data.targetedProviderProfileId).toBe(target.profileId);

      const general = await request(app)
        .post('/api/v1/marketplace/requests')
        .set(auth(customer.token))
        .send({
          categoryId: 'clean_home',
          description: 'Please clean my two bedroom apartment before move in',
          details: { rooms: 2, frequency: 'one_time' },
          savedLocationId: customer.savedLocationId,
        });
      expect(general.status).toBe(201);
      const generalEvent = await pool.query(
        `SELECT id FROM notification_outbox WHERE idempotency_key = $1`,
        [`service_request.created:${general.body.data.id}`],
      );
      expect(generalEvent.rowCount).toBe(0);
    expect(q2.status).toBe(201);
    const liveQuotation = q2.body.data.quotations.find((q: { status: string }) => q.status === 'revised' || q.status === 'submitted');
    const acceptedQuotationId = q2.body.data.quotations[q2.body.data.quotations.length - 1].id as string;
    expect(q2.body.data.quotations.length).toBe(2);
    expect(liveQuotation).toBeTruthy();

    // Customer accepts the latest quotation.
    const accepted = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/quotations/${acceptedQuotationId}/accept`)
      .set(auth(customer.token))
      .send({});
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('accepted');
    expect(accepted.body.data.assignedProviderId).toBe(provider.profileId);
    const statuses = accepted.body.data.quotations.map((q: { status: string }) => q.status);
    expect(statuses).toContain('accepted');
    expect(statuses).toContain('superseded');

    const acceptanceEvent = await pool.query<{ id: string; recipientUserIds: string[] }>(
      `SELECT id, recipient_user_ids AS "recipientUserIds"
         FROM notification_outbox
        WHERE idempotency_key = $1`,
      [`service_request.accepted:${requestId}`],
    );
    expect(acceptanceEvent.rows[0]?.recipientUserIds).toEqual(
      expect.arrayContaining([customer.id, provider.id]),
    );
    await notifications.processOutboxEvent(acceptanceEvent.rows[0]!.id);
    const deliveredNotifications = await pool.query<{
      userId: string;
      channel: string;
      deepLink: string | null;
    }>(
      `SELECT n.user_id AS "userId", nda.channel,
              n.metadata->>'deepLink' AS "deepLink"
         FROM notifications n
         JOIN notification_delivery_attempts nda ON nda.notification_id = n.id
        WHERE n.event_type = 'service_request.accepted'
          AND n.metadata->>'resourceId' = $1`,
      [requestId],
    );
    expect(deliveredNotifications.rows.map((row) => row.userId)).toEqual(
      expect.arrayContaining([customer.id, provider.id]),
    );
    expect(deliveredNotifications.rows.every((row) => row.channel === 'in_app')).toBe(true);
    expect(deliveredNotifications.rows.every((row) => row.deepLink?.endsWith(requestId))).toBe(true);

    const [firstClaims, secondClaims] = await Promise.all([
      marketplaceRepository.claimOperationsHandoffs(1000),
      marketplaceRepository.claimOperationsHandoffs(1000),
    ]);
    expect(
      [...firstClaims, ...secondClaims].filter((handoff) => handoff.requestId === requestId),
    ).toHaveLength(1);

    // Simulate process interruption after the claim; a restarted worker must
    // recover the expired lease and create the operational job exactly once.
    await pool.query(
      `UPDATE marketplace_operations_handoffs
          SET locked_at = NOW() - INTERVAL '6 minutes'
        WHERE service_request_id = $1 AND status = 'processing'`,
      [requestId],
    );
    await startMarketplaceHandoffWorker(pino({ level: 'silent' }));
    await stopMarketplaceHandoffWorker();
    const recoveredHandoff = await marketplaceRepository.getOperationsHandoff(requestId);
    expect(recoveredHandoff?.status).toBe('completed');

    const assignedInbox = await request(app)
      .get('/api/v1/marketplace/provider/inbox')
      .set(auth(provider.token));
    expect(assignedInbox.body.data.some((r: { id: string }) => r.id === requestId)).toBe(true);

    const cannotCancelAccepted = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/cancel`)
      .set(auth(customer.token))
      .send({ reason: 'Too late' });
    expect(cannotCancelAccepted.status).toBe(409);

    // A provider retry after worker recovery must return the same job.
    const operationsJob = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/operations-job`)
      .set(auth(provider.token));
    expect(operationsJob.status).toBe(201);
    expect(operationsJob.body.data.workflow).toBe('cleaning');
    expect(operationsJob.body.data.status).toBe('confirmed');

    const repeatedCreate = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/operations-job`)
      .set(auth(provider.token));
    expect(repeatedCreate.status).toBe(201);
    expect(repeatedCreate.body.data.id).toBe(operationsJob.body.data.id);

    await pool.query(
      `UPDATE marketplace_operations_handoffs
          SET status = 'permanent_failure', last_error = 'Simulated operator recovery'
        WHERE service_request_id = $1`,
      [requestId],
    );
    const deniedRecoveryList = await request(app)
      .get('/api/v1/marketplace/operations-handoffs/failed')
      .set(auth(customer.token));
    expect(deniedRecoveryList.status).toBe(403);

    await pool.query(
      `INSERT INTO role_assignments (user_id, role_id, scope, assigned_by)
       VALUES ($1, 'super_admin', 'global', $1)`,
      [provider.id],
    );
    await invalidateUserPermissionCache(provider.id);
    const failedHandoffs = await request(app)
      .get('/api/v1/marketplace/operations-handoffs/failed')
      .set(auth(provider.token))
      .query({ limit: 10, offset: 0 });
    expect(failedHandoffs.status).toBe(200);
    expect(failedHandoffs.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          requestId,
          status: 'permanent_failure',
          providerProfileId: provider.profileId,
        }),
      ]),
    );
    const requeued = await request(app)
      .post(`/api/v1/marketplace/operations-handoffs/${requestId}/requeue`)
      .set(auth(provider.token))
      .send({ reason: 'Provider configuration has been corrected' });
    expect(requeued.status).toBe(200);
    expect(requeued.body.data.status).toBe('pending');
    const recoveryHistory = await pool.query<{ changedBy: string; changeReason: string }>(
      `SELECT changed_by AS "changedBy", change_reason AS "changeReason"
         FROM service_request_history
        WHERE service_request_id = $1 AND action = 'operations_handoff_requeued'`,
      [requestId],
    );
    expect(recoveryHistory.rows).toEqual([
      {
        changedBy: provider.id,
        changeReason: 'Provider configuration has been corrected',
      },
    ]);
    await startMarketplaceHandoffWorker(pino({ level: 'silent' }));
    await stopMarketplaceHandoffWorker();
    expect((await marketplaceRepository.getOperationsHandoff(requestId))?.status).toBe('completed');

    const customerDetail = await request(app)
      .get(`/api/v1/marketplace/requests/${requestId}`)
      .set(auth(customer.token));
    expect(customerDetail.status).toBe(200);
    expect(customerDetail.body.data.operationsJob).toEqual(operationsJob.body.data);
    expect(customerDetail.body.data.operationsJob.customerConfirmationStatus).toBe('pending');

    const otherProvider = await newProvider('cleaning_service_provider');
    const unauthorizedCreate = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/operations-job`)
      .set(auth(otherProvider.token));
    expect(unauthorizedCreate.status).toBe(403);
  }, 60_000);

  it('creates only one request when a client retries with the same idempotency key', async () => {
    const customer = await createCustomer();
    const body = {
      idempotencyKey: `marketplace-retry-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      categoryId: 'clean_home',
      description: 'Please clean the living room and kitchen',
      savedLocationId: customer.savedLocationId,
    };
    const first = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send(body);
    const retry = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send(body);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.data.id).toBe(first.body.data.id);

    const differentPayload = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({ ...body, description: 'Please clean the bedrooms and hallway instead' });
    expect(differentPayload.status).toBe(409);
  });

  it('creates only one request for concurrent submissions with the same idempotency key', async () => {
    const customer = await createCustomer();
    const body = {
      idempotencyKey: `marketplace-concurrent-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      categoryId: 'clean_home',
      description: 'Please clean the kitchen and living room',
      savedLocationId: customer.savedLocationId,
    };

    const [first, retry] = await Promise.all([
      request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send(body),
      request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send(body),
    ]);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.data.id).toBe(first.body.data.id);
  });

  it('rejects unauthorized and signature-mismatched Marketplace attachments before storage', async () => {
    const customer = await createCustomer();
    const otherCustomer = await createCustomer();
    const provider = await newProvider('cleaning_service_provider');
    const createdRequest = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({
        categoryId: 'clean_home',
        description: 'Please clean the living room and kitchen',
        savedLocationId: customer.savedLocationId,
      });
    expect(createdRequest.status).toBe(201);
    const requestId = createdRequest.body.data.id as string;
    const pdf = Buffer.from('%PDF-1.7\nMarketplace attachment');

    const otherCustomerUpload = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/attachments`)
      .set(auth(otherCustomer.token))
      .attach('file', pdf, { filename: 'proof.pdf', contentType: 'application/pdf' });
    expect(otherCustomerUpload.status).toBe(403);

    const providerUpload = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/attachments`)
      .set(auth(provider.token))
      .attach('file', pdf, { filename: 'proof.pdf', contentType: 'application/pdf' });
    expect(providerUpload.status).toBe(403);

    const invalidSignature = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/attachments`)
      .set(auth(customer.token))
      .attach('file', Buffer.from('not a PDF'), {
        filename: 'proof.pdf',
        contentType: 'application/pdf',
      });
    expect(invalidSignature.status).toBe(400);

    const attachment = await pool.query<{ id: string }>(
      `INSERT INTO service_request_attachments
         (service_request_id, document_id, uploaded_by, storage_key, file_name, mime_type, file_size, file_hash)
       VALUES ($1, gen_random_uuid(), $2, 'marketplace/private-test', 'proof.pdf',
               'application/pdf', 32, repeat('a', 64))
       RETURNING id`,
      [requestId, customer.id],
    );
    const unauthorizedDownload = await request(app)
      .get(`/api/v1/marketplace/attachments/${attachment.rows[0]!.id}/download`)
      .set(auth(otherCustomer.token));
    expect(unauthorizedDownload.status).toBe(403);
  });

  it('4. single-winner acceptance under concurrency (one 200, one 409)', async () => {
    const customer = await createCustomer();
    const p1 = await newProvider();
    const p2 = await newProvider();
    for (const p of [p1, p2]) {
      await request(app).post('/api/v1/provider/services').set(auth(p.token)).send({
        profileId: p.profileId, domain: 'cleaning', categoryId: 'clean_home', title: 'Cleaning', status: 'active',
      });
    }

    const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'clean_home',
      description: 'Clean the kitchen and living room this afternoon',
      details: { rooms: 2 },
      savedLocationId: customer.savedLocationId,
    });
    const requestId = created1.body.data.id as string;

    const mkQuote = (p: Session & { profileId: string }, amount: number) =>
      request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(p.token)).send({
        profileId: p.profileId,
        items: [{ description: 'Repair', quantity: 1, unitPrice: amount, amount }],
        subtotalAmount: amount,
        totalAmount: amount,
        validUntil: future,
        terms: 'Cash on completion',
      });

    const r1 = await mkQuote(p1, 3000);
    const r2 = await mkQuote(p2, 3500);
    const q1 = r1.body.data.quotations[r1.body.data.quotations.length - 1].id as string;
    const q2 = r2.body.data.quotations[r2.body.data.quotations.length - 1].id as string;

    const [a1, a2] = await Promise.all([
      request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${q1}/accept`).set(auth(customer.token)).send({}),
      request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${q2}/accept`).set(auth(customer.token)).send({}),
    ]);
    expect([a1.status, a2.status].sort()).toEqual([200, 409]);
  });

  it('5. isolates customers and non-providers', async () => {
    const owner = await createCustomer();
    const other = await createCustomer();
    const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(owner.token)).send({
      categoryId: 'clean_home',
      description: 'Please clean the living room and kitchen',
      savedLocationId: owner.savedLocationId,
    });
    const requestId = created1.body.data.id as string;

    const forbidden = await request(app).get(`/api/v1/marketplace/requests/${requestId}`).set(auth(other.token));
    expect(forbidden.status).toBe(403);

    const nonProviderInbox = await request(app).get('/api/v1/marketplace/provider/inbox').set(auth(other.token));
    expect(nonProviderInbox.status).toBe(403);
  });

  it('6. customer can cancel an open request', async () => {
    const customer = await createCustomer();
    const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'clean_home',
      description: 'Please clean the living room and kitchen',
      savedLocationId: customer.savedLocationId,
    });
    const requestId = created1.body.data.id as string;
    const cancelled = await request(app).post(`/api/v1/marketplace/requests/${requestId}/cancel`).set(auth(customer.token)).send({ reason: 'Changed plans' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('cancelled');
    expect(cancelled.body.data.cancellationReason).toBe('Changed plans');
  });

  it('7. exposes the four mandatory categories as separate selectable categories', async () => {
    const { token } = await createCustomer();
    const res = await request(app).get('/api/v1/marketplace/categories').set(auth(token));
    expect(res.status).toBe(200);
    const ids = res.body.data.categories.map((c: { id: string }) => c.id);
    expect(ids).toContain('wifi_installation');
    expect(ids).toContain('internet_installation');
    expect(ids).toContain('solar_installation');
    expect(ids).toContain('painting_decoration');
    // Wi-Fi and Internet are distinct categories (not merged).
    expect('wifi_installation').not.toBe('internet_installation');
  });

  it('8. enforces strict category-specific details (wifi rejects solar keys)', async () => {
    const customer = await createCustomer();
    // Wi-Fi category with a solar-only key must be rejected.
    const bad = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'wifi_installation',
      description: 'Install mesh wifi across the house',
      details: { propertyUse: 'residential', powerRequirementsKw: 5 },
    });
    expect(bad.status).toBe(400);

    // Valid Wi-Fi details are accepted.
    const ok = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'wifi_installation',
      description: 'Troubleshoot a mesh Wi-Fi connection across the house',
      details: {
        propertyUse: 'residential',
        propertyType: 'apartment',
        rooms: 3,
        coverageAreaSqM: 120,
        existingEquipment: 'Old single router',
        jobType: 'troubleshooting',
        preferredDate: '2026-12-01',
        notes: 'Ground floor unit',
      },
      savedLocationId: customer.savedLocationId,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.details.jobType).toBe('troubleshooting');
  });

  it('9. blocks property-dependent solar and painting requests for House Seekers', async () => {
    const { token } = await createCustomer();
    const solar = await request(app).post('/api/v1/marketplace/requests').set(auth(token)).send({
      categoryId: 'solar_installation',
      description: 'Install a 5kW solar system with battery backup',
      details: {
        propertyUse: 'residential',
        jobType: 'new_installation',
        powerRequirementsKw: 5,
        existingInverterBatteryPanel: 'None',
        preferredDate: '2026-12-05',
      },
    });
    expect(solar.status).toBe(403);

    const painting = await request(app).post('/api/v1/marketplace/requests').set(auth(token)).send({
      categoryId: 'painting_decoration',
      description: 'Repaint interior walls and install wallpaper in the lounge',
      details: {
        surface: 'interior',
        propertyType: 'house',
        rooms: 4,
        surfacePreparation: 'Sand and prime',
        finishType: 'wallpaper',
      },
    });
    expect(painting.status).toBe(403);
  });

  it('10. Pest Control category uses strict pest-specific details', async () => {
    const { token } = await createCustomer();
    const bad = await request(app).post('/api/v1/marketplace/requests').set(auth(token)).send({
      categoryId: 'pest_control_general',
      description: 'Inspect suspected termites',
      details: { pestType: 'termite', severity: 'extreme', unknownField: true },
    });
    expect(bad.status).toBe(400);

    const valid = await request(app).post('/api/v1/marketplace/requests').set(auth(token)).send({
      categoryId: 'pest_control_general',
      description: 'Inspect suspected termites',
      details: {
        pestType: 'termite',
        affectedAreas: 'Roof and kitchen',
        severity: 'high',
        propertyOccupied: true,
        treatmentType: 'inspection',
        preferredDate: '2026-12-20',
      },
    });
    expect(valid.status).toBe(403);
  });

  it('11. blocks tenant and landlord requests without verified property context', async () => {
    for (const role of ['tenant', 'landlord']) {
      const { id, token } = await registerUser(role);
      created.users.push(id);
      const response = await request(app)
        .post('/api/v1/marketplace/requests')
        .set(auth(token))
        .send({
          categoryId: 'clean_home',
          description: 'Please clean the living room and kitchen',
        });
      expect(response.status).toBe(403);
    }
  });

  it('12. rejects client-supplied property ids because requests are not property-linked', async () => {
    const customer = await createCustomer();
    const response = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({
        categoryId: 'clean_home',
        description: 'Please clean the living room and kitchen',
        savedLocationId: customer.savedLocationId,
        propertyId: '11111111-1111-4111-8111-111111111111',
      });
    expect(response.status).toBe(400);
  });

  it('13. blocks acceptance and provider start for legacy unscoped tenant requests', async () => {
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const provider = await newProvider();
    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO service_requests
         (category_id, domain, customer_user_id, status, description, details,
          assigned_provider_id, created_by)
       VALUES ('clean_home', 'cleaning', $1, 'quoted', 'Legacy unscoped request',
               '{}'::jsonb, $2, $1)
       RETURNING id`,
      [tenant.id, provider.profileId],
    );
    const requestId = inserted.rows[0]!.id;

    const acceptance = await request(app)
      .post(
        `/api/v1/marketplace/requests/${requestId}/quotations/11111111-1111-4111-8111-111111111111/accept`,
      )
      .set(auth(tenant.token))
      .send({});
    expect(acceptance.status).toBe(403);

    await pool.query(
      `UPDATE service_requests SET status = 'accepted' WHERE id = $1`,
      [requestId],
    );
    const operation = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/operations-job`)
      .set(auth(provider.token));
    expect(operation.status).toBe(403);
  });

  it('14. scopes providers to exact categories and hides customer/competitor details until assignment', async () => {
    const customer = await createCustomer();
    const first = await newProvider();
    const second = await newProvider();

    for (const provider of [first, second]) {
      const offering = await request(app)
        .post('/api/v1/provider/services')
        .set(auth(provider.token))
        .send({
          profileId: provider.profileId,
          domain: 'cleaning',
          categoryId: 'clean_home',
          title: 'Home cleaning',
          status: 'active',
        });
      expect(offering.status).toBe(201);
    }

    const createdRequest = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({
        categoryId: 'clean_home',
        description: 'Clean a two-bedroom home',
        details: { rooms: 2, accessInstructions: 'Use the rear entrance' },
        savedLocationId: customer.savedLocationId,
        contactName: 'Customer Name',
        contactPhone: '+254700000000',
        contactEmail: 'customer@example.com',
      });
    expect(createdRequest.status).toBe(201);
    const requestId = createdRequest.body.data.id as string;

    const inbox = await request(app)
      .get('/api/v1/marketplace/provider/inbox')
      .set(auth(first.token));
    const inboxRequest = inbox.body.data.find((item: { id: string }) => item.id === requestId);
    expect(inboxRequest).toBeTruthy();
    expect(inboxRequest.savedLocationId).toBeNull();
    expect(inboxRequest.serviceAddress).toBeNull();
    expect(inboxRequest.serviceLatitude).toBeNull();
    expect(inboxRequest.contactName).toBeNull();
    expect(inboxRequest.contactPhone).toBeNull();
    expect(inboxRequest.contactEmail).toBeNull();
    expect(inboxRequest.details.accessInstructions).toBeUndefined();

    const quotationBody = (provider: Session & { profileId: string }, amount: number) => ({
      profileId: provider.profileId,
      currency: 'KES',
      items: [{ description: 'Home cleaning', quantity: 1, unitPrice: amount, amount }],
      subtotalAmount: amount,
      totalAmount: amount,
      validUntil: future,
    });
    const firstQuote = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`)
      .set(auth(first.token))
      .send(quotationBody(first, 4000));
    const secondQuote = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`)
      .set(auth(second.token))
      .send(quotationBody(second, 4500));
    expect(firstQuote.status).toBe(201);
    expect(secondQuote.status).toBe(201);

    const providerDetail = await request(app)
      .get(`/api/v1/marketplace/provider/requests/${requestId}`)
      .set(auth(first.token));
    expect(providerDetail.status).toBe(200);
    expect(providerDetail.body.data.quotations).toHaveLength(1);
    expect(providerDetail.body.data.quotations[0].providerProfileId).toBe(first.profileId);
    expect(providerDetail.body.data.contactPhone).toBeNull();

    const ownQuotationId = firstQuote.body.data.quotations[0].id as string;
    const accepted = await request(app)
      .post(`/api/v1/marketplace/requests/${requestId}/quotations/${ownQuotationId}/accept`)
      .set(auth(customer.token))
      .send({});
    expect(accepted.status).toBe(200);

    const assignedDetail = await request(app)
      .get(`/api/v1/marketplace/provider/requests/${requestId}`)
      .set(auth(first.token));
    expect(assignedDetail.status).toBe(200);
    expect(assignedDetail.body.data.contactPhone).toBe('+254700000000');
    expect(assignedDetail.body.data.quotations).toHaveLength(1);

    const wrongCategory = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(customer.token))
      .send({
        categoryId: 'clean_deep',
        description: 'Deep clean the home',
        savedLocationId: customer.savedLocationId,
      });
    expect(wrongCategory.status).toBe(201);
    const wrongCategoryId = wrongCategory.body.data.id as string;

    const inaccessible = await request(app)
      .get(`/api/v1/marketplace/provider/requests/${wrongCategoryId}`)
      .set(auth(first.token));
    expect(inaccessible.status).toBe(403);
    const wrongCategoryQuote = await request(app)
      .post(`/api/v1/marketplace/provider/requests/${wrongCategoryId}/quotations`)
      .set(auth(first.token))
      .send(quotationBody(first, 5000));
    expect(wrongCategoryQuote.status).toBe(403);
  });
});