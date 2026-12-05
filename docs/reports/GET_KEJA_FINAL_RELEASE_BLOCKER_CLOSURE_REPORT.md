# Get Keja — Final Release Blocker Closure Report

## Release decision

**Not ready for deployment.** Owner-borne utility allocations are now held before tenant invoices or journals are created, and the calculation is retained for review. However, the data model cannot link a utility billing run to an approved supplier expense, and there is no supported accounting adjustment workflow for a corrected reading after a bill has posted. The disposable database contained no student inventory to reconcile; this does not establish that production data is clear. The server typecheck also remains unverified because Node exhausted available memory.

Do not treat this report as production-readiness approval.

## Owner-borne utility accounting

The existing accounting path distinguishes tenant recovery from supplier expense recognition:

- Utility tenant recovery uses the existing invoice and ledger path: debit `RENTAL_RECEIVABLE`, credit `UTILITY_INCOME`.
- Approved property expenses use the existing expense/payable path: debit `EXPENSES`, credit `ACCOUNTS_PAYABLE`; supplier payment follows the existing payable workflow.
- Utility provider accounts store provider/account details, not supplier invoices. The provider/account and utility billing schemas do not link a supplier invoice or approved expense to a utility billing run. The general property expense record also does not identify a utility billing run or its billing period.

Consequently, the utility service cannot prove that the supplier's bill has been recognized exactly once or associate an owner allocation with that payable. It must not synthesize an expense, payable, or owner journal.

The service now holds **every newly calculated billing run** because the current model cannot associate it with an approved supplier expense for that property/provider/period. It persists tariff/configuration details, total and owner amounts, and per-tenant/owner allocation previews with an actionable reason. It creates **no tenant invoices, billing allocations, journals, or outbox events** for the held run. Reprocessing returns the same held run. Regression tests cover tenant-only, shared-meter, owner-borne, and tenancy-change calculations and verify no financial posting side effects.

This is a safety barrier, not a completed supplier-expense workflow. No invoice-link schema, accounting workflow, or migration was added. Tenant-only recoveries are also held: the service cannot verify that the supplier bill has been booked before recovery. Because supplier-bill recognition before recovery is required, this is an unresolved acceptance gap and a deployment blocker, not an approved exception.

Evidence: [utility billing service](../../server/src/modules/rms/utilities/utilities.billing.service.ts), [utility regression tests](../../server/src/modules/rms/utilities/utilities.readings.test.ts), [expense service](../../server/src/modules/rms/expenses/expenses.service.ts), [expense schema migration](../../server/src/db/migrations/139_create_property_expenses_accounting.sql), and [utility billing schema migration](../../server/src/db/migrations/212_utility_consumption_billing.sql).

## Legacy student inventory reconciliation

The authoritative mapping remains:

`student_rooms` / `student_beds` → `property_inventory_units` → `rms_unit_id` → RMS `units` → tenancy

Migration 211 validates that mapping and does not infer a mapping from room labels or other ambiguous data. A read-only reconciliation on the disposable database `getkeja_release_closure` returned:

| Entity | Rows found |
|---|---:|
| Student rooms | 0 |
| Student beds | 0 |
| Student-category inventory units | 0 |
| Student-linked rental applications | 0 |
| Student-linked tenancies | 0 |
| Student inventory rows missing an RMS unit | 0 |

No backfill was warranted or performed. These counts describe only this disposable database; they do not represent production or another environment. Production inventory must be independently reconciled before relying on migration 211's constraints.

Evidence: [student inventory/RMS mapping migration](../../server/src/db/migrations/211_student_inventory_rms_tenancy.sql) and [application-to-tenancy integration tests](../../server/src/modules/rental-applications/task-15-8-integration.test.ts).

## Corrected readings and posted bills

The existing correction flow preserves the original reading, creates a linked superseding reading and correction audit record, and recomputes consumption when the corrected reading is verified. It does not rewrite the original reading or posted financial history.

Billing prevents a duplicate posting for an already-posted meter period. Migration 213 adds database-level one-posted-bill-per-meter-period protection. A corrected reading for a period that already has a posted bill is held for an explicit adjustment workflow. No existing invoice credit, journal reversal, or other supported adjustment process was found, so no negative invoice, reversal, or ledger mutation was invented.

The correction and duplicate-period holds are covered by the utility regression suite. Implement and approve an auditable adjustment process before corrected readings for posted periods can be financially completed.

Evidence: [reading correction service](../../server/src/modules/rms/utilities/utilities.readings.service.ts), [utility billing service](../../server/src/modules/rms/utilities/utilities.billing.service.ts), and [posted-period idempotency migration](../../server/src/db/migrations/213_utility_billing_period_idempotency.sql).

## Migrations and isolated infrastructure

