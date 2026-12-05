# Task 14.14 — Moving Services Marketplace, Driver Assignment and Live Trip Tracking

## 1. Final verdict

**COMPLETE (core moving-services vertical slice).**

The existing Get Keja moving engine (marketplace request → quotation → accepted →
`moving_jobs`) is reused end-to-end. This task adds the genuinely missing pieces —
a **fleet (vehicles + verified drivers)**, **driver/vehicle job assignment**, and
**authorized live driver location tracking** with a real Uber/Bolt-style lifecycle
— and wires the customer/provider/driver Flutter experience. No duplicate
subsystem, payment rail, chat system or notification system was introduced.

The customer can now see **who** is moving their belongings (driver + vehicle),
**where** the driver is during an active job (live authorized location with
stale/unavailable states), **how to contact** the provider/driver (existing
job-scoped messaging), and **what stage** the move has reached (extended
lifecycle + timeline).

## 2. Existing infrastructure audited and reused

| Capability | Reused |
|---|---|
| Provider onboarding + `moving_service_provider` + verification | `specialized_profiles`, `/api/v1/provider/*` |
| Service catalogue (offerings, pricing, capabilities) | `provider_service_offerings`, `/provider/services/*` |
| Request → quotation → accept | `service_requests`, `service_quotations` |
| Moving job + lifecycle + history + staff | `moving_jobs`, `/api/v1/moving/*` (Task 13.6) |
| Messaging (job-scoped) | `conversations.moving_job_id`, `/api/v1/messaging/*` |
| Notifications + deep links | outbox, `getkeja://moving/jobs/:id` |
| Reviews / complaints | `/api/v1/reviews`, `/api/v1/complaints` (moving eligible) |
| Maps / geolocation | `google_maps_flutter`, `geolocator`, Routes API |
| Location-sharing pattern (polling, consent, retention) | `location_sharing_sessions` model |

## 3. Backend files changed

- `server/src/db/migrations/150_moving_fleet_and_tracking.sql` (**new**)
- `server/src/modules/moving/moving.types.ts` (new states + fleet/assignment/location types)
- `server/src/modules/moving/moving.lifecycle.ts` (pickup-side states, transitions, `isTrackingActive`)
- `server/src/modules/moving/moving.schemas.ts` (fleet/assignment/location schemas, extended enums)
- `server/src/modules/moving/moving.repository.ts` (vehicle/driver CRUD, assignment + conflict, location insert/latest/clear, detail extension)
- `server/src/modules/moving/moving.service.ts` (fleet, assignment, location share/read, tracking termination)
- `server/src/modules/moving/moving.controller.ts` (handlers)
- `server/src/modules/moving/moving.routes.ts` (routes)
- `server/src/modules/moving/moving.test.ts` (updated lifecycle path — corrected, not weakened)
- `server/src/modules/moving/task-14-14-fleet-tracking.test.ts` (**new**)

## 4. Flutter files changed

- `Mobile/lib/features/moving/data/datasources/moving_remote_datasource.dart` (fleet/assignment/location)
- `Mobile/lib/features/moving/data/repositories/moving_repository_impl.dart`
- `Mobile/lib/features/moving/presentation/state/moving_state.dart` (fleet + location providers)
- `Mobile/lib/features/moving/presentation/pages/provider_fleet_page.dart` (**new**)
- `Mobile/lib/features/moving/presentation/pages/provider_moving_job_detail_page.dart` (assign + share + new lifecycle)
- `Mobile/lib/features/moving/presentation/pages/moving_job_detail_page.dart` (assigned driver/vehicle + live tracking)
- `Mobile/lib/features/moving/presentation/pages/driver_location_sharing_page.dart` (**new**)
- `Mobile/lib/features/moving/presentation/widgets/moving_job_tracking_view.dart` (**new**)
- `Mobile/lib/app/router/app_router.dart` (`/provider/moving/fleet` route)
- `Mobile/test/features/moving/moving_job_tracking_test.dart` (**new**)
- `Mobile/test/features/moving/provider_fleet_test.dart` (**new**)

## 5. Migrations added and reasons

- **150_moving_fleet_and_tracking.sql** — adds `moving_vehicles`, `moving_drivers`,
  `moving_job_assignments`, `moving_job_locations`; extends `moving_job_status`
  with `heading_to_pickup`, `arrived_at_pickup`, `loading`,
  `en_route_to_destination`; adds fleet/assign/share-location permissions. Additive
  and idempotent; applied successfully; re-run reports no pending migrations.

## 6. API endpoints added or reused

Reused: all `/api/v1/marketplace/*`, `/api/v1/moving/jobs/*` (customer),
`/api/v1/moving/provider/jobs/*` (progress/completion/staff/etc.), messaging,
notifications, reviews.

Added (all `requireAuth`, resource-scoped):
- `GET/POST /api/v1/moving/provider/vehicles`, `PATCH .../vehicles/:vehicleId`
- `GET/POST /api/v1/moving/provider/drivers`, `PATCH .../drivers/:driverId`
- `POST /api/v1/moving/provider/jobs/:jobId/assign`
- `POST /api/v1/moving/provider/jobs/:jobId/location` (driver/staff share)
- `GET /api/v1/moving/provider/jobs/:jobId/location` (provider read)
- `GET /api/v1/moving/jobs/:jobId/location` (customer read)

