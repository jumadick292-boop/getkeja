// Moving driver compliance expiry reminder worker (Task 14.17).
//
// Idempotent, retry-safe. Each tick sweeps approved driver documents that are
// expiring within 7 days or already expired and enqueues an in-app notification
// to the driver (and the owning company). Deduplication is guaranteed by the
// outbox idempotency_key, so repeated/concurrent runs never send duplicates.
import { PgBoss } from 'pg-boss';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import * as repo from './moving.repository.js';
import { enqueueOutboxEventTransactional, classifyEventType } from '../auth/transactional-outbox.service.js';

const boss = new PgBoss(process.env.DATABASE_URL || '');
const CRON_QUEUE_NAME = 'moving-expiry-sweep';

let initialized = false;

async function initializeBoss(): Promise<void> {
  if (initialized) return;
  await boss.start();
  await boss.createQueue(CRON_QUEUE_NAME);
  initialized = true;
}

export async function runMovingExpirySweep(): Promise<{ sent: number }> {
  const docs = await repo.listDocumentsForExpirySweep();
  let sent = 0;
  const now = Date.now();
  for (const doc of docs) {
    const expired = new Date(doc.expiresAt).getTime() <= now;
    const eventType = expired ? 'driver.document_expired' : 'driver.document_expiring';
    const dateKey = new Date().toISOString().slice(0, 10);
    const idempotencyKey = expired
      ? `${eventType}:${doc.id}`
      : `${eventType}:${doc.id}:${dateKey}`;
    const driver = await repo.findDriver(doc.movingDriverId);
    const recipients: string[] = [];
    if (driver?.userId) recipients.push(driver.userId);
    // Company owners/admins are resolved downstream by the notification service
    // via organisation scope; here we target the driver directly.
    try {
      await transaction(async (client) => {
        await enqueueOutboxEventTransactional(client, {
          idempotencyKey,
          eventType,
          category: 'operational',
          priority: expired ? 'high' : 'normal',
          recipientUserIds: recipients,
          organisationId: driver?.organisationId ?? null,
          resourceType: 'moving_driver_document',
          resourceId: doc.id,
          payload: { documentId: doc.id, documentType: doc.documentType, expiresAt: doc.expiresAt, expired },
          channels: ['in_app'],
          classification: classifyEventType(eventType),
        });
      });
      sent += 1;
    } catch {
      // Swallow per-document errors; the sweep continues.
    }
  }
  return { sent };
}

export async function startMovingExpiryWorker(): Promise<void> {
  if (process.env.MOVING_EXPIRY_WORKER_ENABLED === 'false') return;
  await initializeBoss();
  await boss.work(CRON_QUEUE_NAME, runMovingExpirySweep as never);
  // Every 6 hours.
  await boss.schedule(CRON_QUEUE_NAME, '0 0 */6 * * *', {});
  console.log('Moving expiry reminder worker started');
}

export async function stopMovingExpiryWorker(): Promise<void> {
  await boss.stop({ graceful: true });
  console.log('Moving expiry reminder worker stopped');
}

export { boss };