# Moderator Workspace Functional Audit (Phase 1)

**Audit date:** 2026-12-01
**Scope:** Current `Client/` Next.js workspace and relevant `server/` routes, controllers, authorization, repository and migration code.
**Method:** Read-only source inspection and focused frontend tests. No backend tests, live API calls, browser/E2E sessions, moderation actions, data changes, or application fixes were performed.

## 1. Executive summary

The moderator workspace is a partial prototype, not an end-to-end usable moderation console.

- Five moderator pages exist and the shared layout checks the in-memory moderator role for client-side navigation. That check is not a backend security boundary.
- The dashboard reads a real count from the server's listing-moderation queue, but has no loading or error feedback and no link into the queue.
- The “Reports Queue” is not a reports workspace: it lists property listings from the moderation queue by listing status. The server exposes report submission but no moderator report retrieval or decision workflow.
- Listing review APIs exist and are permission-gated on the server. The UI requires manually typing an ID, renders opaque JSON, and does not bind displayed detail to the ID used by action buttons. Backend decision paths have a concurrency gap and persist the listing transition separately from the immutable history insert.
- Moderation history is returned read-only and the database migration installs an update/delete prevention trigger. The page renders raw JSON and provides no reviewer name, filtering, or pagination.
- Profile display is a JSON dump of the login user. There is no workspace logout control, no logout-all control, and no initial session restoration in the provider.
- Existing backend test source covers several authorization and listing workflows, but was not run because the moderation integration tests create and delete database records. The only focused frontend tests run had **3 passing and 2 failing**; neither frontend test file covers moderator pages.
- No live backend integration or browser verification was performed. Therefore, UI-to-server behavior below is explicitly marked as static inspection or existing-test-source evidence, not as a verified live workflow.

## 2. Route and component inventory

### Routes and navigation

Next route-group `(portal)` does not appear in the URL. The current pages are:

| Browser route | Component | Current behavior |
|---|---|---|
| `/moderator/dashboard` | `Client/src/app/(portal)/moderator/dashboard/page.tsx`, `DashboardPage` | Displays one pending-listings count |
| `/moderator/reports` | `Client/src/app/(portal)/moderator/reports/page.tsx`, `ReportsPage` | Displays listing queue entries, not reports |
| `/moderator/listings` | `Client/src/app/(portal)/moderator/listings/page.tsx`, `ListingsPage` | Manually loads one listing by ID; offers approve/reject |
| `/moderator/history` | `Client/src/app/(portal)/moderator/history/page.tsx`, `HistoryPage` | Manually loads history for one listing ID |
| `/moderator/profile` | `Client/src/app/(portal)/moderator/profile/page.tsx`, `ProfilePage` | Dumps current auth user as JSON |

`Client/src/app/(portal)/moderator/layout.tsx` provides the shared layout and five plain-anchor sidebar links. There is no separate portal-wide layout, moderator route group guard, active-page treatment, or responsive navigation control in the inspected client source. The root layout wraps the app in `AuthProvider`.

### Authentication, API and shared UI

- `Client/src/providers/auth-provider.tsx` stores the current user/access token in React state, derives `isModerator` from `user.roles`, and provides login/MFA/logout functions.
- `Client/src/lib/api/client.ts` centralizes fetch requests, credentials, access-token headers, one retry after a 401 through the registered refresh callback, and an `ApiResult` success/failure union. The result retains status and message, but not server `details`.
- The only shared UI component found under `Client/src/components` is the Button component. The moderator pages use native inputs, selects, buttons and JSON `<pre>` output rather than a shared workflow/form component.
- Loading/error/empty states are implemented inconsistently: dashboard uses an em dash while waiting or after failure; reports displays “Empty queue” both before retrieval and after failures; listing/history show a message only for failed requests and have no in-flight state.

### Backend surfaces inspected

- `server/src/modules/landlord/landlord.routes.ts` mounts authenticated listing routes. Queue, detail, approve, reject and bulk moderation endpoints require `property.moderate`.
- Relevant handlers and data access are in `server/src/modules/landlord/landlord.controller.ts` and `landlord.repository.ts`.
- `server/src/db/migrations/169_listing_moderation.sql` creates listing moderation history and grants `property.moderate` to the moderator role.
- `server/src/modules/house-seeker/house-seeker.routes.ts` exposes report creation at `POST /api/v1/house-seeker/listing-reports`; no moderator report queue/read/decision route was found.
- Admin routes are separate under `/api/v1/auth/admin` and are guarded by `admin.roles.manage`. Complaint administration is separate under `/api/v1/complaints`; it is not report handling for this workspace.

