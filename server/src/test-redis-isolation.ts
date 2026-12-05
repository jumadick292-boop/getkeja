import type { Redis } from 'ioredis';
import { resolveIsolatedTestRedisUrl } from './test-infrastructure-safety.js';

export function assertDestructiveRedisTarget(
  environment: NodeJS.ProcessEnv,
): string {
  return resolveIsolatedTestRedisUrl(environment);
}

export async function clearTestRunRedisKeys(
  redis: Redis,
  namespace: string,
): Promise<void> {
  if (!/^test-run:[A-Za-z0-9_-]+$/.test(namespace)) {
    throw new Error('Redis test cleanup namespace must use test-run:<run-id>.');
  }

  let cursor = '0';
  do {
    const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', `${namespace}:*`, 'COUNT', 250);
    cursor = nextCursor;
    if (keys.length > 0) await redis.del(...keys);
  } while (cursor !== '0');
}

export function rejectRedisFlushCommand(command: string): never {
  throw new Error(`Redis destructive command ${command.toUpperCase()} is prohibited in test setup.`);
}
