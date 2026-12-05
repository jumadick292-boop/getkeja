import { describe, expect, it, vi } from 'vitest';

describe('PostgreSQL test pool reset guard', () => {
  it('rejects resetPool in test mode before replacing the pool when isolation is missing', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'test';
    delete process.env.TEST_DATABASE_URL;
    delete process.env.TEST_DATABASE_ISOLATED;
    const module = await import('./pool.js');
    expect(() => module.resetPool()).toThrow(/TEST_DATABASE_URL is required|TEST_DATABASE_ISOLATED=true/);
  });

  it('rejects resetPool connectionString overrides in test mode', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'test';
    process.env.TEST_DATABASE_URL = 'postgresql://test:test@127.0.0.1:55439/phase7_task2';
    process.env.TEST_DATABASE_ISOLATED = 'true';
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    const module = await import('./pool.js');
    expect(() => module.resetPool({ connectionString: 'postgresql://test:test@127.0.0.1:55439/other-db' }))
      .toThrow(/may not override the isolated connectionString/);
  });

  it('accepts resetPool in test mode with an explicitly disposable target', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'test';
    process.env.TEST_DATABASE_URL = 'postgresql://test:test@127.0.0.1:55439/phase7_task2';
    process.env.TEST_DATABASE_ISOLATED = 'true';
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    const module = await import('./pool.js');
    expect(() => module.resetPool()).not.toThrow();
  });
});