## 3. Dashboard

### Findings

1. **Pending count source — PARTIALLY VERIFIED, LOW**
   - `DashboardPage` requests `GET /api/v1/landlord/moderation/queue?limit=1&offset=0` and displays `data.total`.
   - `getModerationQueue` defaults status to `pending_review`; the repository separately counts rows matching that status and returns `{ items, total }`. Thus the displayed count is derived from backend pagination metadata, not a local hardcoded total. The backend queue test source also asserts a paginated result and a total.
   - No real request or dashboard test was run, so runtime rendering and the count against a live database were not verified.

2. **Metrics and navigation — NOT IMPLEMENTED, LOW**
   - The only metric is “Pending listings”; no other metrics are displayed.
   - It is plain text, not a link/button to a queue. The dashboard has no navigation action tied to the count.

3. **Loading, empty and error behavior — PARTIALLY VERIFIED, MEDIUM**
   - `pending` begins as `null`, so the UI displays `—` during loading and also indefinitely after a failed request. The failure branch is ignored; there is no explicit loading, empty, retry, or actionable error state.

## 4. Reports workspace

1. **Report workflow — NOT IMPLEMENTED, HIGH**
   - `ReportsPage` calls the listing endpoint `GET /api/v1/landlord/moderation/queue`, displays listing data and offers filters for `pending_review`, `rejected`, and `approved`.
   - The queue handler and repository operate on `property_listings` status. No category, report reason, reporter, or report decision appears in this API response.
   - The server's `POST /api/v1/house-seeker/listing-reports` creates a listing report. Inspection found no moderator retrieval or report-management endpoint for those records. The separate complaint-admin queue is not an acceptable substitute; the existing authorization integration test explicitly expects a moderator to be denied access to `/api/v1/complaints/admin/queue`.
   - Therefore report retrieval, report details, report status/categorization, report-specific actions and report authorization are not available through this workspace.

2. **Filtering/search/pagination — PARTIALLY VERIFIED, MEDIUM**
   - The status selector is a listing-status filter, not report filtering. There is no search field or report categorization.
   - The client uses a fixed page size of 10 and `total` to enable Prev/Next. The server returns a count for the requested status, and its repository clamps the page size and offset. The client does not reset `offset` when status changes, so switching filters while on a later page can show a misleading empty result.

3. **Empty/error state — PARTIALLY VERIFIED, MEDIUM**
   - `items` begins empty and the page renders “Empty queue” before the fetch completes. Failed responses are ignored and leave the same empty state. A moderator cannot distinguish a genuinely empty queue from a loading or API failure.

## 5. Listing moderation

### Backend contract and authorization

The client uses these matching routes:

- Detail: `GET /api/v1/landlord/moderation/listings/:listingId`
- Approve: `POST /api/v1/landlord/listings/:listingId/moderation/approve`
- Reject: `POST /api/v1/landlord/listings/:listingId/moderation/reject`

The detail handler returns listing, property, active pricing, history and publication validation information. The approval handler revalidates publication and returns 422 for publication validation failures. The rejection handler requires a non-empty trimmed reason. The queue/detail/approve/reject routes are guarded by `property.moderate`.

`server/src/modules/landlord/task-16-11-moderation.test.ts` contains integration test cases for queue access, detail payload, ordinary-user denial, approval, rejection, sequential stale approval (409), missing reason and publication validation (422). These tests were inspected but **not executed**.

### Findings

1. **Review journey and detail presentation — PARTIALLY VERIFIED, MEDIUM**
   - The client can retrieve detail for a manually entered listing ID, and the backend handler supplies the expected supporting fields.
   - There is no queue-to-detail selection flow in `ListingsPage`. The user must obtain and type an ID separately. The returned detail is rendered as raw JSON, not structured property/pricing/status/history information.
   - There is no moderator frontend test or browser evidence for the detail view.

2. **Decision UI and refresh — PARTIALLY VERIFIED, MEDIUM**
   - Approve/reject use the expected backend paths. The UI sets “Approved”/“Rejected” only when `apiFetch` reports success; on non-2xx it displays status and message.
   - After a decision, the UI replaces the full detail object with the action response, which is only the normalized listing. It does not reload the detail endpoint, refresh history, or refresh a queue. A successful decision can therefore leave a reduced/stale view.
   - Buttons are not disabled while a request is pending and there is no confirmation before an irreversible decision.

3. **Stale detail can be confused with the submitted ID — PARTIALLY VERIFIED, HIGH**
   - Changing the text ID does not clear the currently displayed `detail`. A failed subsequent load leaves the prior listing visible, while approve/reject use the current input ID. This can place one listing's detail beside action controls targeting another ID.
   - The backend still checks permission and pending status, but the client does not bind the displayed record to the action target or make the mismatch apparent.

