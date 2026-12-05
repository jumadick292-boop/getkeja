import { Pool } from 'pg';
import {
  resolveSafeMigrationTarget,
  verifyConnectedMigrationTarget,
} from '../src/db/migration-target-safety.ts';

const [action, ...args] = process.argv.slice(2);
if (process.env.NODE_ENV !== 'test') {
  throw new Error('The mobile live-auth fixture is available only in test mode.');
}

const target = resolveSafeMigrationTarget(process.env);
if (target.kind !== 'disposable-test') {
  throw new Error('The mobile live-auth fixture requires a disposable test database.');
}

const connectionString = process.env.TEST_DATABASE_URL?.trim();
if (!connectionString || connectionString !== process.env.DATABASE_URL?.trim()) {
  throw new Error('DATABASE_URL must exactly match TEST_DATABASE_URL.');
}

const pool = new Pool({ connectionString, max: 1 });

function requiredArgument(index: number, label: string): string {
  const value = args[index];
  if (!value || value.length > 255) {
    throw new Error(`A valid ${label} is required.`);
  }
  return value;
}

try {
  await verifyConnectedMigrationTarget(pool, target);
  switch (action) {
    case 'cleanup-account': {
      const phone = requiredArgument(0, 'phone');
      const email = requiredArgument(1, 'email');
      await pool.query(
        `DELETE FROM users u
         USING user_login_identities i
         WHERE i.user_id = u.id
           AND ((i.provider = 'phone' AND i.identifier = $1)
             OR (i.provider = 'email' AND i.identifier = $2))`,
        [phone, email],
      );
      break;
    }
    case 'verify-phone': {
      const phone = requiredArgument(0, 'phone');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const users = await client.query(
          `UPDATE users
           SET phone_verified = TRUE, account_status = 'active', updated_at = NOW()
           WHERE id IN (
             SELECT user_id FROM user_login_identities
             WHERE provider = 'phone' AND identifier = $1
           )
           RETURNING id`,
          [phone],
        );
        if (users.rowCount !== 1) {
          throw new Error('The disposable phone account was not found.');
        }
        await client.query(
          `UPDATE user_login_identities
           SET verified_at = NOW(), updated_at = NOW()
           WHERE provider = 'phone' AND identifier = $1`,
          [phone],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      break;
    }
    case 'revocation-state': {
      const phone = requiredArgument(0, 'phone');
      const result = await pool.query(
        `SELECT
           (SELECT COUNT(*)::int
            FROM sessions s
            JOIN user_login_identities i ON i.user_id = s.user_id
            WHERE i.provider = 'phone' AND i.identifier = $1 AND s.revoked_at IS NULL)
             AS "activeSessions",
           (SELECT COUNT(*)::int
            FROM refresh_tokens rt
            JOIN user_login_identities i ON i.user_id = rt.user_id
            WHERE i.provider = 'phone' AND i.identifier = $1
              AND rt.is_revoked = FALSE AND rt.consumed_at IS NULL)
             AS "activeRefreshTokens"`,
        [phone],
      );
      process.stdout.write(JSON.stringify(result.rows[0]));
      break;
    }
    default:
      throw new Error('Choose a supported mobile live-auth fixture operation.');
  }
} finally {
  await pool.end();
}
