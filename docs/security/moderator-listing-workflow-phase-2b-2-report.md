# Moderator Listing Workflow — Phase 2B-2

## Result

The Moderator listing-review frontend now uses the real moderation queue, listing detail, decision, and history endpoints. Reports remains an explicit not-implemented destination. Focused and complete frontend validation passed. No backend, database, or Admin functionality was changed.

## Files changed

- `Client/src/app/(portal)/moderator/listings/page.tsx` — real pending-review queue, loading/error/empty states, pagination, listing details, and selected-listing navigation.
- `Client/src/app/(portal)/moderator/listings/[listingId]/page.tsx` — structured listing/property/pricing/publication/history detail and confirmed approve/reject actions.
- `Client/src/app/(portal)/moderator/listings/[listingId]/history/page.tsx` — read-only listing audit history.
- `Client/src/app/(portal)/moderator/dashboard/page.tsx` — live pending-review total and queue link with loading/error/empty states.
- `Client/src/app/(portal)/moderator/history/page.tsx` — history landing guidance to open history from a selected listing.
- `Client/src/app/(portal)/moderator/reports/page.tsx` — clear Reports-not-available placeholder; it no longer displays moderation queue records.
- `Client/src/app/(portal)/moderator/layout.tsx` — navigation now labels Reports accurately and uses Next links.
- `Client/src/app/(portal)/moderator/moderation-types.ts` — typed shapes matching the inspected backend response fields.
- `Client/src/app/(portal)/moderator/moderation-display.ts` — shared error and display formatting for listing review pages.
- `Client/src/app/(portal)/moderator/moderator-workflow.test.tsx` — focused isolated UI tests.
- `Client/src/lib/api/client.ts` — preserves structured backend error `details`, including publication validation issues.
- `Client/src/lib/api/client.test.ts` — regression test for structured error detail propagation.
- `docs/security/moderator-listing-workflow-phase-2b-2-report.md` — this report.

The existing profile page was left unchanged.

## Backend API contracts used

Inspected the live landlord routes, controllers, repository queries, and focused moderation tests. The UI uses these existing contracts:

- `GET /landlord/moderation/queue?status=pending_review&limit={limit}&offset={offset}` returns `{ items, total, limit, offset }`. Queue fields used include `listingId`, `title`, `description`, `status`, `rentAmount`, `pricingFrequency`, `createdAt`, `updatedAt`, `propertyTitle`, `city`, `county`, `marketCategory`, `propertyTypeKey`, `listingIntent`, `intendedAudience`, `listingScope`, `advertisedAmount`, and `advertisedCurrency`.
- `GET /landlord/moderation/listings/:listingId` returns `{ listing, property, pricing, history, publication: { ok, details } }`.
- `POST /landlord/listings/:listingId/moderation/approve` accepts an empty JSON object and returns the normalized updated listing.
- `POST /landlord/listings/:listingId/moderation/reject` accepts `{ reason }` and returns the normalized updated listing. The backend requires a nonblank reason.
- `GET /landlord/listings/:listingId/moderation` returns history records with `id`, `listingId`, `reviewerId`, `decision`, `reason`, and `createdAt`.
- Existing routes require `property.moderate`; no role, permission, endpoint, or backend behavior was changed.
- Backend errors use `{ success, message, code, details? }`; the frontend API result now retains `details` for structured 422 publication errors.

## Implemented behavior

- The queue requests only `pending_review`, renders actual queue fields, navigates using each returned `listingId`, and paginates with backend `limit`, `offset`, and `total`.
- Queue and detail state is associated with the current request identity. Prior records are hidden while a new request is pending and are not retained as current after a failed reload.
- Listing detail is selected by the route ID, not manual input. It renders status, listing and property fields, active pricing, publication validation issues, and existing history.
- Approve and reject require `window.confirm`; rejection requires a trimmed, nonblank reason. Controls prevent duplicate submissions, and action URLs use the currently loaded listing ID.
- A 409 stale-decision response displays a conflict message and reloads the detail. 401, 403, 404, 409, 422, and server failures receive distinct user-facing treatment where applicable.
- Successful decisions are reported only after the backend confirms them. Then the frontend reloads queue, detail, and history. It does not optimistically change status. If detail refresh fails after a committed action, the stale detail is cleared so it cannot be submitted again.
- Listing history is read-only and shows only backend-provided IDs, decision, reason, and timestamp. No reviewer name or extra audit metadata is fabricated.
- Dashboard count comes from the queue’s real `total`; no other metrics or sample data are displayed.
- Reports and the history landing page explain their scope and link to the queue without presenting listing records as reports.

## Test coverage and results

Tests use mocked API responses and do not use live backend data or production credentials.

- `cd Client && npx vitest run 'src/app/(portal)/moderator/moderator-workflow.test.tsx' --reporter=dot` — passed **19/19**; repeated independently and passed **19/19** again.
- `cd Client && npx vitest run 'src/app/(portal)/moderator/layout.test.tsx' --reporter=dot` — passed **3/3**.
- `cd Client && npx vitest run src/lib/api/client.test.ts --reporter=dot` — passed **6/6**.
- `cd Client && npm test -- --reporter=dot` — full frontend suite passed: **5 test files, 41 tests**.

Focused workflow tests cover queue loading/success/empty/error states, pagination, navigation, stale queue clearing, dashboard loading/error/empty/count behavior, detail loading and ID-change clearing, approval/rejection targeting, confirmation/cancellation, reason validation, duplicate-submit prevention, success refresh calls, 401/403/409/422 handling, publication details, read-only history, and Reports placeholder behavior.

## TypeScript, lint, and production build

- `cd Client && npx tsc --noEmit` — passed.
- `cd Client && npm run lint` — passed.
- `cd Client && npm run build` — passed. Next.js compiled, completed TypeScript, generated all static pages, and included the Moderator dynamic detail and history routes.

No browser E2E or live backend verification was performed.

## Worktree preservation and remaining limitations

- Changes for this phase are limited to the frontend files listed above and this report. Existing dirty backend files from Phase 2B-1 remain untouched by this phase.
- The six pre-existing staged account-file renames remain staged; no other staged entries were present. Nothing was staged, unstaged, committed, pushed, or deployed.
- Unrelated modifications and untracked files were preserved.
- Report management is intentionally not implemented. Moderator access remains subject to existing client route behavior and backend `property.moderate` authorization.
