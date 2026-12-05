# Get Keja P0 RMS Authorization Correction Report

> **Policy superseded:** This report records the earlier P0 verification state. The unified Platform Admin policy and current RMS role disposition are documented in [GET_KEJA_UNIFIED_PLATFORM_ADMIN_IMPLEMENTATION_REPORT.md](./GET_KEJA_UNIFIED_PLATFORM_ADMIN_IMPLEMENTATION_REPORT.md). Under that policy, `super_admin` is the only full Platform Admin role; legacy `platform_admin` is denied global RMS administration, while `financial_admin` retains only its narrow existing finance access.

## 1. Scope and repository safety

This change corrects overbroad global-role authorization in RMS services. It does not change wallet accounting, property ownership, the Admin or Moderator applications, migrations, or database records. The verification follow-up added authorization assertions to tests only.

| Baseline item | Recorded before editing |
|---|---|
| Branch | `main` |
| HEAD | `ae828a56698f8d5bd168220d3e9de0a650d036b8` |
| Staged paths | 6 |
| Unstaged paths | 400 |
| Untracked paths | 1,081 |
| Total status paths | 1,483 |
| Existing dirty paths under `Client/`, `server/`, `Mobile/`, `docs/` | 187, 421, 394, 146 |

The affected RMS source and test files were already untracked before this work. They were preserved and edited in place. The existing authorization service was already modified in the worktree and was edited without replacing its existing content. Nothing was staged, unstaged, committed, pushed, reset, cleaned, stashed, reverted, or discarded.

