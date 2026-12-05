# Get Keja Web Admin Architecture and Gap Audit

**Audit type:** Read-only source and test-inventory audit  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Audit baseline:** branch `main`, HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## Executive summary

The repository has a usable, separated Next.js Admin and Moderator workspace over an Express API. The Admin already supports account and access management, provider/organisation verification, complaints, read-only rental operations, and a read-only platform-finance workspace. Moderator has a separate listing-review workflow with server-side permission checks and append-only decision history. Existing interfaces and backend routes are sufficient to extend these areas incrementally; a redesign is not required.

Two concrete gaps should be addressed before expanding operations:

1. **High — overbroad system-role authorization in legacy RMS operations.** `hasSystemRole()` treats any globally assigned role marked `is_system` as a system administrator. The seeded `moderator`, `support_admin`, `security_admin`, and `compliance_officer` roles have this flag. RMS services use that predicate as a financial/admin authorization shortcut. For example, an authenticated moderator can pass the service-level gate for global reconciliation operations and receipt correction/void endpoints. This is separate from the dedicated wallet Admin API, whose permission tests deny moderators.
2. **Admin access mismatch — `financial_admin` is excluded from the Web Admin role allowlist.** The role is granted every `finance.*.view` permission and wallet-admin read permissions, but `AuthProvider.isAdmin` does not recognize it. `AdminLayout` therefore redirects financial administrators to `/forbidden`, making the finance workspace inaccessible to the role intended to use it.

Admin wallet visibility exists as a read-only backend API, but there is no wallet-administration page in the current frontend. No wallet adjustment, withdrawal, payout, or transfer Admin API was found. Do not create a parallel wallet ledger.

## 1. Repository baseline and safety record

At audit preflight, and again immediately before this report was created:

| Item | Baseline |
|---|---:|
| Branch | `main` |
| HEAD | `ae828a56698f8d5bd168220d3e9de0a650d036b8` |
| Staged paths | 6 |
| Unstaged paths | 400 |
| Untracked paths | 1,080 |
| Total paths in full porcelain status | 1,482 |
| `Client/` paths | 187 |
| `server/` paths | 421 |
| `Mobile/` paths | 394 |
| `docs/` paths | 145 |

The worktree was already substantially dirty. Existing Admin and Moderator pages, tests, and shared workspace components were among the untracked files at baseline; their presence does not mean they were created or changed by this audit. Relevant files inspected include:

- `Client/src/components/admin-workspace.tsx`, `Client/src/components/admin-user-drawer.tsx`
- `Client/src/app/(portal)/admin/**` and `Client/src/app/(portal)/moderator/**`
- `server/src/modules/admin-finance/**`, `server/src/modules/rental-admin/**`, `server/src/modules/wallets/**`
- `server/src/modules/auth/**`, `server/src/modules/profile/**`, `server/src/modules/landlord/**`

Only this requested report was created. No source, tests, configuration, migration, database record, provider setting, or pre-existing worktree change was modified. No migration or test suite was run.

## 2. Architecture and route inventory

### Framework and route boundaries

- `Client/` is Next.js **16.4.6**, React **19.3.0**, TypeScript (`^5`), with Vitest **3.2.7**.
- The App Router separates `(marketing)`, `(auth)`, and `(portal)` route groups. The portal exposes `/admin` and `/moderator` as separate URL and layout namespaces.
- The Admin layout is `Client/src/app/(portal)/admin/layout.tsx`, wrapping `AdminLayout` from `Client/src/components/admin-workspace.tsx`.
- Moderator has its own layout at `Client/src/app/(portal)/moderator/layout.tsx`. It shares basic workspace components such as `WorkspaceTopbar`, but has separate navigation, route guard, shell classes, and page flows.
- Client route guards are presentation and navigation controls only. The API must remain the security boundary; the inspected Admin and moderation APIs generally perform their own authorization.
- No portal-specific `loading.tsx`, `error.tsx`, or `not-found.tsx` files were found. Most data pages implement their own loading, empty, and error states. The app has a global not-found page.