- Fresh disposable PostgreSQL database: **210 migration files applied**, **0 pending**, **no drift**. The highest-numbered migrations include 211–213.
- Upgrade simulation from a database equivalent to migration 212 through migration 213: passed; one migration applied.
- Migration status was checked with the migration CLI directly and explicit disposable-target confirmation. The package script `npm run migrate -- status` is not a valid status invocation in this repository because the script appends `up`.
- PostgreSQL and Redis integration tests used the dedicated disposable services on ports 55432 and 56380. The repository's `.env.test` points to a shared developer database on port 5433 and was not used.
- No migration or backfill was run against a shared or production database. No migration was needed for the owner-liability hold.

## Verification results

All database-backed tests below used isolated disposable infrastructure. Commands are shown without database credentials.

| Command/check | Result |
|---|---|
| `cd server && TEST_DATABASE_URL='<disposable-url>' DATABASE_URL='<same-disposable-url>' TEST_DATABASE_ISOLATED=true TEST_REDIS_URL='<disposable-redis-url>' TEST_REDIS_ISOLATED=true NODE_ENV=test npx vitest run src/modules/rms/utilities/utilities.readings.test.ts --pool=forks --maxWorkers=1` | Exit 0; **15/15 passed**, including tenant-only/shared/owner-borne holds, preview persistence, no invoice/allocation/journal side effects, idempotency, and corrected-period hold. |
| `cd server && npx vitest run src/modules/rental-applications/task-15-8-integration.test.ts --pool=forks --maxWorkers=1` | Exit 0; **28/28 passed** for student application-to-tenancy lifecycle and inventory behavior. |
| `cd server && npx vitest run src/modules/house-seeker/task-16-2-inventory.test.ts --pool=forks --maxWorkers=1` | Exit 0; **13/13 passed** for inventory-aware public discovery. Its test login helper was updated to use the existing MFA fixture; mandatory MFA was not weakened. |
| Focused expense/accounting and ownership regression suites on disposable PostgreSQL/Redis | Exit 0; **20/20 passed**. The individual file-level invocation was not retained in the available execution record. |
| `cd server && MIGRATION_TARGET_KIND=disposable-test MIGRATION_TARGET_CONFIRM='127.0.0.1:55432/getkeja_release_closure' DATABASE_URL='<disposable-url>' TEST_DATABASE_URL='<same-disposable-url>' TEST_DATABASE_ISOLATED=true NODE_ENV=test node --import tsx src/db/migrate.cli.ts status` | Exit 0; 210 applied, 0 pending, no drift. Database credentials are intentionally omitted. |
| Disposable migration upgrade from 212-equivalent state through 213 | Passed; one migration applied. |
| `cd Mobile && flutter test --dart-define=API_BASE_URL=https://api.test test/features/house_seeker/house_seeker_detail_test.dart test/features/house_seeker/house_seeker_applications_test.dart test/features/property_management/listing_scope_datasource_test.dart test/features/property_management/listing_scope_page_test.dart test/features/property_management/student_form_test.dart test/features/utilities/utilities_workflow_test.dart` | Exit 0; **64/64 passed**. |
| `cd Client && npx vitest run 'src/app/(portal)/admin/rentals/rental-admin-workflows.test.tsx'` | Exit 0; **3/3 passed**. |
| `cd Client && npx eslint 'src/app/(portal)/admin/rentals'` | Passed. |
| `cd Client && npx tsc --noEmit` | Passed. |
| `NODE_OPTIONS='--max-old-space-size=2560' npm run typecheck` from `server` | Failed with heap out-of-memory; server typecheck remains unverified. It was not repeatedly rerun. |
| `git diff --check` | Passed after code changes; rerun after report creation as final verification. |
| Full server suite/build, Flutter analyzer, and production builds | Not completed. No full-suite or production-build pass is claimed. |

The Web Admin rental test covers its existing read-only rental workspace; no Web Admin workflow that handles or approves held owner-side utility charges was found. The reading workflow reports a held billing reason to the caller. This does not replace the missing supplier-expense linkage or adjustment process.

## Remaining deployment prerequisites

1. Define and implement how each supplier utility invoice is recorded exactly once and linked to its utility billing period/run using the existing expense/payable infrastructure.
2. Ensure tenant recoveries cannot post before the required supplier expense recognition is verified. The current schema cannot make that determination.
3. Keep owner-borne allocations held until their expense/payable treatment is implemented, reviewed, and tested end to end.
4. Define and implement an auditable adjustment workflow for corrected readings after a posted bill.
5. Reconcile production student rooms/beds to active inventory units and RMS units; do not infer mappings from labels.
6. Run the server typecheck successfully with adequate memory and complete the remaining release suite/build/analyzer checks in an appropriately configured environment.

## Final repository status and preservation

Branch: `main`. HEAD remains `ae828a56698f8d5bd168220d3e9de0a650d036b8`.

Before this report was added, the recorded worktree had 6 staged, 404 unstaged, and 1,089 untracked paths. The report adds one untracked path. No existing changes were reset, cleaned, stashed, reverted, staged, unstaged, committed, or pushed. The changes from the blocker-closure work are limited to the owner-liability hold/test, the MFA-backed House Seeker test helper, and this report; other dirty work remains preserved.
