import { defineConfig } from 'vitest/config';

// Focused safe config: intentionally omits global test setup, which flushes shared Redis.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/config/env.test.ts', 'src/modules/auth/jwt.service.test.ts', 'src/modules/auth/mfa-policy.test.ts'],
    fileParallelism: false,
    restoreMocks: true,
    testTimeout: 20_000,
  },
});
