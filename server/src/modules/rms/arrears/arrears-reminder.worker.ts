// Arrears reminder worker (Task 14.4.1).
//
// Idempotent, retry-safe. Each tick runs the arrears reminder sweep: invoice
// lifecycle reminders (upcoming/due/overdue milestones), promise-to-pay
// reminders, missed-commitment notices, and resolution notices. Deduplication is
// guaranteed by the unique arrears_reminders.idempotency_key (ON CONFLICT DO
// NOTHING) and the outbox idempotency_key, so repeated/concurrent runs never send
// duplicate notifications. Notification preferences are honoured downstream by
// the notification service. No balances or ledger entries are touched.
import { PgBoss } from 'pg-boss';
import { runReminderSweep, syncPromiseStatuses } from './arrears.service.js';

const boss = new PgBoss(process.env.DATABASE_URL || '');
const CRON_QUEUE_NAME = 'arrears-reminder-sweep';

let initialized = false;

async function initializeBoss(): Promise<void> {
  if (initialized) return;
  await boss.start();
  await boss.createQueue(CRON_QUEUE_NAME);
  initialized = true;
}

export async function processArrearsReminderCron(): Promise<void> {
  try {
    await syncPromiseStatuses();
    const result = await runReminderSweep();
    if (result.created > 0) {
      console.log(`Arrears reminders: ${result.created} reminder(s) generated`);
    }
  } catch (error) {
    // Never leak sensitive data; log a generic message with the error name.
    console.error('Arrears reminder job failed:', error instanceof Error ? error.name : 'unknown');
  }
}

export async function startArrearsReminderWorker(): Promise<void> {
  await initializeBoss();
  await boss.work(CRON_QUEUE_NAME, processArrearsReminderCron as never);
  // Every 6 hours (6-field cron: second minute hour dom month dow).
  await boss.schedule(CRON_QUEUE_NAME, '0 0 */6 * * *', {});
  console.log('Arrears reminder worker started');
}

export async function stopArrearsReminderWorker(): Promise<void> {
  await boss.stop({ graceful: true });
  console.log('Arrears reminder worker stopped');
}

export { boss };