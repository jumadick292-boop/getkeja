import { Pool, type PoolConfig, type ClientBase } from 'pg';
import type { Logger } from 'pino';
import { resolveIsolatedTestDatabaseUrl } from '../test-infrastructure-safety.js';

let poolInstance: Pool | null = null;
let poolConfig: PoolConfig | null = null;
let databaseLogger: Logger | undefined;

function createPoolConfig(): PoolConfig {
  if (process.env.NODE_ENV === 'test') {
    const testDatabaseUrl = resolveIsolatedTestDatabaseUrl(process.env);
    if (process.env.DATABASE_URL !== testDatabaseUrl) {
      throw new Error('Test PostgreSQL requires DATABASE_URL to exactly match TEST_DATABASE_URL.');
    }
    return {
      connectionString: testDatabaseUrl,
      max: Number(process.env.DB_POOL_MAX ?? 20),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    };
  }
  return {
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX ?? 20),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  };
}

export function getPool(): Pool {
  if (!poolInstance) {
    poolConfig = createPoolConfig();
    poolInstance = new Pool(poolConfig);
    poolInstance.on('error', (err) => {
      if (databaseLogger) {
        databaseLogger.error({ err }, 'unexpected database pool error');
      } else {
        console.error('[db] unexpected pool error', err);
      }
    });
  }
  return poolInstance;
}

export function resetPool(newConfig?: Partial<PoolConfig>): void {
  if (process.env.NODE_ENV === 'test') {
    resolveIsolatedTestDatabaseUrl(process.env);
  }
  if (poolInstance) {
    poolInstance.end();
    poolInstance = null;
  }
  if (newConfig) {
    if (process.env.NODE_ENV === 'test' && newConfig.connectionString) {
      throw new Error('Test PostgreSQL pool reset may not override the isolated connectionString.');
    }
    poolConfig = { ...createPoolConfig(), ...newConfig };
  } else {
    poolConfig = createPoolConfig();
  }
  poolInstance = new Pool(poolConfig);
  poolInstance.on('error', (err) => {
    if (databaseLogger) {
      databaseLogger.error({ err }, 'unexpected database pool error');
    } else {
      console.error('[db] unexpected pool error', err);
    }
  });
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const instance = getPool();
    const value = instance[prop as keyof Pool];
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export async function initializeDatabase(logger?: Logger): Promise<void> {
  databaseLogger = logger?.child({ component: 'database' });
  const instance = getPool();
  const client = await instance.connect();
  try {
    await client.query('SELECT 1');
    databaseLogger?.info('database connected');
  } finally {
    client.release();
  }
}

export async function closeDatabase(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}

export type { ClientBase };