import { describe, expect, it } from 'vitest';
import {
  resolveIsolatedTestDatabaseUrl,
  resolveIsolatedTestRedisUrl,
} from './test-infrastructure-safety.js';

describe('isolated test Redis target validation', () => {
  it('refuses to choose a default when TEST_REDIS_URL is missing', () => {
    expect(() => resolveIsolatedTestRedisUrl({ TEST_REDIS_ISOLATED: 'true' } as NodeJS.ProcessEnv))
      .toThrow(/TEST_REDIS_URL is required/);
  });

  it('requires an explicit disposable-instance designation', () => {
    expect(() => resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://127.0.0.1:32769/0',
    } as NodeJS.ProcessEnv)).toThrow(/TEST_REDIS_ISOLATED=true/);
  });

  it('rejects the developer Redis default port even with the designation flag', () => {
    expect(() => resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://localhost:6379/0',
      TEST_REDIS_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toThrow(/port 6379 is refused/);
  });

  it('requires an explicit database number and a Redis URL', () => {
    expect(() => resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://127.0.0.1:32769',
      TEST_REDIS_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toThrow(/explicitly select one Redis database/);
    expect(() => resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'http://127.0.0.1:32769/0',
      TEST_REDIS_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toThrow(/redis:\/\/ or rediss:\/\//);
  });

  it('rejects remote Redis hosts even with an isolation flag', () => {
    expect(() => resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://shared-redis.example.internal:56386/0',
      TEST_REDIS_ISOLATED: 'true',
    })).toThrow(/loopback|disposable Docker/);
  });

  it('accepts loopback or disposable Docker Redis hostnames on dedicated ports', () => {
    expect(resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://127.0.0.1:56386/0',
      TEST_REDIS_ISOLATED: 'true',
    })).toBe('redis://127.0.0.1:56386/0');
    expect(resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: 'redis://get-keja-test-redis:56386/0',
      TEST_REDIS_ISOLATED: 'true',
    })).toBe('redis://get-keja-test-redis:56386/0');
  });

  it('accepts an explicitly designated non-default test target', () => {
    const url = 'redis://127.0.0.1:32769/0';
    expect(resolveIsolatedTestRedisUrl({
      TEST_REDIS_URL: url,
      TEST_REDIS_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toBe(url);
  });

  it('refuses to choose a default PostgreSQL target', () => {
    expect(() => resolveIsolatedTestDatabaseUrl({
      TEST_DATABASE_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toThrow(/TEST_DATABASE_URL is required/);
  });

  it('requires a disposable PostgreSQL designation and rejects developer ports', () => {
    expect(() => resolveIsolatedTestDatabaseUrl({
      TEST_DATABASE_URL: 'postgresql://test:test@127.0.0.1:32768/testdb',
    } as NodeJS.ProcessEnv)).toThrow(/TEST_DATABASE_ISOLATED=true/);
    expect(() => resolveIsolatedTestDatabaseUrl({
      TEST_DATABASE_URL: 'postgresql://test:test@127.0.0.1:5433/getkeja',
      TEST_DATABASE_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toThrow(/developer database ports/);
  });

  it('accepts an explicitly designated non-default PostgreSQL test target', () => {
    const url = 'postgresql://test:test@127.0.0.1:32768/testdb';
    expect(resolveIsolatedTestDatabaseUrl({
      TEST_DATABASE_URL: url,
      TEST_DATABASE_ISOLATED: 'true',
    } as NodeJS.ProcessEnv)).toBe(url);
  });
});
