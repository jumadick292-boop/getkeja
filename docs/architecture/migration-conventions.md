# Database Migration Conventions — GetKeja Backend

## 1. Location and tooling

- Migrations: `server/src/db/migrations/NNN_descriptive_name.sql`
- Runner: `server/src/db/migrate.ts`
- CLI: `npm run migrate` (up), `npm run migrate:status`, `npm run migrate:create <name>`
- Tracking table: `_migrations(id SERIAL PK, name VARCHAR UNIQUE, checksum VARCHAR, applied_at TIMESTAMPTZ)`

## 2. File format

- Filename: exactly three digits, underscore, slug, `.sql` (validated by regex `^(\d+)_(.+)\.sql$`).
- Each file begins with a header comment: `-- Migration: NNN_name` and `-- Description: ...`.
- SQL is executed as-is inside a single transaction per migration (`BEGIN` … `COMMIT`).
- Use `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DROP TRIGGER IF EXISTS` / `CREATE OR REPLACE FUNCTION` patterns so files are idempotent in form (though applied migrations must never be edited).

## 3. Safety rules

- Checksum (SHA-256 of file contents) is stored at apply time; `migrate:status` reports drift if an applied file changed on disk — drift blocks further migration.
- Migrations run one at a time, each in its own transaction; failure rolls back that migration and stops.
- `migrate:status` is read-only and does not create `_migrations` when it is absent. The explicit `up` command creates the ledger after validating its target.
- Migration scripts do not load `.env`. Set `DATABASE_URL`, `MIGRATION_TARGET_KIND`, and `MIGRATION_TARGET_CONFIRM` explicitly. The CLI prints only the sanitized `host:port/database` before connecting and verifies `current_database()` before status or migration work.
- Disposable-test migrations require `MIGRATION_TARGET_KIND=disposable-test`, `TEST_DATABASE_ISOLATED=true`, a non-default PostgreSQL port, and (when provided) exact equality between `DATABASE_URL` and `TEST_DATABASE_URL`. Developer/shared ports 5432 and 5433 and known shared database names are refused.
- Example for a disposable local database (replace the values and confirmation with the intended target):

  ```sh
  DATABASE_URL='postgresql://test-user:test-password@127.0.0.1:55434/phase7_close_test' \\
  MIGRATION_TARGET_KIND=disposable-test \\
  MIGRATION_TARGET_CONFIRM='127.0.0.1:55434/phase7_close_test' \\
  TEST_DATABASE_URL='postgresql://test-user:test-password@127.0.0.1:55434/phase7_close_test' \\
  TEST_DATABASE_ISOLATED=true npm run migrate
  ```

- Production migrations additionally require `ALLOW_PRODUCTION_MIGRATIONS=true`; credentials are never printed by the CLI.
- Never edit or renumber an applied migration. New schema changes always add a new numbered file (`Math.max(existing) + 1`, zero-padded to 3 digits).
- Migration `177_profile_sourced_role_assignments.sql` is currently the latest numbered migration.

## 4. Status

- 81 migrations total, all applied, 0 pending, no drift (validated against the local PostgreSQL on port 5433).
