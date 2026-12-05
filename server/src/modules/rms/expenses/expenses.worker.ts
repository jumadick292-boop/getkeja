// Recurring property expenses worker (Task 14.5).
//
// Idempotent, retry-safe. Generates due recurring expenses as DRAFTS (never
// auto-approved or paid). Concurrency is serialized by a per-schedule row lock and
// a last_generated_key guard; month-end dates are clamped and scheduling uses
// Africa/Nairobi calendar dates. No real provider calls.
import { PgBoss } from 'pg-boss';
import { generateDueExpenses } from './expenses.service.js';

const boss = new PgBoss(process.env.DATABASE_URL || '');
const CRON_QUEUE_NAME = 'recurring-property-expenses';

let initialized = false;

async function initializeBoss(): Promise<void> {
  if (initialized) return;
  await boss.start();
  await boss.createQueue(CRON_QUEUE_NAME);
  initialized = true;
}

export async function processRecurringExpensesCron(): Promise<void> {
  try {
    const result = await generateDueExpenses();
    if (result.created > 0) console.log(`Recurring expenses: ${result.created} draft expense(s) generated`);
  } catch (error) {
    console.error('Recurring expenses job failed:', error instanceof Error ? error.name : 'unknown');
  }
}

export async function startRecurringExpensesWorker(): Promise<void> {
  await initializeBoss();
  await boss.work(CRON_QUEUE_NAME, processRecurringExpensesCron as never);
  // Every 6 hours (6-field cron: second minute hour dom month dow).
  await boss.schedule(CRON_QUEUE_NAME, '0 0 */6 * * *', {});
  console.log('Recurring property expenses worker started');
}

export async function stopRecurringExpensesWorker(): Promise<void> {
  await boss.stop({ graceful: true });
  console.log('Recurring property expenses worker stopped');
}

export { boss };