## 7. Customer moving workflow evidence

Request → quote → accept → job is the existing, tested flow (`moving.test.ts` #1–#3).
The customer job detail now renders assigned driver + vehicle and a live tracking
view (`moving_job_detail_page.dart`). Verified by `task-14-14` test #3 (customer
reads live location) and Flutter `moving_job_tracking_test.dart`.

## 8. Provider quotation & assignment evidence

Quotation/accept reused (marketplace). Assignment: `task-14-14` test #2 (verified
driver + available vehicle accepted; unverified rejected 400) and #6 (same-day
vehicle double-booking rejected 409). Provider fleet CRUD: test #1.

## 9. Driver workflow evidence

A driver is a `moving_drivers` row optionally linked to a `users` account. The
linked driver shares location via `POST .../location` (test #3), sees the job in
the provider job list (assigned staff/driver scope), and uses the foreground
`DriverLocationSharingPage`. Non-assigned users are denied (test #4 → 403).

## 10. Live tracking implementation & permission model

- **Real authorized updates**: driver device GPS stream → `POST .../location`
  (throttled 15s) → `moving_job_locations`; customer/provider read the latest via
  `GET .../location` (poll 15s). Not static pins, not manual entry.
- **Authorization**: linked driver OR owning provider OR assigned staff may share;
  only the customer, owning provider, or assigned staff may read. Cross-customer
  read → 403 (test #3); non-assigned provider share → 403 (test #4).
- **Consent & window**: foreground only (no background tracking); sharing allowed
  only while `isTrackingActive(status)`; permission-denied handled with guidance.
- **Termination**: on completed/cancelled/failed the service clears locations and
  `trackingActive=false` (test #5: location null, further updates 409).
- **Stale/unavailable**: 5-minute staleness flag + explicit unavailable/waiting
  states (Flutter test).
- **Retention**: only the latest 500 points per job are kept.

## 11. Messaging & notification evidence

Messaging reuses `conversations.moving_job_id` (existing participant-only auth);
customer/provider job pages already launch the job conversation. Notifications
reuse the outbox; assignment/progress emit `moving_job.*` events with
`getkeja://moving/jobs/:id` deep links.

## 12. Payment verification evidence

Payments are the existing invoice/tenancy-based rails (M-Pesa/Pesapal, idempotent
callbacks, double-entry ledger). Moving jobs carry an immutable `agreed_price`
snapshot. **Documented limitation:** there is no moving-job-specific invoice
linkage (payments key off `invoice_id → tenancy`); a dedicated moving-job payment
flow is not built here and would require an invoice per job — reported, not
rebuilt, per the no-duplicate-rails rule.

## 13. Authorization test results

`task-14-14-fleet-tracking.test.ts`: cross-customer location read 403, non-assigned
provider share 403, unverified-driver assignment 400, same-day vehicle conflict 409,
tracking terminated on completion (409 on further updates). Existing `moving.test.ts`
#4 (cross-customer/provider job access 403) still passes.

## 14. Flutter & backend test counts

- Backend moving: **11 passed** (`moving.test.ts` 5 + `task-14-14` 6).
- Backend regression (marketplace, house-seeker, provider, messaging, payments,
  tenant): **179 passed**.
- Flutter moving: **6 passed** (jobs list, provider jobs, tracking ×3, fleet).
- `flutter analyze` (moving + tests + router): no errors.
- Server `tsc --noEmit` (12 GB heap): **0 errors in `modules/moving`**; only
  pre-existing errors in landlord/statements/tenant.repository remain.

## 15. Exact test commands

```
# Backend
cd server && npx vitest run src/modules/moving
cd server && npx vitest run src/modules/marketplace src/modules/house-seeker/house-seeker.test.ts \
  src/modules/provider/provider.test.ts src/modules/messaging src/modules/payments/payment.test.ts src/modules/tenant
cd server && NODE_OPTIONS=--max-old-space-size=12288 npx tsc --noEmit

# Flutter
cd Mobile && flutter test test/features/moving
cd Mobile && flutter analyze lib/features/moving test/features/moving
```

## 16. Known limitations and impact

- **Moving-job payments**: no per-job invoice; existing invoice/tenancy rails used.
  Impact: a move is priced (`agreed_price`) but not separately invoiced in this slice.
- **Maps keys**: `GOOGLE_MAPS_SERVER_API_KEY` / `GOOGLE_ROUTES_API_KEY` are unset in
  `.env`; tracking renders coordinates + states and uses Google Maps when
  `GOOGLE_MAPS_ENABLED` is set. No tile proxy. Impact: map tiles require key config.
- **Background tracking**: intentionally not implemented (foreground only, with
  driver awareness), per the privacy requirement.
- **ETA/turn-by-turn**: not wired; Routes API exists but no ETA surfaced. Impact:
  customer sees live location + last-update time, not an ETA.
- **Flutter l10n**: new labels use literal strings pending extraction.
- **No commits made.**

## 17. Existing workflows intact

Tenant (24), tenant-lifecycle (6 Flutter), house-seeker (57), marketplace, provider,
payments, messaging, notifications suites all pass unchanged (179-test regression +
6 Flutter). The only edit to an existing test was correcting `moving.test.ts` #2 to
the extended lifecycle path (same assertions, more granular states).