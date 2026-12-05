export type MigrationTargetKind = 'disposable-test' | 'developer' | 'production';

export interface SafeMigrationTarget {
  kind: MigrationTargetKind;
  host: string;
  port: number;
  database: string;
  confirmation: string;
}

const SHARED_DATABASE_NAMES = new Set([
  'getkeja', 'get_keja', 'getkeja_prod', 'getkeja_production', 'production', 'prod', 'developer', 'dev',
]);

export function resolveSafeMigrationTarget(environment: NodeJS.ProcessEnv): SafeMigrationTarget {
  const connectionString = environment.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required. Migration commands do not load .env or choose a default database.');
  }
  const kind = environment.MIGRATION_TARGET_KIND;
  if (kind !== 'disposable-test' && kind !== 'developer' && kind !== 'production') {
    throw new Error('Set MIGRATION_TARGET_KIND to disposable-test, developer, or production explicitly.');
  }
  let target: URL;
  try { target = new URL(connectionString); }
  catch { throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.'); }
  if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use postgres:// or postgresql://.');
  }
  const database = target.pathname.replace(/^\//, '');
  if (!target.hostname || !/^[A-Za-z0-9_-]+$/.test(database)) {
    throw new Error('DATABASE_URL must identify a PostgreSQL host and one database name.');
  }
  const port = Number(target.port || '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DATABASE_URL must use a valid PostgreSQL port.');
  const host = target.hostname.toLowerCase();
  const confirmation = `${host}:${port}/${database}`;
  if (environment.MIGRATION_TARGET_CONFIRM?.trim() !== confirmation) {
    throw new Error(`Migration target confirmation mismatch. Set MIGRATION_TARGET_CONFIRM='${confirmation}'.`);
  }
  if (kind === 'disposable-test') {
    if (port === 5432 || port === 5433 || SHARED_DATABASE_NAMES.has(database.toLowerCase())) {
      throw new Error('Disposable-test migrations refuse the known developer/shared/production database target.');
    }
    if (environment.TEST_DATABASE_URL?.trim() && environment.TEST_DATABASE_URL.trim() !== connectionString) {
      throw new Error('For disposable-test migrations, DATABASE_URL must exactly match TEST_DATABASE_URL.');
    }
    if (environment.TEST_DATABASE_ISOLATED !== 'true') {
      throw new Error('Disposable-test migrations require TEST_DATABASE_ISOLATED=true.');
    }
  }
  if (kind === 'production' && environment.ALLOW_PRODUCTION_MIGRATIONS !== 'true') {
    throw new Error('Production migrations require ALLOW_PRODUCTION_MIGRATIONS=true.');
  }
  return { kind, host, port, database, confirmation };
}

export async function verifyConnectedMigrationTarget(
  pool: { connect: () => Promise<{ query: (sql: string) => Promise<{ rows: Array<{ database: string }> }>; release: () => void }> },
  target: SafeMigrationTarget,
): Promise<void> {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT current_database() AS database');
    if (result.rows[0]?.database !== target.database) {
      throw new Error('Connected PostgreSQL database does not match the confirmed migration target.');
    }
  } finally { client.release(); }
}