4. **Rejection reason validation — PARTIALLY VERIFIED, MEDIUM**
   - The UI blocks blank/whitespace-only reasons. The controller also trims and rejects an empty value.
   - The single-item reject route does not apply a request schema. The controller casts `req.body.reason` to a string at compile time, then calls `.trim()` at runtime; non-string JSON can produce a server error. There is no maximum reason length on this single-item endpoint. The bulk moderation schema does not protect this single-item route.

5. **Status/error handling — PARTIALLY VERIFIED, MEDIUM**
   - `apiFetch` returns non-2xx responses as failures and preserves the HTTP status; listing actions render that status/message, so a failed HTTP response is not intentionally presented as success.
   - 401 may trigger one refresh/retry. 403, 409 and 422 are not given distinct recovery guidance. The API client discards `details`, so 422 publication diagnostics are reduced to a generic status/message in the UI.
   - There is no frontend test for any of these response paths.

6. **Concurrent/stale decision integrity — PARTIALLY VERIFIED, HIGH**
   - Sequential repeat approval is guarded by the controller's initial `pending_review` check and its test source expects 409.
   - The controller reads the listing status before making the decision. `publishListingAtomic` takes a row lock but does not re-check `pending_review` after acquiring it; the reject path uses `setListingStatus`, which updates by listing ID without a pending-status predicate. The listing status update and `addModerationReview` insert are also separate operations.
   - Concurrent decisions can therefore pass the initial check, race to change status, and append inconsistent/multiple audit decisions. A history insert failure after the status update can leave a changed listing without its corresponding audit record. These paths are statically evident; no race or failure-injection test was run.

## 6. Moderation history

1. **Retrieval and association — PARTIALLY VERIFIED, LOW**
   - The UI requests `GET /api/v1/landlord/listings/:listingId/moderation` for a typed listing ID.
   - The server returns rows with `listingId`, `reviewerId`, decision, reason and `createdAt`, ordered newest first. It returns all rows for the listing; there is no pagination or filtering.
   - The endpoint requires authentication. The controller permits a moderator with `property.moderate` or a user who has listing-management access. This is intentionally broader than moderators and does not grant unauthorized access by ID alone.

2. **Audit immutability — PARTIALLY VERIFIED, LOW**
   - The UI offers retrieval only; no edit/delete controls or history mutation endpoints were found.
   - The migration defines an append-only `listing_moderation_reviews` table and a database trigger that rejects UPDATE/DELETE. The backend test source includes a test for this trigger.
   - The test was not run, so database enforcement is source-inspected rather than runtime-verified here.

3. **Presentation and reviewer information — PARTIALLY VERIFIED, LOW**
   - The page dumps the response as JSON. It does not format decision, timestamp, reason or listing association into a readable timeline.
   - The history query returns reviewer ID but no reviewer name/email, and the UI has no reviewer lookup/display.

## 7. Moderator profile and session management

1. **Identity and permissions — PARTIALLY VERIFIED, LOW**
   - `ProfilePage` renders the current auth user object as JSON. The client auth type supports ID, email, first/last name, roles and optional permissions; backend `/auth/me` can return role and permission details.
   - The moderator workspace does not call `/auth/me`, and it does not present an intentional profile view. There is no profile-update form or moderator-specific account management.

2. **Logout — NOT IMPLEMENTED in workspace, MEDIUM**
   - `AuthProvider` implements `logout()` using `POST /auth/logout`, then clears local auth state. No client call site or logout control was found in the inspected client source. The workspace therefore has no user-facing logout action.
   - Logout ignores the API result and clears local state even if the request fails.

3. **Logout-all and session expiry — PARTIALLY VERIFIED, MEDIUM**
   - The backend provides authenticated `POST /api/v1/auth/logout-all`, but the client provider exposes no corresponding function and the moderator UI has no control.
   - `AuthProvider` initializes `loading` to `false`, `user` to `null`, and registers a refresh callback without invoking it on startup. The client does not call `/auth/me` or `/auth/refresh` to restore a session on page load. `apiFetch` only attempts refresh after a 401 from a child request; the moderator layout hides children when there is no in-memory user. A reload can therefore redirect a still-cookie-authenticated moderator to login before a child API request can bootstrap the session.
   - Backend session revocation is enforced by token validation. The client has no dedicated session-expiry/revocation feedback or moderator-session tests.

## 8. Authorization and security boundaries

