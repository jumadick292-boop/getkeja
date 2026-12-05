import * as repo from './marketplace.repository.js';
import { processOperationsHandoff } from './marketplace.service.js';
import { HttpError } from '../../shared/errors.js';
import type { Logger } from 'pino';

const POLL_INTERVAL_MS = 15_000;
let timer: NodeJS.Timeout | undefined;
let activeRun: Promise<void> | undefined;
let workerLogger: Logger;

async function processReadyHandoffs(): Promise<void> {
  const handoffs = await repo.claimOperationsHandoffs(10);
  for (const handoff of handoffs) {
    try {
      const job = await processOperationsHandoff(
        handoff.requestId,
        handoff.providerProfileId,
      );
      await repo.completeOperationsHandoff(handoff.requestId, job.id);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      await repo.failOperationsHandoff(
        handoff.requestId,
        handoff.attempts,
        detail,
        error instanceof HttpError && error.status < 500,
      );
      workerLogger.error(
        {
          err: error,
          requestId: handoff.requestId,
          providerProfileId: handoff.providerProfileId,
          attempt: handoff.attempts,
          permanent: error instanceof HttpError && error.status < 500,
        },
        'Marketplace operations handoff failed',
      );
    }
  }
}

function runWithoutOverlap(): void {
  if (activeRun) return;
  activeRun = processReadyHandoffs()
    .catch((error: unknown) => {
      workerLogger.error({ err: error }, 'Marketplace handoff worker failed to claim work');
    })
    .finally(() => {
      activeRun = undefined;
    });
}

export async function startMarketplaceHandoffWorker(logger: Logger): Promise<void> {
  if (timer) return;
  workerLogger = logger;
  runWithoutOverlap();
  timer = setInterval(runWithoutOverlap, POLL_INTERVAL_MS);
  timer.unref();
}

export async function stopMarketplaceHandoffWorker(): Promise<void> {
  if (timer) clearInterval(timer);
  timer = undefined;
  await activeRun;
}
