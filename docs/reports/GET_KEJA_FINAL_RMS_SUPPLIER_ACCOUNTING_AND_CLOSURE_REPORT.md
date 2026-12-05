# Get Keja — Final RMS Supplier Accounting, Reconciliation and Closure

## Executive decision

**RMS is NOT CLOSED and is not safe to deploy.** Utility billing cannot prove that a supplier bill has been recognized through the existing expense/payable workflow before tenant recovery, because there is no authoritative link between supplier expenses and utility runs or periods. Corrected readings for already-posted periods also have no supported invoice/journal adjustment workflow. New utility runs therefore remain held without financial posting.

The student room/bed-to-tenancy implementation is covered by a passing focused integration suite. However, the only legacy inventory reconciliation available was against a disposable database with no student records; target-environment inventory remains unverified. Full server typecheck and Flutter analyzer gates did not pass, and full suites/builds were not completed. These are release blockers, not approved exceptions.

No supplier invoice/allocation model, tariff policy, accounting adjustment workflow, backfill, or production configuration has been invented. No shared or production database was queried or changed.

## Scope and repository preservation

This closure pass continued from the existing dirty worktree. The prior baseline and this pass's observed final state are:

| State | Branch | HEAD | Staged paths | Unstaged paths | Untracked paths |
|---|---|---|---:|---:|---:|
| Before this report | `main` | `ae828a56698f8d5bd168220d3e9de0a650d036b8` | 6 | 404 | 1,091 |
| After this report | `main` | `ae828a56698f8d5bd168220d3e9de0a650d036b8` | 6 | 404 | 1,092 |

The report itself is the additional untracked path. No stage, unstage, commit, push, reset, clean, stash, revert, or discard was performed. Existing changes were preserved. Current changed-code evidence and earlier verification details are also recorded in [the final RMS completion report](./GET_KEJA_FINAL_RMS_COMPLETION_AND_RELEASE_VERIFICATION_REPORT.md) and [the release blocker closure report](./GET_KEJA_FINAL_RELEASE_BLOCKER_CLOSURE_REPORT.md).

Database-backed tests used the disposable PostgreSQL database `getkeja_release_closure` on `127.0.0.1:55432` and disposable Redis on `127.0.0.1:56380`. The shared developer database configured in `.env.test` was not used.

## Supplier expense and utility-run accounting audit

### Existing accounting paths

- Migration 139 establishes the property expense/payable path. Approved expenses post Dr `EXPENSES` / Cr `ACCOUNTS_PAYABLE` through the existing accounting transaction and approval controls. Supplier payment remains in the existing payable workflow.
- Migration 212 establishes the utility consumption and billing schema and `UTILITY_INCOME` account. Utility recovery, when supported, uses the existing invoice and journal infrastructure; there is no separate ledger.
- Utility provider-account rows store provider/account details and encrypted or masked account references. They are not supplier invoices or proof of a paid/approved bill.
- Property expenses can record a supplier, reference, attachment, and approval state, but no authoritative relationship identifies which utility provider, meter, period, or billing run a supplier expense represents.
- No existing allocation record explains how one supplier bill spanning multiple meters or periods is apportioned, or prevents the same supplier bill from being linked and recognized more than once.
- An owner share of a utility bill is part of the underlying expense, not a second expense. Creating a separate owner journal without the source bill would duplicate or misstate accounting.

The missing link is therefore not a small lookup: a supported design must decide supplier-bill identity, one-to-many/many-to-many period allocation, amount reconciliation, duplicate recognition, approval/payment prerequisites, and ownership authorization. The current schema does not encode those decisions.

### Safe hold behavior

The utility service now holds **all newly calculated billing runs** where the required supplier expense cannot be verified. The held run retains the calculation and tenant/owner per-allocation preview and can be retried idempotently. It does not create invoices, invoice items, utility billing allocations, journal entries, or notification outbox events.

Holding tenant-only as well as owner-borne allocations is intentional: without an authoritative supplier-expense relationship, the system cannot establish that the expense underlying a recovery was recognized exactly once. Existing posted financial history is not rewritten. No new supplier expense, payable, or owner-side journal is synthesized.

**Disposition:** the safe hold prevents unsupported charges, but makes utility billing operationally incomplete. Do not remove it until the missing relationship and accounting policy are formally defined, implemented through the existing expense and ledger services, and verified in isolated tests.

## Corrected readings and posted-bill adjustment audit

