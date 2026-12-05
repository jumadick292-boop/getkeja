# Get Keja — Final Rental Marketplace and RMS Completion Report

## Executive decision

**Not release-ready.** The student room/bed application-to-tenancy path is implemented and covered by focused regression tests. Utility consumption and allocation calculations exist, but the current model cannot link an approved supplier expense to a billing run, so all newly calculated runs are held before invoicing or journal posting. Full server typechecking exhausted available memory, and production builds/full suites were not verified. The newer [Final RMS Completion and Release Verification report](./GET_KEJA_FINAL_RMS_COMPLETION_AND_RELEASE_VERIFICATION_REPORT.md) is authoritative for the current utility disposition.

## Repository preservation

Baseline recorded before this task segment: branch `main`, HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`, 6 staged, 404 unstaged, and 1,090 untracked paths. The repository was already substantially dirty. Existing edits were retained; no `git reset`, `git clean`, stash, revert, stage, unstage, commit, or push was performed. Database work used only disposable PostgreSQL and Redis services; no shared or production database was used.

## Blocker A — Student room/bed to RMS tenancy

### Authoritative mapping and lifecycle

The existing student inventory is connected to RMS rather than duplicated:

`student room/bed → property_inventory_units → rms_unit_id → RMS units → tenancy`

Migration 211 adds a bed-to-inventory link and room/bed identities to applications and tenancies. Constraints/triggers validate same-property active student inventory and its RMS unit mapping, and prevent changing a mapping while that inventory is occupied. No new tenancy model was added.

The House Seeker detail response contains the listing’s room and bed identities. The mobile detail model now parses those fields and the detail page and application form show the selected room/bed. The customer submission sends the `listingId`; the server deliberately resolves the authoritative room/bed from that published listing rather than trusting separate client-supplied inventory IDs.

Application creation locks and validates the selected available inventory and stores its room/bed IDs and RMS unit. Approval re-locks and revalidates the same inventory and RMS unit before transactional tenancy conversion and occupancy changes. The conversion retains application/tenancy lifecycle history, and rent invoicing uses the resulting tenancy and approved terms. Withdrawn or rejected applications do not occupy inventory; duplicate or competing approvals fail safely; failed conversion rolls back instead of leaving partial tenancy/occupancy state. Termination follows the existing RMS lifecycle to release inventory.

Relevant implementation: [migration 211](../../server/src/db/migrations/211_student_inventory_rms_tenancy.sql), [application service](../../server/src/modules/rental-applications/rental-application.service.ts), [House Seeker repository](../../server/src/modules/house-seeker/house-seeker.repository.ts), [mobile listing model](../../Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart), and [mobile listing detail](../../Mobile/lib/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart).

### Cross-client evidence

- Customer detail and application submission use the published listing ID; the regression checks the visible bed/room and the submitted listing identity.
- Manager application inbox/detail exposes the saved selected room/bed; the backend integration suite covers review and conversion.
- The manager approval/onboarding routes remain under `/api/v1/rental-applications`; the House Seeker submission endpoint delegates to the canonical application lifecycle.
- Existing Web Admin rental views remain read-only and do not replace landlord/manager approval.

## Blocker B — Utility consumption to tenant billing

### Supported rules and accounting

Migrations 212 and 213 extend the existing utility, invoice, and ledger infrastructure. They do not create a parallel invoice engine. Verified meter consumption is billed only where the complete period is covered by configured utility responsibility and tariff records. Supported tariff behavior uses configured tiers (`progressive` or `single_band`), fixed-charge cadence, units of measure, and configured rates.

For shared meters, billing requires an active configured allocation policy: `equal`, `occupants`, `unit_area`, `fixed_weights`, or reconciled `submeter`. Required area/weights, vacancy policy, and tenancy-day proration are not guessed. Missing/invalid configuration, unreconciled submeter totals, overlapping tenancies, and unsupported partial-period cases create a held billing run with an actionable reason instead of a guessed charge.

The utility service contains the existing invoice, invoice-item, tenant-ledger, balanced journal, and transactional outbox posting path. The final accounting verification found no supported relationship between a utility billing run and its supplier expense. The current safety gate therefore holds **all newly calculated utility billing runs**, including tenant-only recoveries, before creating invoices, allocations, journals, or outbox events. It persists the tariff and allocation preview with an actionable reason. Existing posted bills remain idempotent by reading and meter period; migration 213 refuses duplicate posted periods and enforces one posted bill per meter period. Corrected readings for already-posted periods remain held for an explicit adjustment workflow; posted history is not rewritten.

Owner-borne vacancy amounts are represented in the held run's allocation preview, but are not posted as a separate owner expense or payable. The existing expense path records approved expenses as Dr `EXPENSES` / Cr `ACCOUNTS_PAYABLE`; utility provider accounts do not contain supplier invoices and no supported association connects that approved expense to a utility run. No duplicate expense or unsupported owner journal is created.

Relevant implementation: [migration 212](../../server/src/db/migrations/212_utility_consumption_billing.sql), [migration 213](../../server/src/db/migrations/213_utility_billing_period_idempotency.sql), [billing service](../../server/src/modules/rms/utilities/utilities.billing.service.ts), and [utility routes](../../server/src/modules/rms/utilities/utilities.routes.ts).

### Ownership and privacy

Utility configuration, readings, billing, and application operations use the existing authenticated property/assignment authorization. Tenant statement and invoice access uses the existing tenant-scoped endpoints; the held billing path currently creates no tenant invoice to expose. Focused integration coverage exercises authorization, cross-property denial, billing rollback, correction/idempotency behavior, and configured/missing tariff and allocation policy. The mobile manager workflow uses the existing `/api/v1/rms/utilities` API; central Admin visibility remains separate from manager mutations.

## Migrations and disposable infrastructure

- A fresh disposable PostgreSQL database applied all **210 migration files**, including numbered migrations 211–213; migration status reported **0 pending** and no drift.
- A separate disposable upgrade database was migrated through 212 and upgraded to 213 successfully.
- Migration tests used task-specific PostgreSQL `127.0.0.1:55432` and Redis `127.0.0.1:56380`; services were stopped after verification.
- No migration was executed against a shared or production database.
- Migration 211 does not automatically infer/backfill every legacy student bed’s inventory mapping. Existing student inventory must be reconciled to active `property_inventory_units` and RMS units before approval is enabled.

## Verification actually executed

| Command/check | Outcome |
|---|---|
| `cd server && npm run migrate -- up` against a fresh disposable database | 210 migration files applied; 0 pending; no drift. |
| Disposable upgrade from migration 212, then migration runner to 213 | Passed; uniqueness guard/index installed. |
| `cd server && npx vitest run src/modules/rental-applications/task-15-8-integration.test.ts src/modules/house-seeker/task-16-2-inventory.test.ts --pool=forks --maxWorkers=1` | **49/49 passed** on isolated PostgreSQL/Redis. |
| `cd server && npx vitest run src/modules/rms/utilities/utilities.readings.test.ts --pool=forks --maxWorkers=1` | **14/14 passed** on isolated PostgreSQL/Redis. |
| `cd Mobile && flutter test --dart-define=API_BASE_URL=https://api.test test/features/house_seeker/house_seeker_detail_test.dart test/features/house_seeker/house_seeker_applications_test.dart test/features/property_management/listing_scope_datasource_test.dart test/features/property_management/listing_scope_page_test.dart test/features/property_management/student_form_test.dart test/features/utilities/utilities_workflow_test.dart` | **64/64 passed**. |
| `cd Mobile && flutter test --dart-define=API_BASE_URL=https://api.test test/features/house_seeker/house_seeker_detail_test.dart` | **24/24 passed**, including selected-room/bed parsing, customer display, and submission identity. |
| `cd Client && npx vitest run 'src/app/(portal)/admin/rentals/rental-admin-workflows.test.tsx'` | **3/3 passed**. |
| `cd Client && npx eslint 'src/app/(portal)/admin/rentals'` | Passed. |
| `cd Client && npx tsc --noEmit` | Passed. |
| `git diff --check` | Passed. |
| Focused Flutter analyzer on changed model, detail page, and test | Exited nonzero with 63 existing info/warning diagnostics, including unused declarations/imports and lint infos in already-dirty files; no change-specific compile error was reported. Unrelated diagnostics were not modified. |
| Flutter formatter check for the same files | Reported one pre-existing formatting difference in the already-dirty model; no broad reformat was retained. |
| Focused server TypeScript check with a 1.5 GB Node heap | Exhausted available memory; server typecheck is unverified. |
| Production builds and full backend/mobile suites | Not run. The Next.js build was not run because a pre-existing `.next` directory is present; a deployable Flutter release build also requires the actual release API configuration. |