### Existing routes

**Admin**

| Route | Current purpose and status |
|---|---|
| `/admin` | Dashboard aggregating users, roles, authorization audit, moderation queue, and rental overview. Implemented; not a complete system-health or configuration dashboard. |
| `/admin/users`, `/admin/users/[userId]` | Paginated user list, user details, account status actions. Implemented. |
| `/admin/access` | Role, permission, and role-assignment management. Implemented, subject to backend role restrictions and the financial-admin frontend mismatch. |
| `/admin/audit` | Filtered/paginated authorization audit events. Implemented, but not a single combined platform/financial audit feed. |
| `/admin/providers/verification` | Provider verification queue, document access, and review decisions. Implemented. |
| `/admin/organisations/verification` | Separate organisation verification queue, documents, and decisions. Implemented. |
| `/admin/complaints` | Complaint queue, case detail, assignment, internal notes, messages/history, and lifecycle actions. Implemented for eligible platform roles. |
| `/admin/rentals/properties`, `/listings`, `/applications`, `/tenancies` | Filtered paginated views and detail panels. Implemented as **read-only operations views**. |
| `/admin/finance`, `/transactions`, `/invoices`, `/receipts`, `/reconciliation`, `/deposits`, `/audit`, `/integrations` | Finance metrics and records from the dedicated Admin Finance API. Implemented as **read-only views**. |

**Moderator**

| Route | Current purpose and status |
|---|---|
| `/moderator/dashboard` | Live pending-review count and link to queue/history. Implemented. |
| `/moderator/listings` | Paginated listing queue and review selection. Implemented. |
| `/moderator/listings/[listingId]` | Detail, publication checks, review history, approve/reject with reason and confirmation. Implemented. |
| `/moderator/listings/[listingId]/history` | Per-listing read-only decision history. Implemented. |
| `/moderator/history` | Informational page directing users to listing-specific history; not a global searchable history. Partial. |
| `/moderator/profile` | Profile/security workspace route. Implemented; review its detailed workflow before expanding it. |
| `/moderator/reports` | Explicit placeholder; no reporting API is connected. Missing functionality. |

### Shared UI and responsive conventions

`admin-workspace.tsx` provides the Admin shell, navigation, topbar, headings, empty/error states, and common workspace presentation. `admin-user-drawer.tsx` supports user detail actions. The Moderator shell reuses only general workspace elements and keeps a distinct navigation model.

The global stylesheet includes workspace-specific responsive breakpoints, a horizontally scrollable table wrapper, keyboard focus styles, and mobile navigation drawers. Both Admin and Moderator drawers close on Escape and expose accessible labels/current-page state. These are source-level findings, not browser/device test results.

## 3. Authentication, session, and authorization

### Verified authentication behavior

- `Client/src/providers/auth-provider.tsx` restores a session through `/auth/refresh`, loads the current user, keeps the access token in application state/ref rather than local storage, and registers a shared API refresh callback.
- `Client/src/lib/api/client.ts` includes credentials, attaches the current access token, and retries a failed request once after a 401 if refresh succeeds.
- Backend `session.service.ts` validates signed access tokens against managed session records, account state, idle/absolute expiry, and completed MFA. Refresh tokens rotate and reuse detection revokes the token family/session.
- Refresh credentials are issued as HttpOnly cookies by `session.controller.ts`; the access token is returned to the browser in a response header. The cookie is Secure in production and scoped to the auth API path.
- The login UI supports an MFA challenge and required enrollment. Server session creation and refresh reject sessions that have not completed mandatory MFA. Recovery-code verification is wired through the MFA challenge form.
- Logout and logout-all operations exist. Refresh/session expiry clears the in-memory frontend session and causes protected routes to redirect.

**Status:** Implemented, with the step-up MFA limitation below. The client does not treat its route guards as API authorization.

### Backend authorization model