1. **Frontend route guard — PARTIALLY VERIFIED, LOW**
   - `ModeratorLayout` redirects unauthenticated users to `/login` and users without the moderator role to `/forbidden`, based on `AuthProvider` state.
   - This is a client-side navigation guard, not server-side page authorization. It should not be treated as a security boundary.

2. **Backend moderation enforcement — PARTIALLY VERIFIED, LOW**
   - `requireAuth` authenticates a server-validated access token. `requirePermission('property.moderate')` resolves authorization server-side for queue, detail, approve, reject and bulk routes. The permission is assigned to the moderator role in the migration.
   - Existing integration-test source checks ordinary users/other roles receive 403 and a moderator can access the queue. An additional authorization test source checks moderator listing moderation and denial from the platform complaint-admin queue. None of those tests was run in this audit.
   - History is also authorized server-side, with a separate listing-management access path for owners/managers.

3. **Client-controlled role/permission and Admin boundary — PARTIALLY VERIFIED, LOW**
   - The client role controls only UI display/navigation. Backend route guards use authenticated server context and the authorization service, not a role value from request JSON.
   - Admin routes are separately guarded by `admin.roles.manage`; complaint administration is also separately authorized. No Admin controls or Admin API calls were found in moderator pages. Existing auth integration test source explicitly denies moderator access to complaints admin queue.
   - No live negative authorization requests were performed. The conclusions are based on current route/middleware source and inspected test assertions.

4. **Sensitive data and error messages — PARTIALLY VERIFIED, LOW**
   - No access token or password is put in the moderator page URLs. Listing IDs are sent in endpoint paths because they identify the requested resource.
   - The profile page displays the signed-in user's user object, including email/roles/permissions if present; the detail page renders backend property/listing data. The error handler returns generic messages for 5xx and controlled messages for client errors. No evidence of secret-bearing page payloads or internal exception text was found in the inspected flows.

## 9. UX and accessibility

1. **Responsive layout — PARTIALLY VERIFIED, MEDIUM**
   - The sidebar has a fixed `w-60` width and the layout has no responsive collapse or mobile navigation treatment. Small-screen usability was not verified in a browser.

2. **Labels and feedback — PARTIALLY VERIFIED, MEDIUM**
   - Listing/history inputs and the report selector have placeholders/options but no associated visible `<label>` or explicit accessible name. Error text is a plain paragraph without a live-region/status role.
   - Native controls and anchors are keyboard-operable by default, but no keyboard or screen-reader run was performed.

3. **Accidental decisions — PARTIALLY VERIFIED, MEDIUM**
   - Approve and reject have no confirmation prompt. There is no submission-in-progress state or disabled action state to prevent duplicate clicks.
   - The stale-detail/current-ID mismatch described above increases the risk of acting on an unintended listing.

4. **Navigation consistency — PARTIALLY VERIFIED, LOW**
   - Sidebar links use normal anchors, but no active route indication, breadcrumb, queue-to-detail route, or consistent back-to-queue action is present.

## 10. Existing tests and exact results

### Frontend

The only discovered frontend test files are:

- `Client/src/providers/auth-provider.test.tsx` — 3 tests, none directly exercises moderator pages.
- `Client/src/components/ui/button.test.tsx` — 2 generic Button tests.

Command run from `Client/`:

```text
npm test -- src/providers/auth-provider.test.tsx src/components/ui/button.test.tsx
```

Exact result: **2 test files; 1 failed, 1 passed; 5 tests total, 3 passed and 2 failed.**

- Button test file: **2 passed**.
- AuthProvider test file: **1 passed, 2 failed**.
- The “successful verify” assertion fails because multiple rendered `mod` elements remain in the DOM. The “invalid verify” test observes the prior test's `u1` user instead of `none`. `Client/vitest.setup.ts` imports only jest-dom and contains no explicit cleanup; the tests do not unmount their renders. This is frontend test-isolation leakage, not evidence that the moderator workflow works or fails.

Two initial invocations were issued from the repository root and failed with npm `ENOENT` because the root has no `package.json`; they executed no tests. The successful test invocation was the `cd Client`-scoped command above.

### Backend and browser

- Backend moderation and authorization integration test files were inspected, including `server/src/modules/landlord/task-16-11-moderation.test.ts` and relevant cases in `server/src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts`.
- **No backend test was run.** The moderation integration test provisions accounts/listings and mutates database rows, which is outside the read-only/no-data-change constraint.
- No backend server was started, no API was contacted, no production data was used, and no browser/E2E verification was performed.

## 11. Missing tests

No client tests currently cover:

