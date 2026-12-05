import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as authRepository from './auth.repository.js';
import { NotificationDeliveryService } from './notification.service.js';

const app = createApp({ nodeEnv: 'test' });
let createdUserId: string | undefined;

async function makeAttempt(eventType: string) {
  const email = `delivery-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
  const registration = await request(app).post('/api/auth/register/email').send({
    firstName: 'Delivery', lastName: 'Test', email,
    password: 'password123', role: 'house_seeker', termsAccepted: true,
  });
  expect(registration.status, JSON.stringify(registration.body)).toBe(201);
  const user = await authRepository.findUserByEmail(email);
  expect(user).toBeDefined();
  createdUserId = user!.id;
  await pool.query('UPDATE users SET email_verified = TRUE WHERE id = $1', [user!.id]);
  await pool.query(
    `UPDATE user_login_identities SET verified_at = NOW() WHERE user_id = $1 AND provider = 'email'`,
    [user!.id],
  );

  const notification = await authRepository.createNotification({
    userId: user!.id,
    organisationId: null,
    eventType,
    category: 'security',
    title: 'Security alert',
    body: 'Security event occurred.',
    metadata: {},
    priority: 'high',
    expiresAt: null,
  });
  await authRepository.createNotificationRecipient({ notificationId: notification.id, userId: user!.id });
  const template = await authRepository.createNotificationTemplate({
    templateKey: `delivery-${eventType}`,
    eventType,
    channel: 'email',
    locale: 'en',
    subject: 'Security alert',
    body: 'Security event occurred.',
    isActive: true,
    version: 1,
    metadata: {},
    createdBy: user!.id,
  });
  expect(template.id).toBeTruthy();
  const attempt = await authRepository.createDeliveryAttempt({
    notificationId: notification.id,
    recipientId: user!.id,
    channel: 'email',
    provider: 'mock',
  });
  return { userId: user!.id, notificationId: notification.id, attemptId: attempt.id };
}

afterEach(async () => {
  if (createdUserId) await pool.query('DELETE FROM users WHERE id = $1', [createdUserId]);
  createdUserId = undefined;
});

describe('durable notification delivery attempts', () => {
  it('atomically claims a delivery once and records the accepted channel', async () => {
    const record = await makeAttempt(`test.delivery.${Date.now()}`);
    const delivery = new NotificationDeliveryService();
    const sendEmail = vi.fn(async () => ({ messageId: 'mock-provider-id' }));
    delivery.emailProvider = { name: 'mock', sendEmail } as never;

    await Promise.all([
      delivery.processAttempt(record.attemptId),
      delivery.processAttempt(record.attemptId),
    ]);

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const attempt = await authRepository.findDeliveryAttemptById(record.attemptId);
    expect(attempt?.status).toBe('delivered');
    expect(attempt?.providerMessageId).toBe('mock-provider-id');
    const recipient = await pool.query<{ delivered_channels: string[] }>(
      'SELECT delivered_channels FROM notification_recipients WHERE notification_id = $1 AND user_id = $2',
      [record.notificationId, record.userId],
    );
    expect(recipient.rows[0]?.delivered_channels).toContain('email');
  });

  it('retries failed delivery on schedule and dead-letters it after the bounded attempts', async () => {
    const record = await makeAttempt(`test.retry.${Date.now()}`);
    const delivery = new NotificationDeliveryService();
    const sendEmail = vi.fn(async () => { throw new Error('mock provider unavailable'); });
    delivery.emailProvider = { name: 'mock', sendEmail } as never;

    await delivery.processAttempt(record.attemptId);
    let attempt = await authRepository.findDeliveryAttemptById(record.attemptId);
    expect(attempt?.status).toBe('pending');
    expect(attempt?.attemptNumber).toBe(2);
    expect(attempt?.nextRetryAt!.getTime()).toBeGreaterThan(Date.now());

    await authRepository.updateDeliveryAttempt(record.attemptId, { nextRetryAt: new Date(Date.now() - 1_000) });
    await delivery.processAttempt(record.attemptId);
    attempt = await authRepository.findDeliveryAttemptById(record.attemptId);
    expect(attempt?.status).toBe('pending');
    expect(attempt?.attemptNumber).toBe(3);

    await authRepository.updateDeliveryAttempt(record.attemptId, { nextRetryAt: new Date(Date.now() - 1_000) });
    await delivery.processAttempt(record.attemptId);
    attempt = await authRepository.findDeliveryAttemptById(record.attemptId);
    expect(attempt?.status).toBe('failed');
    const deadLetter = await pool.query(
      'SELECT id FROM notification_dead_letters WHERE delivery_attempt_id = $1',
      [record.attemptId],
    );
    expect(deadLetter.rowCount).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(3);
  });

  it('dead-letters an expired delivery claim after its attempt budget instead of retrying forever', async () => {
    const record = await makeAttempt(`test.stale.${Date.now()}`);
    await authRepository.updateDeliveryAttempt(record.attemptId, {
      status: 'sent',
      sentAt: new Date(Date.now() - 3 * 60 * 1000),
      attemptNumber: 3,
    });
    const delivery = new NotificationDeliveryService();
    const sendEmail = vi.fn(async () => ({ messageId: 'must-not-send' }));
    delivery.emailProvider = { name: 'mock', sendEmail } as never;

    await delivery.processAttempt(record.attemptId);

    expect(sendEmail).not.toHaveBeenCalled();
    const attempt = await authRepository.findDeliveryAttemptById(record.attemptId);
    expect(attempt?.status).toBe('failed');
    const deadLetter = await pool.query(
      'SELECT id FROM notification_dead_letters WHERE delivery_attempt_id = $1',
      [record.attemptId],
    );
    expect(deadLetter.rowCount).toBe(1);
  });
});