- `authorization.middleware.ts` provides token/session validation and permission, platform-role, organization, and resource-context middleware.
- `authorization.service.ts` distinguishes platform roles from organization/resource-scoped assignments and prevents scoped grants from supplying admin/platform-category permissions.
- Admin role/permission/user-assignment endpoints are guarded per operation in `server/src/modules/auth/admin.routes.ts`. User listing/status endpoints are separately permission-gated in `server/src/modules/auth/account.routes.ts`.
- Provider/organisation verification routes are restricted to `super_admin` or `security_admin` in `server/src/modules/profile/profile.routes.ts`.
- Admin Finance routes require their specific `finance.*.view` permission. Rental Admin routes require `rental.operations.view`. Moderation actions require `property.moderate`; complaint service methods independently require platform-admin roles for global administration.
- The Admin/Moderator client role and permission checks improve UX but are not relied upon for backend security.

### MFA step-up and audit limitations

MFA completion is mandatory for a valid session, but Admin role/permission changes, user status actions, verification decisions, and moderation decisions do not visibly require **fresh** MFA. `requireFreshMfaVerification` exists, but is used in selected account-sensitive endpoints rather than these Admin routes. Whether fresh reauthentication is a product/security requirement is **unverified**; decide it explicitly for privilege-changing actions.

Authorization audit, security events, moderation history, complaint history, and financial audit records are separate sources. Role mutations write authorization audit events; account status changes write critical security events; moderation decisions have their own immutable review history. The Admin `/audit` page reads authorization audit and does not provide a unified view across those categories.

## 4. Backend capability inventory

The backend mounts the relevant APIs in `server/src/app.ts`. The following distinguishes Admin-facing capabilities from general property/finance APIs that are not the same as a Web Admin feature.

| Domain | Verified API and authorization | Web Admin status |
|---|---|---|
| Platform users | `/api/v1/auth/admin/users` list/detail require `admin.users.view`; status patch requires `admin.users.suspend`. Status changes are transactional, prevent self-status changes and protect super-admin accounts from non-super-admin actors; they write a security event and revoke sessions for restrictive statuses. | Implemented. |
| Roles and permissions | `/api/v1/auth/admin/roles`, permissions, role-permission assignments, user-role assignments, and `/audit`; guarded with `admin.roles.manage`, `admin.permissions.manage`, and `admin.audit.view`. System-role modifications/assignment have super-admin restrictions. | Implemented. |
| Platform settings | A `platform.settings.manage` permission is seeded, but no corresponding Admin settings route/page was identified in the mounted Admin route inventory. | Missing/unverified. |
| Verification | `/api/v1/profile/admin/verification-queue`, organisation queue, review, document listing, and signed download URLs. Admin review/document routes use `super_admin`/`security_admin`; signed URLs expire after 300 seconds. | Implemented. |
| Property/rental operations | `/api/v1/rental-admin/overview`, properties, listings, applications, and tenancies, all GET endpoints behind `rental.operations.view`; list/detail filtering and pagination are validated. | Implemented as read-only; Admin create/edit/approve/terminate actions are absent. |
| Listing moderation | `/api/v1/landlord/moderation/queue`, listing detail, approve/reject, bulk actions, and history. Queue/action routes require `property.moderate`; controller/repository enforce workflow state and write decision history. | Implemented in separate Moderator workspace. |
| Complaints/support | `/api/v1/complaints/admin/queue`, case details, assignment, internal notes, and shared lifecycle/message/corrective-action endpoints. The service restricts global queue/admin actor behavior to platform-admin roles and keeps internal notes out of non-admin detail. | Implemented for platform/super admins; not a broad helpdesk/reporting system. |
| Admin Finance | `/api/v1/admin/finance/**` offers overview, transaction/invoice/receipt detail, reconciliation data, deposits, finance audit, and integration status. Routes are permission-gated, query inputs validated, and endpoints are GET-only. Integration status is explicitly non-secret and avoids asserting live runtime verification. | Implemented as read-only. |
| Wallet administration | `/api/v1/wallets/admin/accounts`, account detail, and account transactions require `wallet.admin.view` or `wallet.admin.transactions.view`. Service exposes owner type/ID, purpose, property, balance, and ledger entries. | Backend read-only capability exists; no Admin page or frontend consumer exists. |
| Marketplace catalogue/fulfilment | General provider, marketplace, moving, and service-family APIs exist, but no corresponding platform Admin service-catalogue, assignment, or fulfilment workspace was identified. | Missing as Web Admin feature. |
| Financial operations outside Admin Finance | RMS APIs include allocations/reversals, reconciliation batches/exceptions, receipts, expense operations, utilities, arrears, and statements. These are distinct from the read-only `/admin/finance` API and have their own service-level authorization. Some currently have an overbroad system-role check (Finding 1). | Backend functionality exists; not a safe or complete Web Admin workflow. |