An initial combined Flutter run without an explicit `API_BASE_URL` failed because the app’s release-configuration guard requires it. The focused run was repeated with `--dart-define=API_BASE_URL=https://api.test`; this is a test-only placeholder and not a deployment endpoint.

## Remaining risks and deployment prerequisites

1. Define and implement a supported supplier-invoice/expense relationship and its approved payable/period allocation rules. Until then, all newly calculated utility runs remain held; do not post tenant recoveries or owner allocations.
2. Reconcile all existing student room/bed inventory to active property inventory and canonical RMS units; validate data before applying the application/approval workflow.
3. Configure and review tariffs, responsibility arrangements, shared-meter allocation methods, vacancy policies, weights/areas, and proration per property. Billing intentionally holds incomplete configurations.
4. Reconcile any pre-existing duplicate posted meter periods before migration 213; the migration fails rather than silently selecting or deleting history.
5. Run the server typecheck successfully under adequate resources, relevant backend integration suites, the full Flutter suite/analyzer, and feasible production builds in a properly configured release environment.
6. Complete operational review of adjustment handling for corrected readings after a posted bill. The current safe behavior is to hold; it does not invent or silently post an adjustment.

## Final repository status

Final status: branch `main`, HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`, **6 staged, 404 unstaged, 1,089 untracked** paths. The recorded baseline was 6 staged, 404 unstaged, and 1,090 untracked paths. Only temporary Vitest cache files generated by this verification were removed; no pre-existing worktree changes were discarded. No `git clean`, reset, stash, revert, stage, unstage, commit, or push was run.