- Dashboard count, metadata contract, loading/error states or navigation.
- Report retrieval, report filter/search, pagination, empty/error states or action authorization.
- Listing detail rendering and listing/property/pricing/history fields.
- Approval success and failure, 401/403/409/422 handling, action refresh, or duplicate submissions.
- Rejection reason trimming, invalid/oversized/non-string input behavior, and accessible feedback.
- Stale detail/changed ID behavior and concurrent decision races.
- Moderation history retrieval, association, attribution, read-only rendering or failures.
- Moderator-only route rendering, forbidden/unauthenticated access, or backend denial through real HTTP integration.
- Profile/session bootstrap, logout, logout-all, expiry or revoked-session UX.

Existing backend test source partially covers listing moderation and authorization, but does not provide frontend integration evidence. Specific gaps include concurrent approve/reject races, history-insert failure after a status change, and single-item rejection with non-string or over-limit reason bodies.

## 12. Defects and severity

| ID | Severity | Status | Defect |
|---|---|---|---|
| D-01 | HIGH | NOT IMPLEMENTED | Reports workspace is a listing-status queue; no moderator report retrieval/decision backend capability was found. |
| D-02 | HIGH | PARTIALLY VERIFIED | Listing decisions can race; conditional pending-state enforcement is not performed after the lock/update, and status changes are not atomic with the history insert. |
| D-03 | HIGH | PARTIALLY VERIFIED | Detail remains visible after changing the ID or a failed load, while actions target the current input ID; the visible listing and action target can diverge. |
| D-04 | MEDIUM | PARTIALLY VERIFIED | Report queue displays a false empty state during loading and after API errors; no retry/error UI exists. |
| D-05 | MEDIUM | PARTIALLY VERIFIED | Single-item rejection has no schema/type/length validation; only blank text is checked in the UI/controller. |
| D-06 | MEDIUM | PARTIALLY VERIFIED | Listing decisions lack confirmation, in-flight disabling, and robust queue/detail/history refresh; failed/422 details are not fully actionable. |
| D-07 | MEDIUM | PARTIALLY VERIFIED | Auth provider does not restore a cookie-backed session on initial load; logout is not exposed and logout-all is not wired. |
| D-08 | MEDIUM | PARTIALLY VERIFIED | Moderator test coverage is absent; the existing focused AuthProvider tests have 2/3 failures due to render leakage. |
| D-09 | MEDIUM | PARTIALLY VERIFIED | Fixed sidebar and unlabeled inputs/selects, plus non-live error feedback, leave responsive and accessibility usability unverified/incomplete. |
| D-10 | LOW | PARTIALLY VERIFIED | History is raw JSON, reviewer is represented only by ID, and history retrieval has no pagination or filters. |
| D-11 | LOW | PARTIALLY VERIFIED | Dashboard has only one metric, no error/empty state, and no metric-to-queue navigation. |

## 13. Recommended implementation phases (dependency order)

1. **Define report-management contract and authorization.** Decide which report types moderators own, then implement/report-review endpoints, report states, details, filters, pagination, and permission rules. Keep complaint administration and Admin endpoints separate.
2. **Make listing decisions race-safe and auditable.** Enforce the expected pending state inside the locked/conditional update; persist status and review record in one transaction; validate single-item reject payloads with an explicit schema and bounded reason; add concurrency and failure-rollback tests.
3. **Stabilize authentication/session bootstrap.** Add a real initial loading/refresh or `/auth/me` bootstrap path, handle revoked/expired sessions, expose logout, and decide whether logout-all belongs in moderator UX. Keep server authorization authoritative.
4. **Build typed moderator client workflows.** Replace JSON dumps/manual IDs with typed report/listing/history views, queue-to-detail navigation, reliable loading/empty/error/retry states, safe action target binding, and post-decision queue/detail/history refresh. Preserve backend 401/403/409/422 details appropriately.
5. **Add workflow tests before release.** Add isolated component/API tests for each user-facing state and behavior, then run targeted backend integration tests in a controlled test database. Include security denial, race, rejection validation, and session-expiry cases.
6. **Accessibility and responsive pass.** Add labels, focus/confirmation/error announcements, pending-action disabling, keyboard checks and responsive navigation; verify at desktop, tablet and mobile breakpoints.
7. **End-to-end acceptance.** Against a non-production test environment only, validate the moderator journey from sign-in through queue, detail, one controlled decision, refreshed history and logout. This audit did not perform this phase.

## Audit boundaries and repository state

Only this audit document was created/replaced for the request. Application code, tests, dependencies, backend files, database schema/data and account files were not edited by this audit. No files were staged, unstaged, committed, pushed or deployed. The six pre-existing staged account-file renames were observed and left unchanged.