No evidence was found for an Admin API that withdraws provider funds, pays out providers, transfers wallet balances, or adjusts wallet balances. Do not infer such capabilities from generic seeded permissions or names.

## 5. Wallet and financial operations matrix

### Ownership and financial boundaries

Migration `206_wallet_foundation.sql` defines wallet owners as a **user** or an **organisation**, with purposes `customer`, `provider`, and `property_owner`. It enforces owner combinations and KES currency; wallet ledger entries are append-only and balance classes are `pending` and `available`.

The service establishes customer wallets by authenticated user ID. Provider access requires an approved provider profile and the correct user or organisation authority. Property-owner wallets are derived from active property ownership; individual ownership must match the caller, while organisation access requires active owner/admin membership and financial permission. Joint-owner distribution fails closed as unsupported. Property managers are not automatically wallet owners. No role-switching operation merges wallets.

### Supported operations

| Operation | Verified status |
|---|---|
| Customer available/pending balance and transaction list | Implemented in customer wallet service/API. |
| Provider wallet summary/transactions | Implemented subject to approved profile ownership and the appropriate provider/organisation permission. |
| Property-owner wallet summary/transactions | Implemented for verified individual or organisation ownership; joint ownership is rejected. |
| Customer funding | Mobile/backend flow supports M-Pesa STK and Pesapal; customer funding status is owner-scoped. No Paybill/Till customer-wallet funding route was identified in the wallet API. |
| Paying an eligible marketplace invoice from customer wallet | Implemented through a server-side eligible-invoice query and wallet payment operation; it is not evidence that every rental/property/service invoice is supported. |
| Wallet Admin account and ledger inspection | Implemented as read-only API endpoints, gated by specific wallet Admin permissions. No Admin frontend consumer. |
| Admin viewing funding attempts | No Admin funding-attempt route was found. Customer status is available by owner-scoped funding-attempt ID. |
| Admin balance adjustment/reversal | No wallet Admin operation found. Do not add a parallel ledger; existing financial corrections must use the authoritative domain mechanisms. |
| Provider withdrawals, payouts, wallet transfers, commissions/settlements | Not evidenced in wallet routes/service. Treat as unsupported unless separately verified. |

The dedicated Admin Finance UI presents platform payment and rental-finance records but does not show wallet accounts or wallet ledger activity. Financial administrators are granted wallet-view permissions in migration `206`, but the current frontend role allowlist prevents that role from entering the Admin workspace (Finding 2).

## 6. Frontend workflow completeness

