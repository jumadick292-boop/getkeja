# Task 14.7.3 — Meter Readings & Consumption Management Report

**Status:** ✅ COMPLETE
**Verdict:** PASS
**Date:** 2026-11-27
**Depends on:** 14.7.1 (config), 14.7.2 (providers/tariffs/meters). **Next:** Task 14.7.4 (provider bills & shared-meter allocation) — not started.

## 1. Scope delivered
Authoritative meter-reading history, a decimal-safe consumption engine (rollover + meter-replacement continuity), correction workflow that preserves originals, estimated-vs-actual classification, anomaly detection with review, and evidence linking to the existing `property_documents` + signed-URL infrastructure. **No** provider bills, cost allocation, tenant invoicing, payments, ledger/journal posting, arrears or tax changes; no external smart-meter integrations; no duplicate systems.

## 2. Files changed / migrations added
- Migration `server/src/db/migrations/145_create_meter_readings_consumption.sql` (additive; adds `utility_meters.rollover_enabled` + `max_register_value`).
- `server/src/modules/rms/utilities/`: `utilities.consumption.ts` (new, BigInt engine), `utilities.readings.repository.ts` (new), `utilities.readings.service.ts` (new), `utilities.schema.ts` / `utilities.controller.ts` / `utilities.routes.ts` (extended).
- Flutter `Mobile/lib/features/utilities/`: models/datasource/providers extended; new `meter_readings_page.dart`; route in `app_router.dart`; en/sw l10n.
- Tests: `utilities.readings.test.ts` (7), `meter_readings_workflow_test.dart` (3).

## 3. Database entities & relationships
- `meter_readings` — meter/property/unit/type, `reading_value DECIMAL(18,6)`, unit, `reading_at`, `source` (manual/caretaker/tenant/imported/estimated/system_adjustment), `status` (submitted/verified/rejected/superseded), `classification` (actual/estimated) + estimate method/reason, `submitted_by`/`verified_by`/`rejected_by`, `evidence_document_id → property_documents`, `previous_reading_id`/`supersedes_id`/`superseded_by_id` (self), org/audit. Partial unique `(meter_id, reading_at) WHERE status IN ('submitted','verified')` prevents duplicate live readings.
- `meter_reading_corrections` — `original_reading_id`, `corrected_reading_id`, reason, corrected_by; unique `(original_reading_id)` guarantees one correction per original (concurrency-safe).
- `meter_consumption_periods` — one row per current reading (unique `current_reading_id`): previous/current reading, `consumption_value DECIMAL(18,6)`, period start/end, `method` (normal/rollover/replacement_start/estimated), classification, rollover_count, metadata.
- `meter_reading_anomalies` — reading/meter/property, `flag_type`, `severity`, reason, `review_status` (open/reviewed/resolved), reviewer/resolution.
- `utility_meters` gains `rollover_enabled` + `max_register_value` (additive).
All FK to existing `properties`/`units`/`utility_meters`/`utility_types`/`users`/`property_documents`; additive; no financial tables touched.

## 4. API endpoints (`/api/v1/rms/utilities`)
Readings: `GET/POST /readings`, `GET /readings/:id`, `POST /readings/:id/verify`, `POST /readings/:id/reject`, `POST /readings/:id/correct`.
Consumption: `GET /meters/:meterId/consumption` (on-the-fly, decimal-safe, from verified readings).
Anomalies: `GET /anomalies`, `POST /anomalies/:id/resolve`.

## 5. Decimal-safe consumption engine
`utilities.consumption.ts` parses DB `DECIMAL(18,6)` strings to `BigInt` at `STORAGE_SCALE=6` and does all arithmetic in integers (no JS float). `computeConsumption` returns a scaled `BigInt` + method:
- **normal**: `current − previous ≥ 0`.
- **rollover**: `current < previous` with `rollover_enabled` and `max_register_value > previous` → `(max − previous) + current`; implausible results flagged `needsReview`.
- **replacement_start**: first reading with no prior (value 0, seeds baseline).
- **decrease** (no rollover): flagged `needsReview` (`consumption_decrease` / `replacement_decrease`), never fabricated.
Meter `precision` (0–6) governs **input validation** (reject excess decimals → 400) and **display** (`formatScaled`); storage scale is fixed at 6. Spillover/precision errors raise `ValidationError`, never 500.

