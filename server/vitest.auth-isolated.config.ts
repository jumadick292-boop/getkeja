import { defineConfig } from 'vitest/config';
import {
  resolveIsolatedTestDatabaseUrl,
  resolveIsolatedTestRedisUrl,
} from './src/test-infrastructure-safety.js';

// Use explicitly designated TEST_DATABASE_URL and TEST_REDIS_URL targets for
// disposable services. Test setup clears only the selected Redis database.
resolveIsolatedTestRedisUrl(process.env);
resolveIsolatedTestDatabaseUrl(process.env);

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/modules/auth/auth.test.ts',
      'src/modules/auth/auth.mfa.test.ts',
      'src/modules/auth/crypto.recovery.test.ts',
      'src/modules/moving/task-14-15-driver-accounts.test.ts',
    ],
    fileParallelism: false,
    restoreMocks: true,
    setupFiles: ['./src/test-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
