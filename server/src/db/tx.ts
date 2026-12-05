// Shared database transaction infrastructure.
// All multi-statement unit-of-work work must flow through this helper so
// controllers never manage transactions or raw connections directly.
import { pool } from './pool.js';
import type { PoolClient } from 'pg';

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let releaseError: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[db] transaction rollback failed; preserving original error', rollbackError);
      releaseError = rollbackError instanceof Error
        ? rollbackError
        : new Error('Transaction rollback failed');
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
