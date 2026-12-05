# Phase 6C.2 - Landlord Security and Financial Integrity Regression Verification

**Date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Verification and focused regression completion

## 1. Final verdict

**CONDITIONAL PASS**

The critical implementation is substantially improved and source inspection confirms most of the required ownership and financial boundaries. The result is not a full PASS because isolated PostgreSQL/Redis services were unavailable, so cross-landlord, concurrent payment, row-lock and transaction rollback behavior could not be executed.

## 2. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight staged tracked paths: 6
- Preflight unstaged tracked paths: 301
- Preflight untracked paths: 943

Pre-existing Phase 6C.1 changes, reports and unrelated worktree changes were preserved. No reset, clean, stash, revert, stage, unstage, commit or push was performed.

The database test guard requires both `TEST_DATABASE_URL` and `TEST_REDIS_URL`, with explicit isolation flags. Both variables were unset.

## 3. Source and diff inspected

- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.test.ts`
- `server/src/modules/landlord/task-16-3-listing-scope.test.ts`
- `server/src/modules/landlord/task-16-11-moderation.test.ts`
- `server/src/modules/landlord/landlord-r2-integration.test.ts`
- `server/src/modules/payments/payment.service.ts`
- `server/src/modules/payments/payment.controller.ts`
- `server/src/modules/payments/payments.schema.ts`
- `server/src/modules/payments/payments.routes.ts`
- `server/src/db/migrations/078_create_financial_tables.sql`
- `server/src/db/migrations/102_create_payment_receipts_and_callback_audit.sql`
- `server/src/db/migrations/133_create_financial_ledger.sql`
- `Mobile/lib/core/api/api_client.dart`
- `Mobile/test/core/api/api_client_test.dart`
- `docs/architecture/phase-6b-2-auth-transport-reconciliation.md`
- `docs/architecture/phase-6b-3b-house-seeker-saved-search-integration-verification.md`
- `docs/architecture/phase-6c-landlord-portal-read-only-audit.md`
- `docs/architecture/phase-6c-1-landlord-critical-remediation.md`

## 4. Authentication reconciliation

**PASS**

Direct source inspection confirms the initial and refresh retry Authorization values are real Bearer headers. The earlier `******` appearance was tooling redaction. Focused tests assert exact stored and refreshed tokens, stale-header removal, concurrent refresh, delayed stale 401 reuse, failed-refresh clearing and no token logging.

Executed:

`flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/core/api/api_client_test.dart test/features/authentication/role_routing_test.dart`

Result: **37 tests passed, 0 failed**.

No authentication source change was made.

## 5. Collection ownership matrix

| Scenario | Source result | Runtime evidence |
|---|---|---|
| Landlord A cannot see Landlord B without filter | Repository receives `propertyIds` for A | Not executed; SQL source supports it |
| Another landlord's property ID is rejected | Controller derives accessible IDs and rejects outside set | Not executed |
| Active property manager | Property assignment must be active, manager type, effective dates valid | Not executed |
| Active letting agent | Property assignment must be active, letting-agent type, effective dates valid | Not executed |
| Inactive/revoked assignment | Assignment query filters status and effective dates | Not executed |
| Organization membership | Active organization membership is included by the shared property set | Contract ambiguous only if membership role semantics are expected beyond active membership; no broad role grant added |
| No accessible properties | Repository returns `[]` immediately for the four list operations | Not executed |
| Pagination | Scope is applied before filtering and limit/offset; totals are not implemented consistently in these Landlord collection responses | Source-only |
| Optional filters | `propertyIds` remains scoped and optional property filters further narrow it | Source-only |

Implementation paths:

- shared derivation: `findAccessiblePropertyIds`
- listings: `propertyIds` plus optional filters in SQL
- enquiries: `property_id = ANY(...)`
- proposals: `property_id = ANY(...)`
- invoices: `property_id = ANY(...)`

No count query was found in these collection methods that could omit the scope.

## 6. Dashboard verification

**PASS by source contract / NOT runtime-executed**

- The controller derives accessible property IDs when no property ID is supplied.
- A supplied property ID must be in that accessible set.
- Empty property arrays are converted to zero-valued counts.
- Property, listing, unit, tenancy, tenant, visit and garbage aggregates use the same property-ID predicate.
- The dashboard card now labels the `totalTenants` metric as `Tenants`, not `Enquiries`.

Potential remaining risk:

- no broad financial total is included in the dashboard repository, so financial joins are not currently a confirmed multiplication risk.

## 7. Manual payment verification

**CONDITIONAL PASS**

The complete route was hardened during this verification:

- `source` is now required as `manual`.
- `provider_confirmed` and provider transaction identifiers cannot be accepted by this route.
- property access requires `property.update`.
- amount must be finite, positive, cent-precision and no greater than outstanding.
- invoice tenant must match a caller-supplied tenant ID.
- invoice is locked with `FOR UPDATE`.
- payment and invoice updates run in one transaction.
- allocation and append-only journal writes are in the same transaction.
- the invoice is updated only after payment insertion succeeds.
- idempotency key reuse is checked for invoice/property/amount match.
- duplicate payment insertion uses the existing payment unique constraint.
- concurrent requests are serialized on the invoice row; the locked invoice balance is re-read.

The route should not accept provider transaction identifiers or provider-confirmed claims. Provider callbacks remain the trusted route.

No isolated database run was available, so concurrent over-allocation and rollback cannot be claimed as executed.

### Manual payment matrix

| Scenario | Result |
|---|---|
| Missing `source` | Validation rejects |
| `source: provider_confirmed` | Validation rejects |
| Provider transaction ID | Rejected |
| Wrong landlord/property | `property.update` / invoice ownership rejects |
| Zero/negative | Rejected |
| More than outstanding | Rejected |
| More than two decimal places | Rejected |
| Tenant mismatch | Rejected |
| Same idempotency key, same invoice/property/amount | Existing payment returned |
| Same key, conflicting invoice/property/amount | Conflict |
| Concurrent allocation | Invoice lock/re-read plus unique idempotency constraint expected to prevent over-allocation |
| Failed transaction write | Existing architecture is transactional; runtime rollback unexecuted |

## 8. Provider payment separation

**PASS by source contract / NOT runtime-executed**

The provider payment path remains separate under `/api/v1/payments`.

Its callback flow:

- parses and audits provider callbacks;
- rejects unmatched or malformed callbacks;
- verifies successful callbacks through provider status APIs where supported;
- uses C2B shortcode trust where no query API exists;
- verifies callback/queried amount against the internal payment attempt;
- finalizes payment, invoice, ledger and receipt transactionally;
- uses callback audit and provider transaction idempotency.

The Phase 6C.1 changes did not alter this provider path. No real provider request or callback was sent.

## 9. Listing deletion matrix

**PASS by source contract / NOT runtime-executed**

Deletion now uses the listing-management helper:

- owner: allowed within lifecycle rules;
- active property manager: allowed for assigned property;
- active letting agent: allowed for assigned property;
- caretaker/unit-access-only: rejected;
- another landlord: rejected;
- published listing: requires withdraw/archive transition;
- pending-review listing: deletion rejected.

Existing repository delete behavior and history tables remain unchanged.

## 10. Test execution

### Passed

| Command | Result |
|---|---|
| `flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/core/api/api_client_test.dart test/features/authentication/role_routing_test.dart` | 37 passed |
| `git diff --check` on targeted remediation files | Passed |

### Not run

| Test area | Reason |
|---|---|
| Cross-landlord Landlord integration suites | `TEST_DATABASE_URL` and `TEST_REDIS_URL` were unset; Vitest refuses shared/database defaults |
| Payment concurrency and rollback | No isolated PostgreSQL |
| Provider callback integration | No isolated PostgreSQL/Redis and no production callback invocation |
| Manager/letting-agent assignment matrix | No isolated database fixtures |
| Listing delete lifecycle integration | No isolated database |
| Dashboard cross-landlord aggregation | No isolated database |

Vitest may not be run without disposable isolated URL variables. No migrations, seeds or destructive database tests were executed.

## 11. Typecheck and existing failures

Backend typecheck was attempted with a 4 GB Node heap and failed on repository-wide existing diagnostics, including:

- Redis unknown-type accesses;
- missing auth repository exports;
- authorization audit object fields;
- notification delivery export;
- existing Landlord R2 integration test nullability;
- existing RMS statement test shape issues;
- existing tenant repository nullability.

No typecheck diagnostic was established as introduced by the focused remediation edits.

## 12. Confirmed defects and residual risks

### P0

No P0 defect is confirmed after source and authentication reconciliation.

### P1

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C.2-P1-01 | P1 | Cross-landlord collection behavior lacks executed two-landlord regression evidence | SQL appears scoped; isolated database unavailable |
| 6C.2-P1-02 | P1 | Concurrent manual overpayment and rollback are source-supported but not runtime-proven | Row locks and transaction inspection |
| 6C.2-P1-03 | P1 | Organization membership semantics are broader than role-specific permission evidence | Active membership is included in property access, as established by existing `canAccessProperty` |

### P2

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C.2-P2-01 | P2 | Existing backend typecheck is failing repository-wide | Exact failures documented above |
| 6C.2-P2-02 | P2 | No isolated test suite proves provider callback non-regression | Existing payment source/tests inspected only |

## 13. Worktree preservation

Final verification snapshot is expected to add only this report plus already modified Phase 6C.1 files:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged: 6 unchanged
- Unstaged: 301 unchanged
- Untracked: expected 944, including this report

No pre-existing staged or unstaged path was removed or overwritten.
