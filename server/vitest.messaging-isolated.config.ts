import { defineConfig } from 'vitest/config';
import {
  resolveIsolatedTestDatabaseUrl,
  resolveIsolatedTestRedisUrl,
} from './src/test-infrastructure-safety.js';

// test-setup clears only the selected database on an explicitly isolated Redis.
resolveIsolatedTestRedisUrl(process.env);
resolveIsolatedTestDatabaseUrl(process.env);

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/config/env.test.ts',
      'src/modules/auth/providers/development-code-logger.test.ts',
      'src/modules/auth/providers/email.test.ts',
      'src/modules/auth/providers/sms.test.ts',
      'src/modules/auth/phone-number.test.ts',
      'src/modules/auth/auth.test.ts',
      'src/modules/auth/auth.mfa.test.ts',
      'src/modules/auth/notification.delivery.test.ts',
      'src/modules/auth/notification.test.ts',
    ],
    fileParallelism: false,
    restoreMocks: true,
    setupFiles: ['./src/test-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
