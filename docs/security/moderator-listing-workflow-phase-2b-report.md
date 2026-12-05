# Moderator Listing Workflow — Phase 2B Stop Report

**Date:** 2026-12-01
**Scope:** Read-only inspection of current listing moderation UI and backend contracts.
**Outcome:** Implementation stopped before frontend edits because source inspection found a backend decision-integrity defect. No backend changes are permitted in this phase, and the requested workflow depends on reliable conditional decisions and audit records.

## Summary

The current Moderator listing page is still a manual-ID JSON prototype. Queue, detail, approve, reject and history API contracts exist, and queue/detail/action routes require `property.moderate`. The history table is protected against UPDATE/DELETE.

However, source inspection shows the backend does not guarantee concurrent moderation decisions are conditional or atomic with their audit entries. The controller checks `pending_review` before calling repository transition code. Approval's locked transaction does not re-check status after obtaining the row lock; rejection updates by listing ID without a pending-status condition. Both handlers insert history after the listing state update, using a separate repository query. A competing decision can therefore pass the earlier check, overwrite a later decision, and/or create an audit trail inconsistent with the final listing state. A failed history insert can leave a state transition without its audit record.

This directly conflicts with the Phase 2B requirement to preserve backend conditional-transition and immutable-audit guarantees. Per instruction, this defect is documented and implementation stops here. No frontend or backend behavior was changed, and no tests/build were run for this phase.

## Files changed

- Created only `docs/security/moderator-listing-workflow-phase-2b-report.md`.
- No application source, tests, dependencies, backend files, or database files were changed.
- No staging, unstaging, commit, push or deployment was performed.

## Current UI inspected

- `Client/src/app/(portal)/moderator/listings/page.tsx` — a free-text ID input, manual detail load, raw JSON display, and approve/reject buttons. The current action handlers use the current text input ID rather than an ID bound to the displayed detail.
- `Client/src/app/(portal)/moderator/history/page.tsx` — manual listing ID lookup and raw JSON response. No edit/delete controls are present.
- `Client/src/app/(portal)/moderator/dashboard/page.tsx` — requests the queue total, but only displays an em dash until a successful response.
- `Client/src/app/(portal)/moderator/reports/page.tsx` — currently uses the listing moderation queue despite its Reports label. No changes were made; report management is outside this phase.
- `Client/src/lib/api/client.ts` and `Client/src/providers/auth-provider.tsx` — Phase 2A API client and session foundation were inspected. No changes were made in this phase.

## Backend API contracts inspected

Routes are mounted under `/api/v1/landlord`; the landlord router first applies authentication.

| Purpose | Contract | Response / behavior observed |
|---|---|---|
| Queue | `GET /api/v1/landlord/moderation/queue?status=&limit=&offset=` | Defaults to `pending_review`; responds with `{ items, total, limit, offset }`. Queue items include listing ID, title, description, status, rent/pricing frequency, timestamps, property ID/title, city/county, market category/type key, listing intent/audience, listing scope and advertised amount/currency. |
| Detail | `GET /api/v1/landlord/moderation/listings/:listingId` | Returns `{ listing, property, pricing, history, publication: { ok, details } }`. |
| Approve | `POST /api/v1/landlord/listings/:listingId/moderation/approve` | Requires `property.moderate`; controller expects pending status and returns normalized listing after publication validation and audit insert. Publication validation can return 422 with structured details. |
| Reject | `POST /api/v1/landlord/listings/:listingId/moderation/reject` | Requires `property.moderate`; body contains `reason`; controller rejects a blank trimmed reason and returns normalized listing after the state update and audit insert. |
| History | `GET /api/v1/landlord/listings/:listingId/moderation` | Returns review rows containing `id`, `listingId`, `reviewerId`, `decision`, `reason`, and `createdAt`, newest first. It permits moderators with `property.moderate` or authorized listing managers. |

`server/src/modules/landlord/landlord.routes.ts` applies `requirePermission('property.moderate')` to queue, detail, approve and reject. `server/src/db/migrations/169_listing_moderation.sql` assigns that permission to the moderator role and installs a trigger rejecting UPDATE/DELETE on `listing_moderation_reviews`.

Inspected relevant test source: `server/src/modules/landlord/task-16-11-moderation.test.ts` checks paginated queue, status filtering, detail fields, permission denial, sequential stale approval returning 409, reason-required rejection, validation 422, and immutable history. These tests were not run. The sequential repeat test does not cover simultaneous approval/rejection races or history-insert rollback.

## Backend correctness defect — blocking

### Evidence

1. In `server/src/modules/landlord/landlord.controller.ts`, `approveListing` and `rejectListing` each read the listing and check `listing.status !== 'pending_review'` before invoking the repository transition.
2. `server/src/modules/landlord/landlord.repository.ts`, `publishListingAtomic`, starts a transaction and obtains `SELECT id ... FOR UPDATE`, but does not select or verify the current listing status after acquiring the lock. The subsequent update is `WHERE id = $1`, not conditional on `status = 'pending_review'`.
3. The rejection handler calls the general `setListingStatus` repository method. That method executes `UPDATE property_listings ... WHERE id = $...`, without a pending-status predicate or row lock.
4. Both controller paths call `addModerationReview` only after the listing update returns. `addModerationReview` issues a separate `pool.query` INSERT; it does not share the transition's transaction.
5. The existing sequential stale-decision test verifies only a second request started after an earlier decision completed. It does not establish race safety or atomicity between state transition and audit append.

### Impact

- Two concurrent decisions can both pass the controller's initial pending check. The later operation can update a listing after another decision has already changed it, and can append a conflicting or duplicate decision record.
- If an audit insert fails after a successful listing update, the state change can persist without its corresponding audit record.
- Thus a 409 response is not a guaranteed outcome for concurrent stale decisions, and the audit table's immutability does not make the decision/recording operation atomic.

### Required follow-up

Before implementing the decision UI, fix this in an explicitly authorized backend phase: perform a conditional transition against the expected pending state under a transaction/lock, record the matching review in that same transaction, and add concurrency plus rollback/failure tests. Preserve publication validation and existing authorization. Re-run the focused backend moderation tests in a safe isolated test database. This report does not implement or prescribe a code change beyond identifying that requirement.

## Why Phase 2B stopped

The task explicitly says to document a backend correctness defect and stop rather than silently changing backend behavior during a frontend-only phase. Building confirmation controls, response refreshes or success states on top of a non-atomic decision contract would not make the workflow safe. Therefore:

- No queue/detail/action/history frontend work was implemented.
- No moderator frontend tests were added or modified.
- No backend tests, frontend tests, TypeScript, lint or production build were run for this phase.
- No API calls, database access, or moderation decisions were performed.

## Worktree preservation

At initial inspection the worktree contained 774 changed/untracked entries (232 tracked changed paths, 542 untracked paths, and no deletion flags). Six staged account-file renames were present:

1. Notifications preferences page to account/preferences.
2. Profile management page to account/profile.
3. Profile page to account/profile.
4. Devices page to account/security.
5. MFA management page to account/security.
6. Sessions page to account/security.

All six staged renames were preserved. Existing unrelated changes and untracked files were left untouched. This report is the only file created for Phase 2B.