## 6. Rollover, replacement & correction evidence
- Rollover: 995 → 5 with max 1000 ⇒ `10.000`, method `rollover`, rolloverCount 1 (test).
- Replacement continuity: old meter last verified 500 → new meter first 520 ⇒ `20.000` with `previousReadingId` = old reading (test); no reset-to-zero, no double counting.
- Corrections: `correctReading` runs in a transaction with `SELECT … FOR UPDATE` on the original, supersedes the original **first** (frees the live-unique slot), inserts the corrected reading (`source=system_adjustment`, `supersedes_id=original`), and writes a `meter_reading_corrections` row. Original preserved with `status=superseded` + `superseded_by_id`; double correction → 409 (unique). Verified period recomputed on verify.

## 7. Authorization evidence
Reuses 14.7.1 `assertAccess` (owner/manager/caretaker/tenant with property access) for submit/read and `assertManage` (owner/authorized manager) for verify/reject/correct/resolve. Tests: caretaker can submit but verify → 403; other landlord consumption read → 403; cross-property denied. Unit/evidence references validated against the property (foreign unit/evidence → 400).

## 8. Estimates & anomalies
Estimated readings require `estimateReason` (Zod `superRefine` → 400 otherwise) and are stored `classification=estimated` (never presented as actual); an `estimated_reading` (low) anomaly is raised. `detectAnomalies` raises `consumption_decrease`/`replacement_decrease`/`rollover_consumption_exceeds_register` (high), `consumption_spike` (>3× prior, medium), and `estimated_reading` (low). Anomalies are reviewable (`open`→`reviewed`/`resolved`) by managers.

## 9. Evidence handling
`evidence_document_id` references existing `property_documents` (validated same-property, active). Retrieval reuses the existing document signed-URL service — **no new upload/storage system**. (Uploading new evidence uses the existing property-document upload API; documented, not rebuilt.)

## 10. Flutter workflows completed
`MeterReadingsPage`: consumption summary card (latest value/unit/method + needs-review), reading history with status/source/classification and verify/correct/reject actions, submit dialog (value + actual/estimated + estimate reason), anomalies list with resolve. Route `/landlord/utilities/meters/:meterId/readings` (auth redirect). en/sw localized; loading/empty/error states.

## 11. Test commands & results
- `npx vitest run src/modules/rms/utilities` → **28 passed** (12 config + 9 registry + 7 readings).
- `npx vitest run src/modules/rms/utilities src/modules/rms/statements src/modules/billing src/modules/expenses` → **47 passed**.
- `npx vitest run src/modules/auth/document-authorization.test.ts src/modules/auth/tenancy.test.ts` → **31 passed**.
- `flutter test test/features/utilities` → **15 passed**.
- Scoped `tsc -p tsconfig.utilities.tmp.json` (utilities + express types) → **exit 0**. `npm run migrate status` → 145 applied, **Pending: 0**.

## 12. TypeScript / Flutter analyzer
Scoped utilities `tsc`: 0 errors. `flutter analyze` on new page: 0 errors (info-level lints only, consistent with existing pages). Full-repo `tsc` OOMs here (~2.5 GB free) → scoped typecheck used (**documented limitation**, unchanged from 14.7.2).

## 13. Migration & API validation
Migration 145 applied cleanly (transactional, additive, `IF NOT EXISTS`, checksum-tracked). All endpoints Zod-validated, resource-scoped, central error handling; no new pool/ORM/auth framework. Verified readings are audit-protected (corrections supersede, never overwrite).

## 14. Remaining limitations / deferred
Provider bills, shared-cost allocation, tenant invoicing, payments, ledger/arrears/tax changes, external smart-meter integrations, background reading reminders (pg-boss) and consumption charts are **deferred** to 14.7.4+ (Phase 4/8). Evidence upload reuses existing property-document upload (no new uploader). Full-repo `tsc` memory limitation.

## 15. Strict boundaries honored
No bills/allocation/invoicing/payments/ledger/arrears/tax; no external meter integrations; no duplicate reading/evidence systems; no overwriting verified readings (supersede only); no weakened tests/authz; no commits; uncommitted work preserved; Task 14.7.4 not started.