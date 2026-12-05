import { describe, expect, it, vi } from 'vitest';
import {
  resolveSafeMigrationTarget,
  verifyConnectedMigrationTarget,
} from './migration-target-safety.js';

const disposableUrl = 'postgresql://test:secret@127.0.0.1:55434/phase7_test';
const disposableEnv = {
  DATABASE_URL: disposableUrl,
  MIGRATION_TARGET_KIND: 'disposable-test',
  MIGRATION_TARGET_CONFIRM: '127.0.0.1:55434/phase7_test',
  TEST_DATABASE_URL: disposableUrl,
  TEST_DATABASE_ISOLATED: 'true',
} as NodeJS.ProcessEnv;

describe('migration target safety', () => {
  it('requires an explicitly selected and confirmed target', () => {
    expect(() => resolveSafeMigrationTarget({} as NodeJS.ProcessEnv)).toThrow(/DATABASE_URL is required/);
    expect(() => resolveSafeMigrationTarget({ ...disposableEnv, MIGRATION_TARGET_CONFIRM: '' })).toThrow(/confirmation mismatch/);
  });

  it('refuses developer/shared database ports and names for disposable migrations', () => {
    expect(() => resolveSafeMigrationTarget({
      ...disposableEnv,
      DATABASE_URL: 'postgresql://test:secret@localhost:5433/getkeja',
      MIGRATION_TARGET_CONFIRM: 'localhost:5433/getkeja',
      TEST_DATABASE_URL: 'postgresql://test:secret@localhost:5433/getkeja',
    })).toThrow(/refuse the known developer\/shared\/production/);
  });

  it('does not expose URL credentials in the sanitized target', () => {
    const target = resolveSafeMigrationTarget(disposableEnv);
    expect(target.confirmation).toBe('127.0.0.1:55434/phase7_test');
    expect(JSON.stringify(target)).not.toContain('secret');
  });

  it('checks the connected database name before migration execution', async () => {
    const target = resolveSafeMigrationTarget(disposableEnv);
    const release = vi.fn();
    const query = vi.fn().mockResolvedValue({ rows: [{ database: 'wrong_database' }] });
    const pool = { connect: vi.fn().mockResolvedValue({ query, release }) };
    await expect(verifyConnectedMigrationTarget(pool, target)).rejects.toThrow(/does not match/);
    expect(release).toHaveBeenCalledOnce();
  });
});
