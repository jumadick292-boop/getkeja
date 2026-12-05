import { describe, expect, it, vi } from 'vitest';
import { clearTestRunRedisKeys, rejectRedisFlushCommand } from './test-redis-isolation.js';
import { getNamespacedTestRedisKey, getRedisClient, closeRedis } from './db/redis.js';
import { resolveIsolatedTestRedisUrl } from './test-infrastructure-safety.js';

describe('test Redis isolation', () => {
  it('refuses shared Redis and missing isolation flags', () => {
    expect(() => resolveIsolatedTestRedisUrl({ TEST_REDIS_URL: 'redis://127.0.0.1:6379/0', TEST_REDIS_ISOLATED: 'true' })).toThrow(/6379/);
    expect(() => resolveIsolatedTestRedisUrl({ TEST_REDIS_URL: 'redis://127.0.0.1:56386/0' })).toThrow(/TEST_REDIS_ISOLATED=true/);
  });

  it('rejects FLUSHALL and FLUSHDB commands', () => {
    expect(() => rejectRedisFlushCommand('flushall')).toThrow(/FLUSHALL.*prohibited/);
    expect(() => rejectRedisFlushCommand('flushdb')).toThrow(/FLUSHDB.*prohibited/);
  });

  it('clears only keys owned by the current run namespace', async () => {
    let cursorCalls = 0;
    const redis = {
      scan: vi.fn(async (cursor: string) => {
        cursorCalls++;
        return cursorCalls === 1
          ? ['0', ['test-run:run-a:key-1', 'test-run:run-a:key-2']]
          : ['0', []];
      }),
      del: vi.fn(async (...keys: string[]) => keys.length),
    };

    await clearTestRunRedisKeys(redis as any, 'test-run:run-a');

    expect(redis.del).toHaveBeenCalledWith('test-run:run-a:key-1', 'test-run:run-a:key-2');
  });

  it('prefixes application Redis keys under the test-run namespace', () => {
    expect(getNamespacedTestRedisKey('test-run:run-a', 'auth:session')).toBe('test-run:run-a:auth:session');
    expect(getNamespacedTestRedisKey('test-run:run-a', 'test-run:run-a:auth:session')).toBe('test-run:run-a:auth:session');
  });

  it('rejects cleanup without a run-owned namespace', async () => {
    await expect(clearTestRunRedisKeys({ scan: vi.fn(), del: vi.fn() } as any, 'shared-db')).rejects.toThrow(/test-run:<run-id>/);
  });

  it('namespaces real Redis writes and blocks flush commands', async () => {
    const redis = getRedisClient();
    const namespace = process.env.TEST_REDIS_NAMESPACE!;

    await redis.set('adversarial:single', 'one');
    await redis.mset('adversarial:a', 'A', 'adversarial:b', 'B');
    await redis.pipeline()
      .set('adversarial:pipeline', 'P')
      .get('adversarial:pipeline')
      .exec();
    await redis.eval('return redis.call("SET", KEYS[1], ARGV[1])', 1, 'adversarial:lua', 'L');

    expect(await redis.get('adversarial:single')).toBe('one');
    expect(await redis.mget('adversarial:a', 'adversarial:b')).toEqual(['A', 'B']);
    expect(await redis.get('adversarial:pipeline')).toBe('P');
    expect(await redis.get('adversarial:lua')).toBe('L');

    const direct = (redis as any);
    expect(() => direct.flushdb()).toThrow(/forbids FLUSHDB/i);
    expect(() => direct.flushall()).toThrow(/forbids FLUSHALL/i);

    await closeRedis();
  });
});