The reading correction flow retains the original, records a superseding reading and correction history, and recalculates consumption under existing reading rules. It does not rewrite posted financial history. Migration 213 rejects pre-existing duplicate posted meter-period runs before adding a partial unique index that prevents a second posted run for the same meter and period.

The existing rent-invoice void path is limited to eligible invoice states and outstanding balances. It is not a debit/credit adjustment workflow for a posted utility period. The append-only journal design requires reversals or adjustments rather than mutation, but no RMS utility workflow was found that:

- calculates and records the corrected financial delta;
- identifies the original invoice, invoice items, and journal entries;
- posts a balanced, auditable debit/credit adjustment exactly once;
- handles payments, statements, and reconciliation consistently; and
- authorizes and records approval of the adjustment.

Accordingly, corrected readings for already-posted periods remain held for review. No invoice or ledger balance is changed, and no refund, credit, or payout behavior is inferred. A supported adjustment policy and workflow are required before corrected posted periods can be financially completed.

## Student inventory mapping and reconciliation

The authoritative chain is:

`student_rooms` / `student_beds` → `property_inventory_units` → `rms_unit_id` → canonical RMS `units` → tenancy

Rooms and beds are not duplicate RMS units. Their physical inventory identities map to the shared inventory catalog, whose `rms_unit_id` points to the canonical RMS unit. Migration 211 stores selected room/bed identities on the application and tenancy and validates same-property, active student inventory mappings. It does not infer a mapping from a room label, bed label, or row ordering.

The focused application-to-tenancy integration suite exercises selected inventory persistence, approval-time availability validation, exact RMS unit/tenancy conversion, occupancy lifecycle, duplicate/concurrent approval behavior, and cleanup when conversion fails. It passed **28/28** in this closure pass.

The read-only reconciliation performed earlier against disposable database `getkeja_release_closure` returned zero student rooms, beds, student inventory units, student-linked applications, and student-linked tenancies. Consequently, that database required no backfill. These zero counts describe only the disposable database and do **not** establish state in production, staging, or another target environment.

### Operator reconciliation procedure

Before any target deployment or backfill, an authorized operator must select the intended target explicitly, confirm the database identity and read-only access, and run a reviewed read-only reconciliation against that target (or a recent isolated clone). Do not point test or migration tooling at the shared developer URL. Compare, at minimum:

- student rooms and beds against active, same-property `student` inventory records;
- each linked inventory row's `rms_unit_id` against an existing same-property RMS unit;
- room `occupied_beds` counters against occupied bed rows;
- occupied beds/rooms against active linked tenancies and their RMS `unit_id`;
- active student tenancies and their room/bed references;
- open student-linked applications, approved applications without a tenancy, and any application/tenancy identity mismatch; and
- ambiguous, missing, duplicate, or cross-property mappings.

The repository migrations define the relevant mapping columns and constraints in migrations 162, 164, and 211. Confirm the deployed schema version and review the query against that version before running it. Do not write a backfill from labels or other non-authoritative data. Record exact row identifiers and obtain explicit data-owner approval for every proposed mapping. This report does not include credentials or authorize production access.

The following aggregate query was executed in a read-only transaction against the disposable database. It is an initial discrepancy screen, not proof that any target is safe; investigate individual rows and confirm deployed schema/version before using it elsewhere.