| Feature | Loading/error/empty | Pagination/filter/detail | Mutations and confirmations | Assessment |
|---|---|---|---|---|
| Admin dashboard | Individual API errors/empty panels are represented. | No single global operational dataset; multiple service calls. | None. | Partial dashboard, functional summary. |
| Users | Loading/error/empty and request result states present. | Search/list paging and user detail/drawer. | Status actions have confirmation and backend state guards/audit event. | Implemented. |
| Roles/access | Loading/error and empty states; workflow tests cover create/edit/delete/assign flows. | Role and permission selection/details. | Role changes, permission changes, user assignments. | Implemented; high-impact actions lack visible fresh-MFA step-up. |
| Authorization audit | Filtered paging, loading/error/empty states. | Filters and pagination. | Read-only. | Implemented, but only one audit category. |
| Provider/organisation verification | Loading/error/empty, paginated queue, detail/documents. | Search/status filters and document signed-URL action. | Approve/reject/request-changes; validates required explanation for negative decisions. | Implemented. |
| Complaints | Queue loading/error/empty and case detail/errors. | Status filter and pagination. | Assignment, notes, messages, status transitions, resolution summary. | Implemented; support reporting is not generalized. |
| Rental Admin | Loading/error/empty and list paging/filtering/detail. | Property/listing/application/tenancy filters and detail panels. | No write actions. | Read-only operations views. |
| Admin Finance | Loading/error/empty and query result states. | Paginated/searchable transactions and related records; detail panels. | No mutation controls in the Admin UI. | Read-only by design. |
| Wallet Admin | Not applicable; no page/consumer. | API provides accounts/detail/transactions. | No wallet-admin mutations exposed. | Backend-only read capability. |
| Moderator queue/detail | Explicit loading/error/empty states; dashboard retry. | Paginated queue, listing details, listing-specific history. | Confirmed approve/reject, required rejection reason, handles stale state and publication validation errors. | Implemented. |
| Moderator global history | Static explanatory content only. | No global searchable history. | Read-only. | Partial. |
| Moderator reports | Explicitly reports not implemented; no API. | None. | None. | Placeholder. |

At the inspected source level, list pages use responsive table wrappers and workspace layouts. No standalone Playwright/browser configuration or portal browser test was found. Responsive behavior was not run at device widths during this audit.

## 7. Moderator separation and integrity

Moderator has a separate `/moderator` route/layout, a role-plus-permission frontend guard, and a focused navigation set. Admin and Moderator share workspace primitives but do not share the Admin navigation or Admin route gate. Backend list/detail/action endpoints independently require `property.moderate`, and the controller checks the permission again for decisions.

`landlord.repository.ts` implements the decision transition; `169_listing_moderation.sql` defines review history and its immutability constraints. Existing `task-16-11-moderation.test.ts` covers queue authorization, detail access/IDOR, stale and invalid decisions, publication validation, concurrent decisions, rollback on audit failure, and immutable history. The Reports route is only a placeholder. The broad RMS system-role issue described below does not mean the Moderator UI itself exposes finance controls; it is an API authorization defect in other services.

## 8. Security and authorization findings

### Finding 1 — High: generic system-role predicate authorizes financial/RMS administration

**Status:** Confirmed defect.  
**Confidence:** High.

- `server/src/modules/auth/auth.repository.ts`, `hasSystemRole()` checks for any active global role where `roles.is_system = true`; it does not mean “financial administrator.”
- `server/src/db/migrations/005_create_roles_table.sql` and `036_add_platform_roles.sql` mark platform staff and privileged roles—including `moderator`, `security_admin`, `support_admin`, and `compliance_officer`—as system roles.
- `server/src/modules/rms/reconciliation/reconciliation.service.ts`, `assertFinanceAdmin()` accepts `financial_admin OR hasSystemRole`. The reconciliation router only applies `requireAuth`; service calls then rely on this check. A moderator can therefore pass the same service guard for global imports/runs, batch and exception reads, and exception assignment/resolution/rejection.
- `correctReceipt()` and `voidReceipt()` in that service use the same broad check, permitting global receipt correction/void operations to any such system role. These are financial record mutations, even though they are not wallet balance changes.
- The same pattern occurs in RMS expenses, arrears, statements, and utilities. Examples include unscoped expense/schedule listing, utility provider configuration changes, and treating any system role as global utility-account visibility.
- The dedicated wallet API does **not** show this same issue: it uses wallet-specific permissions, and `wallet.authorization.integration.test.ts` explicitly verifies a moderator receives 403 for `/wallets/admin/accounts`.

