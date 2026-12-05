import { defineConfig } from 'vitest/config';
import {
  resolveIsolatedTestDatabaseUrl,
  resolveIsolatedTestRedisUrl,
} from './src/test-infrastructure-safety.js';

resolveIsolatedTestRedisUrl(process.env);
resolveIsolatedTestDatabaseUrl(process.env);

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
    restoreMocks: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