```sql
BEGIN READ ONLY;

WITH
room_map AS (
  SELECT sr.id,
         piu.id IS NOT NULL
           AND piu.property_id = sr.property_id
           AND piu.category = 'student'
           AND piu.status = 'active'
           AND piu.rms_unit_id IS NOT NULL
           AND u.id IS NOT NULL
           AND u.property_id = sr.property_id AS valid
    FROM student_rooms sr
    LEFT JOIN property_inventory_units piu ON piu.id = sr.inventory_unit_id
    LEFT JOIN units u ON u.id = piu.rms_unit_id
),
bed_map AS (
  SELECT b.id,
         b.property_id = sr.property_id
           AND piu.id IS NOT NULL
           AND piu.property_id = b.property_id
           AND piu.category = 'student'
           AND piu.status = 'active'
           AND piu.rms_unit_id IS NOT NULL
           AND u.id IS NOT NULL
           AND u.property_id = b.property_id AS valid
    FROM student_beds b
    JOIN student_rooms sr ON sr.id = b.room_id
    LEFT JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
    LEFT JOIN units u ON u.id = piu.rms_unit_id
),
room_occupancy AS (
  SELECT sr.id, sr.occupied_beds,
         COUNT(b.id) FILTER (WHERE b.status = 'occupied')::integer AS occupied_bed_rows
    FROM student_rooms sr
    LEFT JOIN student_beds b ON b.room_id = sr.id
   GROUP BY sr.id, sr.occupied_beds
),
metrics AS (
  SELECT 'student_rooms_total' AS metric, COUNT(*)::bigint AS value FROM student_rooms
  UNION ALL SELECT 'student_rooms_with_valid_rms_mapping', COUNT(*) FROM room_map WHERE valid
  UNION ALL SELECT 'student_rooms_missing_or_invalid_rms_mapping', COUNT(*) FROM room_map WHERE NOT valid
  UNION ALL SELECT 'student_beds_total', COUNT(*) FROM student_beds
  UNION ALL SELECT 'student_beds_with_valid_rms_mapping', COUNT(*) FROM bed_map WHERE valid
  UNION ALL SELECT 'student_beds_missing_or_invalid_rms_mapping', COUNT(*) FROM bed_map WHERE NOT valid
  UNION ALL SELECT 'room_occupied_bed_counter_mismatches', COUNT(*) FROM room_occupancy
    WHERE occupied_beds <> occupied_bed_rows
  UNION ALL SELECT 'active_student_linked_tenancies', COUNT(*) FROM tenancies
    WHERE status = 'active' AND (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
  UNION ALL SELECT 'student_linked_applications', COUNT(*) FROM rental_applications
    WHERE student_room_id IS NOT NULL OR student_bed_id IS NOT NULL
  UNION ALL SELECT 'open_student_linked_applications', COUNT(*) FROM rental_applications
    WHERE (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
      AND status NOT IN ('approved', 'rejected', 'withdrawn', 'expired')
  UNION ALL SELECT 'approved_student_applications_without_tenancy', COUNT(*) FROM rental_applications
    WHERE (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
      AND status = 'approved' AND tenancy_id IS NULL
  UNION ALL SELECT 'approved_student_application_tenancy_mismatches', COUNT(*)
    FROM rental_applications a
    JOIN tenancies t ON t.id = a.tenancy_id
   WHERE (a.student_room_id IS NOT NULL OR a.student_bed_id IS NOT NULL)
     AND a.status = 'approved'
     AND (t.property_id <> a.property_id
       OR t.unit_id IS DISTINCT FROM a.unit_id
       OR t.student_room_id IS DISTINCT FROM a.student_room_id
       OR t.student_bed_id IS DISTINCT FROM a.student_bed_id)
)
SELECT metric, value FROM metrics ORDER BY metric;

ROLLBACK;
```

Disposable result: all 12 aggregate values were zero. This confirms only that the disposable database had no rows or detected discrepancies; it is not evidence about another environment.

## Migration review and evidence

- No new migration was added for supplier expenses or posted-period adjustments: the required accounting relationship and policy are missing and cannot be safely guessed.
- Migration 213 first fails if duplicate posted `(meter_id, period_start, period_end)` runs already exist, then adds a partial unique index for posted runs. This is forward-only and protects idempotency; pre-existing duplicates require reconciliation rather than automatic deletion.
- Prior isolated verification applied the complete available migration chain to a fresh disposable PostgreSQL database and reported 210 migrations applied, 0 pending, no drift. A separate disposable upgrade simulation from the migration-212-equivalent state through migration 213 passed and reported 0 pending, no drift.
- No migration or backfill was executed against a shared or production database in this work.

The migration evidence does not establish that production data satisfies migration preconditions. Production inventory and posted utility-period duplicates must be checked on the actual deployment target before migration or release.

## Security and ownership evidence

The reviewed workflows continue to use existing property authorization, expense approval, and tenancy/application services:

- Expense approval retains existing self-approval protections and property/organization scope checks.
- Utility routes use existing property authorization; the focused utility suite exercises cross-property denial. Held billing creates no tenant-visible financial record.
- Student application approval revalidates the selected inventory and mapping in the transactional lifecycle. Focused integration coverage passed.
- Existing tenant statement endpoints remain tenant-scoped. No new endpoint or parallel authorization system was added.
- Focused expense lifecycle and security suites passed 20/20 in the prior verification pass.

This is focused regression evidence, not a complete security audit of every RMS, finance, statement, or administrative endpoint. Independent route authorization and production identity configuration still require their normal release review.

## Verification results and limitations

Database URLs and credentials are omitted. Database-backed commands used only the explicit disposable PostgreSQL/Redis services described above.