**Recommended action:** Replace generic `hasSystemRole` use in financial/business authorization with explicit platform roles or named permissions appropriate to each operation; retain property/organisation scoping for property workflows. Add integration regressions proving moderator, support, security, and compliance roles cannot access or mutate financial/admin RMS endpoints, while intended `financial_admin`/platform roles can. Review every `hasSystemRole` call, not only reconciliation.

### Finding 2 — Medium: financial administrators cannot enter the Web Admin shell

**Status:** Confirmed frontend capability defect.  
**Confidence:** High.

`server/src/db/migrations/203_platform_finance_admin_permissions.sql` grants `financial_admin` all `finance.*.view` permissions; `206_wallet_foundation.sql` grants wallet Admin read permissions. However, the `ADMIN_WORKSPACE_ROLES` set in `Client/src/providers/auth-provider.tsx` excludes `financial_admin`. `AdminLayout` in `Client/src/components/admin-workspace.tsx` redirects anyone for whom `isAdmin` is false, before the finance permission can make the page usable. Existing finance workflow tests mock permissions but do not demonstrate that this role can pass the enclosing Admin layout.

**Recommended action:** Decide whether `financial_admin` should be an Admin-shell role. If yes, add it to the frontend role allowlist and test the complete layout/navigation/page flow. If no, change grants and document where financial administrators are expected to use their permissions.

### Finding 3 — Medium / policy-dependent: high-impact Admin actions do not visibly require fresh MFA

**Status:** Potential risk; product policy unverified.  
**Confidence:** High for the observed route wiring; policy impact depends on intended requirements.

Mandatory MFA is required to establish/refresh sessions. However, `admin.routes.ts`, Admin user status routes, profile verification review routes, and moderation decision routes use permission/role authorization without `requireFreshMfaVerification`. Consequently an existing valid session can perform role/permission assignment or other high-impact actions without a fresh challenge. No evidence in this audit establishes that recent MFA is required by current policy.

**Recommended action:** Agree on which privileged changes require step-up authentication. If required, add server-side fresh-MFA middleware and end-to-end authorization tests rather than relying on a frontend prompt.

### Controls verified

- Admin role/permission endpoints do not rely solely on UI hiding; each has backend middleware and additional system-role checks for protected role/permission changes.
- Account status changes prevent self-action, protect super-admin accounts from non-super-admin actors, record a security event, and revoke affected sessions.
- Verification documents are accessed through role-guarded Admin endpoints and short-lived private signed URLs.
- Complaint global queue/admin behavior is platform-role-scoped, not granted to every system role.
- Moderation decisions are permission-gated, state-validated, serialized, and recorded in immutable history.
- Wallet admin endpoints are read-only and use wallet-specific permissions; no Admin balance modification endpoint was found.

## 9. Test and validation inventory

### Frontend

Client tests run under Vitest/jsdom (`Client/vitest.config.ts`). Existing coverage includes:

- Admin overview, user-management, access, audit, phase-two workflows, rentals, and finance.
- Shared Admin workspace and user drawer components.
- Moderator layout and workflow.
- Auth provider and API client.

Finance tests explicitly assert the transaction UI has no refund/reverse/allocate controls. Rental tests assert no approve/reject/withdraw controls. No Admin wallet page tests exist because no page exists. No browser/E2E configuration was found.

### Backend

Relevant existing tests include:

- `admin-finance.test.ts`: query schema and read-only service delegation/integration-status contract.
- `task-1c-mfa-http-authorization.integration.test.ts`: MFA-backed HTTP authorization, Admin role access, account status audit/session behavior, and complaint-vs-moderator boundary.
- `document-authorization.test.ts` and profile repository/document tests for document authorization.
- `wallet.authorization.integration.test.ts`: customer/provider/property ownership boundaries and wallet Admin permission denial for moderators.
- `landlord/task-16-11-moderation.test.ts` and bulk moderation tests: moderator authorization, lifecycle, history integrity, concurrency, and audit rollback.
- RMS reconciliation, expense-security, and financial-ledger tests cover service behavior and some authorization cases.

