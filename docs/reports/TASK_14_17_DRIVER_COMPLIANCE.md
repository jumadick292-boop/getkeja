# Task 14.17 — Driver Compliance Documents, Availability & Assignment Readiness

## A. Final verdict

**COMPLETE (backend + Flutter).**

A moving company can configure mandatory document requirements, review /
approve / reject / request-replacement of each driver's compliance documents,
override driver availability, and see a server-authoritative readiness verdict
that gates assignment. Drivers self-serve uploads, replacements, download URLs
and their own availability. Binary documents live in the existing shared private
S3 bucket; only metadata is stored in Postgres. No new storage, auth, RBAC,
messaging or notification subsystem was introduced.

## B. What was reused (not rebuilt)

- **Private binary storage**: `profile/private-document-storage.service.ts`
  (`putPrivateDocument` / `deletePrivateDocument` / `signedPrivateDocumentUrl`,
  300 s signed URLs).
- **Upload validation**: `verification-document-upload.validation.ts`
  (10 MB cap; PDF/JPEG/PNG/WebP magic-byte detection) and
  `verification-document-upload.middleware` (`receiveVerificationDocument`,
  multer field `file`).
- **Auth/RBAC/provider context**: existing moving provider authorization
  (`provider.moving.manage_fleet` / `assign_driver` / `share_location` /
  `view_locations`).
- **Messaging/notifications**: existing transactional outbox + deep links
  (`driver.document_reviewed`, `driver.document_expiring`).
- **Drivers/vehicles**: existing `moving_drivers` / `moving_vehicles` /
  `moving_job_assignments` (Task 14.14).

## C. Schema

- Migration `154_moving_driver_compliance_availability.sql` (applied,
  idempotent):
  - enums `moving_driver_availability`
    (`available | unavailable | busy | suspended`) and
    `moving_driver_document_status`
    (`uploaded | under_review | approved | rejected | replacement_uploaded |
    deleted`).
  - `moving_drivers` availability columns (`availability`, `availability_reason`,
    `availability_changed_by`, `availability_changed_at`).
  - tables `moving_driver_document_requirements`,
    `moving_driver_documents` (metadata only; `byte_size` CHECK ≤ 10 MB;
    `version`, `supersedes_id`, `expires_at`, `sha256`),
    `moving_driver_document_access_log`,
    `moving_driver_availability_history`.
- Binary content is never stored in Postgres; `storage_key` points at the shared
  private bucket.

## D. Backend surface (`server/src/modules/moving/`)

- `moving.schemas.ts`: `uploadDriverDocumentSchema`,
  `reviewDriverDocumentSchema` (`approved | rejected | request_replacement`),
  `driverSelfAvailabilitySchema` (`available | unavailable`),
  `driverCompanyAvailabilitySchema` (all four), `documentRequirementSchema`.
- `moving.repository.ts`: `insertDriverDocument` (versioning via
  `MAX(version)+1`, `$3::text` cast to avoid text/varchar inference error),
  `reviewDriverDocument`, `logDocumentAccess`, requirement list/upsert,
  availability update + history, `findVehicleConflict` / `findDriverConflict`,
  `lockDriverForUpdate` / `lockVehicleForUpdate`.
- `moving.service.ts`: driver upload/replace/download-url, company
  list/review/download-url, requirement list/set, self/company availability,
  `getDriverCompliance` / `getDriverReadiness`, and `assignDriverVehicle`
  rewritten to lock driver + vehicle `FOR UPDATE`, recompute readiness under the
  lock, reject on vehicle/driver conflict, set driver `busy`, and emit the
  assignment outbox event.
- `moving-expiry.worker.ts`: idempotent `moving-expiry-sweep` (PgBoss, 6 h cron,
  gated by `MOVING_EXPIRY_WORKER_ENABLED`) that flags expiring approved
  documents and enqueues `driver.document_expiring` exactly once; wired into
  `main.ts` start/stop.
- `moving.controller.ts` / `moving.routes.ts`:
  - driver: `GET /driver/compliance`,
    `POST /driver/documents`,
    `POST /driver/documents/:id/replace`,
    `GET /driver/documents/:id/download-url`,
    `POST /driver/availability`.
  - company: `GET /provider/drivers/:id/documents`,
    `GET /provider/drivers/:id/readiness`,
    `POST /provider/drivers/:id/availability`,
    `GET /provider/drivers/:id/availability/history`,
    `GET /provider/documents/:id/download-url`,
    `POST /provider/documents/:id/review`,
    `GET|POST /provider/document-requirements`.

## E. Readiness rule (server-authoritative)

`computeReadinessReasons` blocks assignment when the driver has any mandatory
requirement without an `approved`, non-expired document, or has a
`rejected`/`under_review` mandatory document. Assignment re-reads the driver
under a row lock so concurrent assignments cannot race the verdict.

## F. Flutter (`Mobile/lib/features/moving/`)

- Datasource: `getDriverCompliance`, `setDriverSelfAvailability`,
  `uploadDriverDocument` / `replaceDriverDocument` (multipart),
  `companyListDriverDocuments`, `getDriverReadiness`,
  `setDriverCompanyAvailability`, `reviewDriverDocument`.
- State: `driverComplianceProvider` (load + setAvailability).
- Pages: `driver_compliance_page.dart` (readiness banner, availability chips,
  document list with status/expiry/rejection + replace, upload FAB, company
  requirements) and `provider_driver_compliance_page.dart` (readiness, documents
  with approve/reject/request-replacement, availability override).
- Routes: `/driver/compliance`, `/provider/drivers/:driverId/compliance`;
  entry points from the driver dashboard (compliance action) and the fleet page
  (tap a driver / “Compliance & availability” menu).

## G. Verification

- Backend: `task-14-17-compliance.test.ts` — 8 passing (upload validation +
  413; company/cross-company/cross-driver access; driver-cannot-approve;
  approve/reject/replace + history; readiness gating for
  missing/pending/rejected/expired; availability self/override/409; busy +
  suspended + revoked; vehicle conflict + concurrent double-book; expiry sweep
  idempotency + rejected-doc notification).
- Full moving backend suite: 33 passing.
- Flutter: `flutter test test/features/moving/` — 11 passing
  (incl. `driver_compliance_test.dart`).
- `flutter analyze lib/features/moving` — no errors.

## H. Notes / limitations

- `provider-catalogue.test.ts` test 19 fails in this WIP tree because migration
  `107` (pre-existing) grants `service_provider` the
  `provider.catalogue.manage` permission, contradicting that test's 403
  premise. It is unrelated to Tasks 14.14–14.17 (no provider/org permission
  resolution was changed); provider/messaging otherwise 87/88.
- Document download uses 300 s signed URLs; binary content stays in the shared
  private bucket.