# Task 14.7.1 — Utilities Domain Foundation & Property Configuration Report

**Status:** ✅ COMPLETE
**Verdict:** PASS
**Date:** 2026-11-27
**Depends on:** Task 14.7.0 audit/roadmap (approved). **Next:** Task 14.7.2 (providers, tariffs, meters) — not started.

---

## 1. Scope delivered
Configurable utility types and property/unit utility configuration with explicit responsibility arrangements. **No** meters, readings, providers, tariffs, provider bills, shared allocation, tenant invoicing, payment-allocation changes, or financial posting (later phases). No money fields; no changes to invoices/payments/expenses/journals/statements.

## 2. Utility types (extensible, i18n)
`utility_types` lookup table (stable `code` PK + `name_en`/`name_sw` + `sort_order` + `is_active`), seeded: `water, electricity, gas, internet, garbage, sewerage, security, other`. New types are added by inserting rows — **no application-code change**. Served via `GET /api/v1/rms/utilities/utility-types`; Flutter renders localized names.

## 3. Configuration model
`utility_service_config` (migration `143`):
- `property_id` (FK, required), `unit_id` (FK, nullable → NULL = property-level default; non-null = explicit unit override), `utility_type` (FK→`utility_types`).
- `responsibility_arrangement` ∈ `landlord_included | landlord_recharge | tenant_direct | shared_allocated | property_specific` (canonical source of truth).
- Stored boolean flags `included_in_rent, separately_charged, landlord_pays_provider, tenant_pays_provider, shared_across_units`, constrained by `chk_utility_flags_consistent` to match the arrangement (property_specific free but `chk_utility_no_contradiction` forbids included+separately).
- `enabled`, `effective_start`/`effective_end` (`chk_utility_dates` end>start), `notes`, `status active|inactive`, `organisation_id`, `created_by/updated_by`, `deactivated_at/by`, timestamps.
- **Partial unique index** `uq_utility_config_active` on `(property_id, COALESCE(unit_id, sentinel), utility_type) WHERE status='active'` → at most one active config per property/unit/type; deactivation frees the slot without deleting history.
- Indexes on property, unit, type, enabled, status, period.

## 4. Responsibility arrangements (validated)
1. `landlord_included` — landlord pays, included in rent.
2. `landlord_recharge` — landlord pays, tenant charged separately.
3. `tenant_direct` — tenant pays provider directly.
4. `shared_allocated` — shared cost, allocated by a later rule.
5. `property_specific` — explicit flags (contradiction rejected).
Flags are derived server-side from the arrangement (and re-derived on update); contradictory combinations are rejected (400). DB CHECK constraints are the final guard.

## 5. Property/unit override behavior
Property config is the default; unit overrides are explicit rows with `unit_id` set. A unit override must reference a unit belonging to the same property (validated). Property and unit configs for the same type coexist (unique key includes unit). Responsibility is never inferred from occupancy/tenancy. Unauthorized users cannot override (resource-scoped authz).

## 6. API endpoints (`/api/v1/rms/utilities`, auth required, Zod-validated)
- `GET /utility-types`
- `GET /configurations` (list; non-admins filtered to accessible properties; pagination)
- `POST /configurations` (create)
- `GET /configurations/:id`
- `PATCH /configurations/:id` (permitted fields; inactive configs rejected)
- `POST /configurations/:id/deactivate` (status→inactive, history preserved)
- `GET /properties/:propertyId/configurations` (overview)
Errors use existing `HttpError` hierarchy (400/403/404/409). No new auth system. (Project documents APIs in markdown per `docs/architecture/api-conventions.md`; no generated OpenAPI spec exists.)

## 7. Authorization model
`canManageProperty` (owner active ownership, or active `property_manager`/`letting_agent` assignment) for create/update/deactivate; `canAccessProperty` (ownership/assignment/org membership/unit access) for read. Caretakers can read but not change arrangements; tenants cannot configure; cross-property/cross-org denied; revoked membership/assignment removes access immediately (evaluated live). Role/profile alone never grants access.

## 8. Flutter
`lib/features/utilities`: `data/models/utility_models.dart`, `data/datasources/utilities_remote_datasource.dart` (`/api/v1/rms/utilities`), `presentation/state/utilities_provider.dart` (Riverpod 3 `Provider` + `FutureProvider.family`), `presentation/pages/utilities_dashboard_page.dart` (overview + deactivate confirm) and `utility_config_form_page.dart` (create/edit, arrangement + property_specific flags). Routes `/landlord/utilities`, `/landlord/utilities/new`, `/landlord/utilities/:id/edit` with auth redirect. en/sw l10n keys added; `flutter gen-l10n` run. Uses existing design system, loading/empty/error states.

## 9. Migration details
`143_create_utility_service_config.sql` — additive, transactional (runner wraps), checksum-tracked, `IF NOT EXISTS`, no destructive changes, no money. Applied via `npm run migrate up`; `migrate status` clean.

## 10. Tests & verification (exact)
- Backend `npx vitest run src/modules/rms/utilities` → **12 passed** (arrangements×5, duplicate 409, concurrent one-201/one-409, property+unit same type, update+deactivate+history, contradictory 400, date/type 400, foreign unit 400, owner/caretaker/other 403, manager assignment + revoke, cross-org + revoked membership, list/types).
- Backend regression `utilities + statements + billing` → **54 passed**.
- Scoped `tsc` (utilities module + express augmentation) → **exit 0**.
- `npm run migrate status` → 143 applied, none pending.
- Flutter `flutter test test/features/utilities` → **7 passed** (empty, list, add, validation, edit, deactivate confirm, Swahili).
- Flutter regression `utilities + statements + expenses` → **25 passed**.
- `flutter analyze lib/features/utilities lib/app/router/app_router.dart` → **0 errors** (info-level lints only).

## 11. Known limitations
- Unit overrides are implemented (property default + explicit unit rows); no UI to pick a specific unit yet (form creates property-level; unit override API exists). Documented for 14.7.2 UI.
- No charts (consumption) — out of scope this phase.
- Full-repo `tsc --noEmit` OOMs in this environment (~2.5 GB free) → scoped typecheck used.
- Provider account references, tariffs, meters, readings, bills, allocation, invoicing, ledger posting are **not** implemented (later phases).

## 12. Dependencies for Task 14.7.2
`utility_types`, `utility_service_config` (property/unit), authz helpers, Flutter utilities shell + l10n. 14.7.2 adds providers/tariffs/meters on this foundation.

## 13. Strict boundaries honored
No Task 14.7.2 work; no meters/readings/providers/tariffs/bills/allocations; no tenant invoicing; no payment/ledger changes; no duplicate systems; no real payments; no invented tariffs/tax; no weakened tests; no commits; uncommitted work preserved.