Final branch, HEAD, status counts, and preservation confirmation are recorded in [the final verification section](#12-final-verification).

## 2. Original defect

`auth.repository.hasSystemRole()` treats any active global role assignment whose role has `is_system = true` as equivalent to administrative authority. The affected RMS services used this generic predicate as a bypass for global finance access. Consequently, system roles intended for moderation, support, security, and compliance could pass financial/RMS checks without being financial administrators.

The role predicate itself was not changed. Its generic meaning remains useful to unrelated authorization code; RMS now uses an explicit financial-administrator policy instead.

## 3. Authorization changes

`authorization.service.ts` now exposes `hasAnyPlatformRole()` and `hasFinancialAdminAccess()`. The latter recognizes only the explicit global roles `financial_admin`, `platform_admin`, and `super_admin`, matching the platform-finance role set already used in `rms/finance/finance.service.ts`. It resolves global assignments through `getUserGlobalRoleIds()`, which filters to global, non-revoked, non-expired assignments. The service policy is explicit role membership, not a generic `is_system` or arbitrary `financial` permission check; existing read-only Finance API permissions are separate and do not authorize RMS mutations.

The RMS services now use this explicit predicate wherever a global financial-administrator bypass is required. Existing resource-scoped property access, property ownership, manager assignments, organization membership checks, and tenant-owned access paths were retained. Utility-provider management continues to allow the existing `landlord` role; global expense-supplier management retains its existing `landlord` allowance.

No permissions or role grants were added, and no wallet role or ownership rules were changed.

## 4. Complete `hasSystemRole()` caller inventory and classification

| Location / caller | Classification | Evidence and status | Action |
|---|---|---|---|
| `server/src/modules/auth/auth.repository.ts` — `hasSystemRole()` | Generic role predicate | Checks for an active, unexpired global assignment whose role has `is_system = true`. Implemented and unchanged. | Kept generic; RMS callers no longer use it as finance authorization. |
| `server/src/modules/auth/authorization.service.ts` — `hasSystemRole()` wrapper | Generic authorization API | Delegates to the repository predicate. Implemented and unchanged. | Retained for non-RMS callers. |
| `server/src/modules/auth/recovery.ts` — `hasSystemRole()` wrapper | Generic authorization API | Delegates to the repository predicate. Implemented and unchanged. | Retained; not used by affected RMS services. |
| `server/src/modules/auth/auth.middleware.ts` — `requireAdminRole` | Generic Admin guard | Uses any system role; no route consumer was found in `server/src`. | Not changed: outside this RMS-only correction. Must not be treated as an RMS or financial boundary if later wired to routes. |
| `server/src/modules/auth/authorization.middleware.ts` — `requireSystemRole` | Generic system-role middleware | Uses any system role; no route consumer was found in `server/src`. | Not changed: outside this RMS-only correction. |
| `server/src/modules/rms/reconciliation/reconciliation.service.ts` — `assertFinanceAdmin`, `correctReceipt`, `voidReceipt` | Global finance; resource-scoped receipt correction/void | Generic system role previously authorized global reconciliation and bypassed receipt property authorization. Corrected to explicit financial-admin roles; property access remains available. |
| `server/src/modules/rms/expenses/expenses.service.ts` — property management and global expense, supplier, schedule, report gates | Financial administration plus property/landlord scope | Global operations previously accepted any system role. Corrected; existing property owner/manager and landlord paths remain. |
| `server/src/modules/rms/arrears/arrears.service.ts` — `isAdmin()` and its callers | Global financial operations plus property/tenant scope | Global arrears reads, reminder generation, and activity previously accepted any system role. Corrected; property and tenant scopes remain. |
| `server/src/modules/rms/statements/statements.service.ts` — `isAdmin()` and its callers | Portfolio-wide financial access plus property scope | Portfolio views and statement detail access previously accepted any system role. Corrected; property-scoped ownership/manager access remains. |
| `server/src/modules/rms/utilities/utilities.registry.service.ts` — provider management and account/meter/group visibility | Global utility administration plus resource/landlord scope | Global admin gates previously accepted any system role. Corrected; existing landlord provider management and property resource filtering remain. |
| `server/src/modules/rms/utilities/utilities.service.ts` — global configuration visibility | Financial administration plus property scope | Global visibility previously accepted any system role. Corrected; per-property access behavior remains. |

The entire `server/` TypeScript/JavaScript search found only these remaining uses: the repository predicate and its two wrappers, plus `requireAdminRole` and `requireSystemRole`. The latter two middleware exports have no route consumers in `server/src`. The post-change RMS search found no remaining `hasSystemRole()` call sites. These generic authentication helpers and unused middleware remain intentionally unresolved outside this P0 scope; no affected RMS route uses them.

## 5. Financial and RMS authorization matrix

| Role / relationship | Global reconciliation and financial/RMS administration | Property-scoped operations | Notes |
|---|---|---|---|
| `moderator` | Denied unless separately assigned an explicit authorized role | Existing resource-scoped access only | Denial assertions added for reconciliation, expenses, arrears, statements, utilities and wallet account/transaction admin routes; DB execution blocked. |
| `support_admin` | Denied unless separately assigned an explicit authorized role | Existing resource-scoped access only | Denial assertions added for affected RMS global operations; DB execution blocked. |
| `security_admin` | Denied unless separately assigned an explicit authorized role | Existing resource-scoped access only | Denial assertions added for affected RMS global operations; DB execution blocked. |
| `compliance_officer` | Denied unless separately assigned an explicit authorized role | Existing resource-scoped access only | Denial assertions added for affected RMS global operations; DB execution blocked. |
| `financial_admin` | Allowed by explicit financial role | Property access remains subject to existing scoping rules | Existing and new allowed-path assertions; DB execution blocked. |
| `platform_admin` | Allowed by explicit platform role, consistent with `rms/finance/finance.service.ts` | Property access remains subject to existing scoping rules | New reconciliation read and execution assertions; DB execution blocked. |
| `super_admin` | Allowed by explicit platform role, consistent with `rms/finance/finance.service.ts` | Property access remains subject to existing scoping rules | New reconciliation read and execution assertions; DB execution blocked. |
| Property owner / assigned property manager | No portfolio-wide bypass | Existing property relationship remains authoritative | Existing owner and manager authorization cases retained; DB execution blocked. |
| Organization-scoped user | No platform-wide bypass | Existing active scoped membership/resource checks remain authoritative | Existing cross-organization and membership-revocation cases retained; DB execution blocked. |
| Landlord | No general portfolio-wide financial-admin bypass | Existing landlord-specific supplier/provider operations remain | Existing landlord authorization behavior and tests preserved; DB execution blocked. |

## 6. API capability and behavior affected

No route definitions or API contracts changed. Authorization remains enforced in services, not delegated to frontend guards.

* **Reconciliation:** batch import, execution, batch and exception reads, and exception assignment/resolution/rejection require an explicit financial-administrator role. Receipt correction and voiding continue to allow the existing property-scoped access path.
* **Expenses:** unscoped expense, schedule, and report access requires an explicit financial-administrator role. Supplier listing/creation retains the explicit landlord allowance. Property-bound operations continue to use existing owner/manager checks.
* **Arrears:** portfolio-wide dashboards, invoice views, reminder generation/listing, and activity use the explicit financial-administrator check. Tenant-owned and property-scoped workflows remain scoped.
* **Statements:** portfolio-wide access uses the explicit financial-administrator check; property statements continue through existing ownership, assignment, and organization access checks.
* **Utilities:** global account/meter/group visibility and utility-configuration visibility use the explicit check. Provider/tariff management retains its separate existing landlord path. Sensitive account references remain under the existing property management and audit path.

## 7. Wallet boundary

No wallet source, route, ledger, or authorization implementation was modified. No wallet adjustment, transfer, withdrawal, payout, or parallel payment feature was introduced. Existing wallet routes require `wallet.admin.view` for account access and `wallet.admin.transactions.view` for transaction access. The moderator-denial test now asserts both endpoints return 403. This regression test could not be rerun because isolated DB/Redis test configuration is absent; this report does not claim runtime verification.

## 8. Regression tests added

HTTP integration regressions were added to the existing isolated-database suites. All assertions described here are source-level only; none executed because isolated DB/Redis variables are unavailable:

* `reconciliation.test.ts`: all four non-finance system roles are denied batch reads/execution, exception reads and actions, and receipt correction/void. The test verifies no exception-action row, batch-state change, receipt correction, or receipt-state change occurred. It checks `platform_admin` and `super_admin` can read and execute reconciliation under the existing platform policy. Existing financial-admin tests cover authorized reconciliation and receipt workflows.
* `expenses.security.test.ts`: all four roles are denied global expense/report/supplier/schedule reads and supplier creation; the test checks no supplier row is created. `financial_admin` and `super_admin` are exercised for global reads and supplier creation.
* `utilities.registry.test.ts`: all four roles are denied provider creation, update, and status changes; provider state and absence of created rows are verified. `super_admin` is checked for allowed provider mutations. Moderator access to sensitive account listings and reveal is denied.
* `arrears.test.ts`: all four roles are denied global arrears reads and reminder generation; reminder count is checked for no unauthorized change. Financial-admin global reads are checked.
* `statements.test.ts`: a portfolio statement generated by a financial administrator is absent from each non-finance system role's history, and detail access is denied.
* `utilities.test.ts`: a property-owned configuration remains visible to a financial administrator but is excluded from global configuration results for each non-finance system role.

Existing expense and utility tests continue to cover property ownership, property-manager assignments, organization membership/revocation, and cross-resource denials. The wallet authorization test now also asserts moderator denial on the account-transactions endpoint. Tests were added but could not be executed in this environment.

## 9. Verification results and blockers

| Check | Command / evidence | Result |
|---|---|---|
| RMS `hasSystemRole()` sweep | `rg` search under `server/src/modules/rms` after changes | Passed: no matches. |
| Isolated test infrastructure | From `server/`, checked `TEST_DATABASE_URL`, `TEST_REDIS_URL`, `TEST_DATABASE_ISOLATED`, `TEST_REDIS_ISOLATED`, `TEST_REDIS_NAMESPACE` without printing values; inspected listeners and `vitest.config.ts` safeguards | Blocked: all five variables are absent. Local DB and Redis listeners were on refused default ports 5432, 5433 and 6379; no dedicated non-default test ports were available. Vitest stopped at configuration with `TEST_REDIS_URL is required`; no suite ran and no DB was contacted. |
| Focused affected RMS suites | `cd server && npm test -- src/modules/rms/reconciliation/reconciliation.test.ts src/modules/rms/expenses/expenses.security.test.ts src/modules/rms/arrears/arrears.test.ts src/modules/rms/statements/statements.test.ts src/modules/rms/utilities/utilities.registry.test.ts src/modules/rms/utilities/utilities.test.ts` | Blocked at Vitest configuration: `TEST_REDIS_URL is required; backend tests never choose a Redis default.` |
| Backend typecheck, default heap | `cd server && npm run typecheck` | Not completed: Node exited 134 with heap out-of-memory after about 189 seconds. |
| Backend typecheck, increased heap | `cd server && NODE_OPTIONS=--max-old-space-size=3072 npm run typecheck` | Not completed: Node exited 134 at the 3,072 MB heap limit after about 154 seconds. |
| Changed-file typecheck | TypeScript API program using `server/tsconfig.json`, ambient declarations, and 14 changed source/test files as roots; no emit; 2,048 MB Node heap | Zero diagnostics in the 14 target files. The reachable dependency graph still reported 8 diagnostics in pre-existing dirty files; details below. This is not a full project typecheck. |
| Changed-file syntax transpilation | TypeScript `transpileModule` on all changed `.ts` files | Passed for all 14 changed TypeScript targets, including the verification-follow-up tests. |
| Lint | No lint script is defined in `server/package.json` | Not run. |
| Build | Not run because the project-wide TypeScript check exceeded available memory | Unverified. |
| Wallet authorization test | Account and account-transactions permission guards inspected; moderator denial assertions cover both routes | Not run because the same isolated infrastructure guard blocked all integration suites. |

No production or shared database was contacted, migrated, or modified. There were no provider requests or financial transactions.

## 10. Confirmed defects and remaining risks

**Confirmed and corrected:** selected RMS financial/admin gates previously treated any active global system role as a finance administrator. These checks now use a named set of explicit financial/platform roles.

**Not changed, out of scope:** `requireAdminRole` and `requireSystemRole` remain generic system-role middleware definitions, but no route consumer was found under `server/src`. Any future route wiring must use an appropriate explicit permission or role boundary; these helpers are not suitable as finance authorization.

**TypeScript blockers outside the P0 target files:** the focused project-configured check reported 8 diagnostics in files already modified in the worktree before this verification pass and not edited for the P0 authorization change: `src/db/redis.ts` (TS2345 at 90 and 159), `src/modules/auth/auth.service.ts` (TS2551 at 833), `src/modules/auth/recovery.ts` (TS2551 at 135 and 163), `src/modules/auth/resource.controller.ts` (TS2551 at 377), and `src/modules/tenant/tenant.repository.ts` (TS18048 at 451 and 452). They concern Redis wrapper argument types, missing repository function exports, and a possibly undefined tenant value. The P0 target files had zero diagnostics. The full project typecheck still exhausted memory, so a repository-wide successful typecheck is not established.

**Verification limitation:** no regression test ran against a disposable database, so behavior is not runtime-verified. P0 implementation review found the intended explicit role checks and preserved scopes, but acceptance remains pending isolated test infrastructure and a successful full project typecheck.

## 11. Changed files

1. `server/src/modules/auth/authorization.service.ts`
2. `server/src/modules/rms/reconciliation/reconciliation.service.ts`
3. `server/src/modules/rms/reconciliation/reconciliation.test.ts`
4. `server/src/modules/rms/expenses/expenses.service.ts`
5. `server/src/modules/rms/expenses/expenses.security.test.ts`
6. `server/src/modules/rms/arrears/arrears.service.ts`
7. `server/src/modules/rms/arrears/arrears.test.ts`
8. `server/src/modules/rms/statements/statements.service.ts`
9. `server/src/modules/rms/statements/statements.test.ts`
10. `server/src/modules/rms/utilities/utilities.registry.service.ts`
11. `server/src/modules/rms/utilities/utilities.registry.test.ts`
12. `server/src/modules/rms/utilities/utilities.service.ts`
13. `server/src/modules/rms/utilities/utilities.test.ts`
14. `docs/reports/GET_KEJA_P0_RMS_AUTHORIZATION_CORRECTION_REPORT.md`

### Files changed during the verification follow-up

1. `server/src/modules/rms/reconciliation/reconciliation.test.ts` — add allowed `platform_admin` read and execution coverage alongside `super_admin`.
2. `server/src/modules/rms/expenses/expenses.security.test.ts` — track and remove test-created supplier rows even when assertions fail.
3. `server/src/modules/wallets/wallet.authorization.integration.test.ts` — assert moderator denial for wallet account transactions.
4. `docs/reports/GET_KEJA_P0_RMS_AUTHORIZATION_CORRECTION_REPORT.md` — record this verification pass.

## 12. Final verification

Final repository state is recorded after adding this report:

| Item | Final value |
|---|---|
| Branch | `main` |
| HEAD | `ae828a56698f8d5bd168220d3e9de0a650d036b8` |
| Staged paths | 6 |
| Unstaged paths | 400 |
| Untracked paths | 1,082 |
| Total status paths | 1,484 |
| Paths under `Client/`, `server/`, `Mobile/`, `docs/` | 187, 421, 394, 147 |

The branch and HEAD were not intentionally changed. Existing staged, unstaged, and untracked work was preserved; no files outside the listed source/test/report scope were intentionally modified by this task. No files were staged or unstaged; no commit or push was made. No database or provider operation was performed.