**Critical test gap:** the inspected RMS financial tests do not establish that moderator, support, security, and compliance roles are denied by every `hasSystemRole`-based financial/admin gate. The existing wallet test is a positive example of the explicit negative-role assertion that is needed elsewhere.

### Checks run for this audit

No tests, builds, type checks, migrations, database checks, provider requests, or browser/device checks were run. This was a source and test-inventory audit only. Existing tests may use and mutate a database; they were intentionally not executed.

## 10. Verified, missing, proposed, and unverified

### Verified existing functionality

- Separated Admin and Moderator workspaces.
- MFA-backed session lifecycle, rotating refresh tokens, session revocation, per-route backend permissions.
- User/access management; provider and organisation verification; complaint workflows.
- Read-only rental and platform-finance Admin views.
- Moderator listing queue and robust per-listing decision/history workflow.
- Read-only Admin wallet account/ledger API backed by owner-scoped wallet infrastructure.

### Missing or partial

- Wallet Admin frontend and funding-attempt visibility.
- Platform configuration Admin screen despite a seeded settings permission.
- Admin write workflows for rental operations.
- Admin service catalogue, service fulfilment/assignment, provider operations, and moving/fleet workspaces.
- Unified administrative/financial audit timeline.
- Global Moderator history view.
- Moderator reporting.
- Financial-admin access to the existing Web Admin shell.

### Proposed improvements

- Fix and regress the broad generic system-role authorization in RMS.
- Align the Admin shell with the intended financial-admin role.
- If approved by policy, add step-up MFA on privilege-changing operations.
- Add a permission-gated, read-only wallet Admin page using the existing wallet APIs only.
- Add missing Admin workflows only after confirming API contracts, audit requirements, ownership boundaries, and supported operations.

### Unverified assumptions / decisions needed

- Whether financial administrators should use `/admin` or another explicitly supported workspace.
- Whether each high-impact Admin action requires fresh MFA.
- Which RMS operations are intended for global financial admins versus property owners/managers.
- Whether funding-attempt records should be visible to Admin, and under what permission and retention policy.
- Whether there is a separate approved requirement for platform configuration, service catalogue, or operational reports.
- No live provider, production data, deployment behavior, or physical-device behavior was tested.

## 11. Prioritized implementation roadmap

### P0 — Close the system-role authorization boundary

1. Inventory all `hasSystemRole` callers in `server/src/modules/rms/**` and any other modules.
2. Replace broad role-flag checks with explicit financial/platform role checks or named permission checks; preserve resource ownership and organisation/property scoping.
3. Add HTTP integration tests for moderator, support, security, and compliance roles on read and write routes, including reconciliation, receipt correction/void, unscoped expenses, and utility-provider configuration.
4. Verify that audit events remain attributable and failures do not silently make a mutation appear successful.

**Likely files:** `server/src/modules/auth/auth.repository.ts`, `server/src/modules/auth/authorization.service.ts`, `server/src/modules/rms/reconciliation/reconciliation.service.ts`, `server/src/modules/rms/expenses/expenses.service.ts`, `server/src/modules/rms/arrears/arrears.service.ts`, `server/src/modules/rms/statements/statements.service.ts`, `server/src/modules/rms/utilities/utilities.registry.service.ts`, and corresponding RMS integration tests.

### P1 — Make financial-admin access coherent

1. Confirm the intended web role boundary.
2. If financial admins belong in Admin, include `financial_admin` in the workspace allowlist while keeping navigation and individual routes permission-gated.
3. Add a full route/layout test with that role; test denial for a role with no finance permissions.

**Likely files:** `Client/src/providers/auth-provider.tsx`, `Client/src/components/admin-workspace.tsx`, `Client/src/app/(portal)/admin/finance/**`, `Client/src/app/(portal)/admin/admin-overview.test.tsx`, `Client/src/app/(portal)/admin/finance/finance-workflows.test.tsx`, and `server/src/db/migrations/203_platform_finance_admin_permissions.sql` only if a grant correction is required (migration policy review first).

