# Task 14.7.2 — Utility Providers, Tariffs & Meter Management Report

**Status:** ✅ COMPLETE
**Verdict:** PASS
**Date:** 2026-11-27
**Depends on:** 14.7.1. **Next:** Task 14.7.3 (readings & consumption) — not started.

## 1. Scope delivered
Reusable utility providers, encrypted/masked provider account references, effective-dated versioned tariffs (+tiered rates), meter registry with lifecycle/replacement, and shared-meter group structure. **No** readings, consumption, provider bills, shared-cost allocation, tenant invoicing, or ledger posting.

## 2. Files changed / migrations added
- Migration `server/src/db/migrations/144_create_utility_providers_tariffs_meters.sql` (additive).
- `server/src/modules/rms/utilities/`: `utilities.schema.ts` (extended), `utilities.registry.repository.ts` (new), `utilities.registry.service.ts` (new), `utilities.controller.ts`/`utilities.routes.ts` (extended), `utilities.service.ts` (exported authz helpers).
- Flutter `Mobile/lib/features/utilities/`: models/datasource/providers extended; new pages `providers_page`, `accounts_page`, `tariffs_page`, `meters_page`, `groups_page`; unit override in `utility_config_form_page`; routes in `app_router.dart`; l10n en/sw.
- Tests: `utilities.registry.test.ts`, `utilities_registry_workflow_test.dart`.

## 3. Database entities & relationships
- `utility_providers` (platform-wide, unique `code`, `utility_type` FK, status) — reusable across properties/orgs.
- `utility_provider_accounts` (provider+property+optional unit+type; `account_reference_encrypted` + `account_reference_masked`; partial unique active index; effective dates) — property-scoped, sensitive.
- `utility_tariffs` (provider+type, currency, fixed/rate, unit, version, supersedes, effective dates) + `utility_tariff_rates` (tier_index, bounds, rate) — historical versions preserved.
- `utility_meter_groups` (property+type) + `utility_meter_group_units` (membership, unique active) — structural.
- `utility_meters` (reference unique, number, type, category, provider/account/group, property/unit, precision, lifecycle status, replaces/replaced_by) — property/unit/shared.
All FK to existing `properties`/`units`/`organisations`/`users`; additive; no financial tables touched.

## 4. API endpoints (`/api/v1/rms/utilities`)
Providers: `GET/POST /providers`, `GET/PATCH /providers/:id`, `POST /providers/:id/status`.
Accounts: `GET/POST /accounts`, `GET/PATCH /accounts/:id`, `POST /accounts/:id/deactivate`, `GET /accounts/:id/reveal` (audited full ref).
Tariffs: `GET/POST /tariffs`, `GET /tariffs/:id`, `POST /tariffs/:id/status`.
Meters: `GET/POST /meters`, `GET/PATCH /meters/:id`, `POST /meters/:id/lifecycle` (activate/deactivate/retire/replace).
Groups: `GET/POST /groups`, `GET /groups/:id`, `POST /groups/:id/status`, `POST /groups/:id/units`, `DELETE /groups/:id/units/:unitId`.
Units: `GET /properties/:propertyId/units` (unit-override selector).

## 5. Authorization evidence
Property resources (accounts/meters/groups/config) reuse `assertManage`/`assertAccess` (owner active ownership or active property_manager/letting_agent; caretaker read-only; cross-property/org denied; revoked membership removes access). Providers/tariffs (platform reference data) managed by financial_admin/system/landlord platform role. Tests: caretaker provider-create 403; other-landlord account reveal/detail 403; cross-property meter read 403; foreign-unit account/meter/group-membership 400.

## 6. Encryption & masking evidence
Account references encrypted with existing AES-256-GCM `encrypt()` (`auth/crypto`, keyed from `COOKIE_SECRET`); stored ciphertext ≠ plaintext (asserted); list/detail return `accountReferenceMasked` (`****1234`) only; full reference via `/reveal` restricted to managers. No secrets/keys logged.

## 7. Effective-date & concurrency evidence
Tariff overlap prevented by transaction-scoped `pg_advisory_xact_lock(hashtext(scope))` + overlap query → concurrent overlapping create yields one 201 / one 409 (test). Account duplicate active prevented by partial unique index (concurrent/duplicate → 409). Config effective-period overlap structurally prevented by 14.7.1 partial unique active index; inactive history preserved. Meter replacement preserves history (`replaced_by_id`/`replaces_id`, old → retired) — asserted.

## 8. Flutter workflows completed
Provider directory (list/add/status), provider accounts (masked list, reveal, add, deactivate), tariffs (list/add), property meters (list/register/activate/deactivate/retire), shared-meter groups (list/create/add unit), and **unit override** in the config form (unit dropdown → `unitId`). en/sw localized; loading/empty/error states.

## 9. Test commands & results
- `npx vitest run src/modules/rms/utilities` → **21 passed** (12 config + 9 registry).
- `npx vitest run src/modules/rms/utilities src/modules/rms/statements src/modules/rms/billing src/modules/rms/expenses` → **91 passed**.
- `flutter test test/features/utilities` → **12 passed**; `+ statements + expenses` → **30 passed**.
- Scoped `tsc -p /tmp/tsconfig.utilities.json` → **exit 0**. `npm run migrate status` → 144 applied, none pending.

## 10. TypeScript / Flutter analyzer
Scoped utilities `tsc`: 0 errors. `flutter analyze lib/features/utilities`: **0 errors** (info-level lints only). Full-repo `tsc` OOMs here (~2.5 GB free) → scoped typecheck used (documented limitation).

## 11. Migration & API validation
Migration 144 applied cleanly (transactional, additive, `IF NOT EXISTS`, checksum-tracked). All endpoints Zod-validated, resource-scoped, use central error handling; no new pool/ORM/auth framework.

## 12. Remaining limitations / deferred
Meter readings, consumption, estimated readings, provider bills, shared-cost allocation, tenant invoicing, payments, ledger/arrears changes are **deferred** to 14.7.3+. Unit-override Flutter uses a unit dropdown (no per-unit override edit of existing rows yet). No charts. Full-repo `tsc` memory limitation.

## 13. Strict boundaries honored
No readings/consumption/bills/allocation/invoicing/payments/ledger/arrears/tax; no duplicate providers/properties/units/billing; no weakened authz/tests; no deleted history; no commits; uncommitted work preserved; Task 14.7.3 not started.