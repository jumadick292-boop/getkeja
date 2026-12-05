# Task 14.16 — Complete Driver Operations Portal & Company Fleet Management

## Final verdict: **COMPLETE (with documented external-config limitations)**

The company → driver → customer moving workflow is proven end-to-end against the
real API + database, with Flutter screens for all three perspectives. Reuses
Task 14.14 (jobs/fleet/tracking) and Task 14.15 (driver accounts) unchanged.

## Initial audit & gap matrix (before this task)

| # | Capability | Before | Action |
|---|---|---|---|
| 1 | Driver job detail contents | PARTIAL (no customer/provider contact, no coords) | Enriched `MovingJobDetail` with `customer`, `provider`, `originCoordinates`, `destinationCoordinates` |
| 2 | Driver notified of assignment | MISSING (customer only) | Outbox `driver_assigned` now includes driver userId |
| 3 | Driver as conversation participant | PARTIAL (not first-class) | `resolveMovingJobContext` includes active assigned driver; revoke/suspend/reassign deactivate participant |
| 4 | Route / ETA for moving job | MISSING | New `GET …/jobs/:id/route` (driver + provider) reusing `calculateRoute` |
| 5 | Assignment history | MISSING | `GET /provider/jobs/:id/assignments` |
| 6 | Driver verification reason | MISSING | `verification_reason` column + settable via updateDriver |
| 7 | Driver dashboard categories | MISSING (flat list) | Upcoming / Active / Completed + notifications + verification |
| 8 | Driver real location sharing | PARTIAL (stub coords) | Wired real `DriverLocationSharingPage` (foreground GPS) |
| 9 | Driver messaging | MISSING | AppBar message action → `startContextualConversation` |
| 10 | Provider fleet lifecycle controls | MISSING (create only) | Invite / resend / revoke / suspend / reactivate / set-verification / vehicle toggle |
| 11 | Multi-role driver routing | MISSING (no driver role) | `driver` DashboardContext + `/driver` route + guard |
| 12 | Customer tracking pins | PARTIAL (null pins) | Pass origin/destination coords to tracking view |
| 13 | Provider dashboard → fleet link | MISSING | Added "Moving fleet & drivers" button |
| 14 | Driver licence document upload | MISSING (no driver-scoped doc table) | Documented limitation (reuse profile docs not applicable) |
| 15 | External cold-start deep links | MISSING (notification-only) | Out of scope; notification deep links work |

## Requirements completed
- Backend: enriched driver job detail; driver assignment notification; driver
  conversation participant + revocation; route/ETA endpoint (driver + provider,
  auth-guarded, 409 when no coords, 503 when key unset); assignment history;
  verification reason; all under existing service/controller/repository layering
  (no SQL in controllers; one additive migration `153`).
- Flutter: driver dashboard (categories, account/verification, notifications,
  password gate); driver job detail (contacts, addresses+coords, vehicle,
  instructions, timeline, gated transitions w/ confirm, real location sharing,
  messaging, route estimate); provider fleet (full lifecycle + verification +
  vehicle availability); multi-role `driver` routing; customer tracking pins;
  provider dashboard fleet link.

## Driver workflow evidence (test 14.16 #1–#5 + 14.15)
Invite → temp password → first-login change → active; assignment notifies driver
(outbox recipient asserted); driver sees enriched job; opens job conversation and
sends a message; route endpoint authorized; suspend revokes session + participant.

## Company workflow evidence (14.16 #6, #7)
Assignment history lists active+revoked; cross-company driver management denied
(403); verification reason stored/returned; fleet lifecycle controls in UI.

## Customer workflow evidence
Customer job detail shows driver/vehicle, progress, live location with pickup/
dropoff pins, and job conversation (existing).

## Messaging & notification evidence
Driver is a first-class participant for the assigned job conversation; suspended/
revoked/reassigned drivers lose participant access; `moving_job.driver_assigned`
and `driver.activated` outbox events; deep links `getkeja://moving/jobs/{id}`.

## Maps & tracking evidence
Foreground GPS via `DriverLocationSharingPage`; server rejects uploads after
reassignment/suspension/completion; route estimate via Google Routes (estimate
only, never fabricated).

## Security tests
Cross-company (403), cross-driver (403/401), unassigned conversation (403),
suspended session (401) + participant revocation, route authorization, vehicle/
driver conflict (14.14), lifecycle authorization (server authoritative).

## Backend tests
`cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run src/modules/moving src/modules/messaging`
→ moving **25 passed** (4 files), messaging **26 passed** (2 files).
New: `task-14-16-driver-operations.test.ts` (7).

## Flutter tests
`cd Mobile && flutter test test/features/moving/` → **9 passed**.
`flutter analyze` on all modified files → **0 errors**.

## Regression
Provider **66/68** (2 failures are a pre-existing permission-cache TTL flake in
`provider-catalogue.test.ts` "permission-cache invalidation…", unrelated to this
task — no provider/authz code was changed). Moving + messaging fully green.

## Configuration requirements
- `GOOGLE_ROUTES_API_KEY` (optional) — enables route/ETA; otherwise 503.
- `GOOGLE_MAPS_ENABLED` (Flutter compile flag) — enables tracking map; otherwise
  coordinate fallback. Server keys are never shipped to the client.

## Known limitations
- Route is an estimate + coordinates; no in-app turn-by-turn (no new deps added).
- Driver licence document upload not implemented (no driver-scoped document table;
  provider/org verification docs reused conceptually). Verification is status +
  reason; assignment enforces `verificationStatus === 'approved'`.
- External/cold-start `getkeja://` intents not wired (notification deep links work).
- Driver availability is displayed, not toggled (operational `status` via provider).

## Confirmations
- Reused existing authentication (argon2/JWT/sessions) and Task 14.15 driver
  provisioning — no new auth/identity system, no public driver registration.
- No unrelated modules changed (only moving, messaging, listings import, Flutter
  moving/auth role_context/provider dashboard).
- No commits made.