### P1 — Decide and apply step-up MFA

1. Define actions requiring fresh MFA.
2. Apply server-side middleware to those mutation routes.
3. Cover stale and fresh MFA sessions in HTTP tests and make the UI explain re-verification.

**Likely files:** `server/src/modules/auth/authorization.middleware.ts`, `server/src/modules/auth/admin.routes.ts`, `server/src/modules/auth/account.routes.ts`, `server/src/modules/profile/profile.routes.ts`, `server/src/modules/landlord/landlord.routes.ts`, corresponding integration tests, and `Client/src/providers/auth-provider.tsx` / login or security UI if the flow requires changes.

### P2 — Add a read-only Wallet Admin workspace if approved

Use the existing `/api/v1/wallets/admin/accounts` API, account detail, and transaction endpoints. Show wallet owner type, purpose/property, available and pending amounts, and ledger activity with explicit read-only labeling. Do not create adjustment, payout, transfer, or withdrawal behavior; do not merge user/organisation/property owner balances. Decide separately whether funding-attempt visibility is required before designing it.

**Likely files:** `Client/src/components/admin-workspace.tsx`, new `Client/src/app/(portal)/admin/finance/wallets/**` page/tests, `Client/src/app/globals.css` only for directly related layout needs, and wallet backend tests if an agreed endpoint is missing. Existing wallet service/schema should remain authoritative.

### P3 — Expand operational completeness without merging restricted apps

Prioritize global Moderator history/reporting and Admin marketplace/service-catalogue workflows only after requirements and backend routes are agreed. Keep Moderator separate. Keep current rental and finance screens read-only unless a separately authorized backend workflow is designed and tested. Add accessible responsive browser tests when browser tooling is selected.

**Likely files:** `Client/src/app/(portal)/moderator/**`, `Client/src/app/(portal)/admin/**`, selected backend domain route/service modules, and focused Vitest/integration/browser tests.

## 12. Likely implementation files by workstream

| Workstream | Primary files/modules |
|---|---|
| Authorization defect | `server/src/modules/auth/auth.repository.ts`, `authorization.service.ts`, `authorization.middleware.ts`; `server/src/modules/rms/{reconciliation,expenses,arrears,statements,utilities}/**`; corresponding authorization integration tests. |
| Financial-admin shell access | `Client/src/providers/auth-provider.tsx`, `Client/src/components/admin-workspace.tsx`, Admin finance pages/tests; finance role seed only if grants need intentional change. |
| Step-up MFA | `server/src/modules/auth/authorization.middleware.ts`, relevant auth/account/profile/landlord routes, MFA HTTP integration tests, and affected frontend security/action flows. |
| Wallet Admin visibility | `Client/src/components/admin-workspace.tsx`, Admin finance route/page/tests; existing `server/src/modules/wallets/{wallet.routes, wallet.controller, wallet.service, wallet.repository}.ts` as the contract source. |
| Moderator history/reports | `Client/src/app/(portal)/moderator/**`, `server/src/modules/landlord/**` only if the existing moderation history API needs a validated list contract. |
| Admin operational breadth | Selected `Client/src/app/(portal)/admin/**` and the existing domain route/service modules; do not combine Admin and Moderator or create customer/provider portals. |

## 13. Final repository state

After creating this report, expected and verified status:

| Item | Final |
|---|---:|
| Branch | `main` |
| HEAD | `ae828a56698f8d5bd168220d3e9de0a650d036b8` |
| Staged paths | 6 |
| Unstaged paths | 400 |
| Untracked paths | 1,081 |
| Total paths | 1,483 |
| `Client/` paths | 187 |
| `server/` paths | 421 |
| `Mobile/` paths | 394 |
| `docs/` paths | 146 |

The only audit-created worktree path is this report. Source files, tests, database records, migrations, provider settings, and all pre-existing staged, unstaged, and untracked changes were left unchanged.