| Check | Result |
|---|---|
| `cd server && TEST_DATABASE_URL='<disposable-url>' DATABASE_URL='<same-disposable-url>' TEST_DATABASE_ISOLATED=true TEST_REDIS_URL='<disposable-redis-url>' TEST_REDIS_ISOLATED=true NODE_ENV=test npx vitest run src/modules/rms/utilities/utilities.readings.test.ts --pool=forks --maxWorkers=1` | Exit 0; **15/15 passed** in this closure pass, including safe holds, persisted previews, no financial side effects, retry/idempotency and corrected-period behavior. |
| `cd server && TEST_DATABASE_URL='<disposable-url>' DATABASE_URL='<same-disposable-url>' TEST_DATABASE_ISOLATED=true TEST_REDIS_URL='<disposable-redis-url>' TEST_REDIS_ISOLATED=true NODE_ENV=test npx vitest run src/modules/rental-applications/task-15-8-integration.test.ts --pool=forks --maxWorkers=1` | Exit 0; **28/28 passed** in this closure pass. |
| Focused expense lifecycle and security suites on disposable PostgreSQL/Redis | Exit 0; **20/20 passed** in the preceding verification pass. |
| House Seeker inventory discovery suite on disposable PostgreSQL/Redis | Exit 0; **13/13 passed** after its test login helper adopted the existing MFA fixture. |
| Fresh disposable migration chain and migration 212→213 disposable upgrade simulation | Passed in the preceding verification pass; 210 migrations applied, 0 pending, no drift after each status check. |
| Read-only student reconciliation on `getkeja_release_closure` | Completed; all counted student inventory/application/tenancy rows were 0. Not evidence about any other environment. |
| Focused Flutter tests | **64/64 passed** in the earlier focused run. |
| Web Admin rental workspace test | **3/3 passed** in the earlier focused run; no Admin feature was implemented in this closure task. |
| Client ESLint and `npx tsc --noEmit` | Passed in the earlier focused run. |
| `cd Mobile && flutter analyze` | Exit 1; **1,384 diagnostics** (35 errors, 42 warnings, 1,307 infos). Includes an undefined `AuthAction` in `test/features/authentication/live_backend_auth_test.dart` and other diagnostics in the dirty tree. No broad unrelated fixes were made. |
| Server TypeScript checks | Not verified: the prior full typecheck exhausted a 2.56 GB heap, and a production-source `tsc --noEmit -p tsconfig.build.json` attempt exhausted a 1.8 GB heap. Not repeatedly retried. |
| Server ESLint | Exit 2: the server has no `eslint.config.*`; installed ESLint 10 did not automatically load its legacy configuration. |
| Full server/mobile suites and production builds | Not run; no full-suite or production-build pass is claimed. |
| `git diff --check` and trailing-whitespace check on this new untracked report | Passed after report creation. |

These are focused results from their listed commands, not a full release suite. The failed or unverified gates remain release blockers until resolved or explicitly accepted through the release process.

## Remaining blockers and deployment prerequisites

1. Define and implement an auditable relationship from supplier bill/expense to provider, meter, utility run, and billing period. Resolve multi-meter/period allocation, duplicate-link prevention, approved expense/payable prerequisites, amount reconciliation, and property-owner authorization.
2. Keep utility runs held until the supplier relationship and policy are verified. Test duplicate and concurrent processing, rollback, ledger balance, statements, and owner/tenant responsibility under supported configurations.
3. Define and implement the posted-period correction accounting workflow using append-only journal adjustments, including approvals, idempotency, statement/reconciliation effects, and payment-state handling.
4. Run target-environment student inventory reconciliation read-only; resolve all missing, conflicting, cross-property, occupancy-counter, and tenancy-link rows with authoritative identifiers before enabling affected flows or applying a backfill.
5. Resolve/classify analyzer diagnostics, achieve a feasible server typecheck, and run the remaining required backend, Flutter, and production-build gates. Attribute dirty-tree diagnostics against a clean baseline before treating them as regressions.
6. Confirm migration 213's duplicate precondition and migration status on the deployment target using the approved release process. No shared or production database has been inspected here.

**Final decision: NOT CLOSED. Do not deploy RMS as complete or enable utility financial posting until the blockers above are addressed and all required target-environment verification gates pass.**

## Final Git status

After adding this report: branch `main`, HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`; 6 staged paths, 404 unstaged paths, and 1,092 untracked paths. The original dirty worktree was preserved; no files were staged or discarded.
