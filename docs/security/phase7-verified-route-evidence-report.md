# Phase 7 Verified Route Evidence Report

## Summary

- VERIFIED rows reviewed: 114
- Retained VERIFIED: 45
- Downgraded to UNVERIFIED: 69
- PUBLIC-BY-DESIGN rows reviewed: 4
- Matrix reconciled: 1151 rows, 0 missing, 0 extra, 0 malformed

## Existing verified evidence

### Finance and payment

- `GET /api/v1/payments/statement` — `caretaker-authorization.test.ts`, `caretaker cannot access endpoints that tenant and landlord can` — tenant 200 and caretaker 403/404, exact tenant statement boundary.
- `GET /api/v1/payments/status/:checkoutRequestId` and `GET /api/v1/payments/status/:providerTransactionId` — `caretaker-authorization.test.ts`, payment status and cross-user IDOR cases — exact status route exercised with authorized tenant and denied caretaker.
- `GET /api/v1/payments/receipts` — `caretaker cannot access endpoints that tenant and landlord can` — tenant 200, caretaker 403/404.
- `GET /api/v1/payments/deposits` — caretaker denial test — exact route with caretaker denied.
- `POST /api/v1/payments/initiate` and `/api/v1/payments/mpesa/initiate` — caretaker denied; tenant positive initiation in payment IDOR tests.
- `POST /api/v1/payments/reconcile/:paymentTransactionId` — caretaker reconcile denial test.
- `POST /api/v1/payments/reversals` — caretaker reversal denial test.
- `GET /api/v1/payments/unmatched` — caretaker unmatched-list denial test.
- `POST /api/v1/payments/unmatched/:unmatchedPaymentId/resolve` — caretaker resolution denial test.
- `GET /api/v1/payments/landlord/dashboard` — landlord positive and caretaker empty-scoped behavior test.
- `GET /api/v1/rms/finance/unapplied` — Task 1C `scopes balances, invoice and payment reads, allocations, and ledger to authorized actors` — owner/manager positive, outsider/cross-property denied.
- `GET /api/v1/rms/billing/invoices/:invoiceId` — Task 1C finance authorization test — owner allowed, outsider denied.
- `GET /api/v1/rms/finance/invoices/:invoiceId/summary` — Task 1C finance authorization test — tenant allowed, outsider denied.
- `GET /api/v1/rms/finance/transactions/:paymentId` — Task 1C finance authorization test — tenant positive, outsider denied.
- `/api/v1/rms/finance/allocate-auto` and `/api/v1/rms/finance/allocate` — Task 1C finance authorization test — owner positive, cross-owner/cross-invoice denied.
- `/api/v1/rms/finance/ledger` and `/api/v1/rms/finance/ledger/:entryId/lines` — Task 1C finance authorization test — ordinary owner denied lines, financial administrator allowed; finance ledger scope tested.

### Administration

- `GET/POST/PATCH/DELETE /api/v1/auth/admin/roles` and `/api/auth/admin/roles` — Task 1D `applies the same administrator checks to reads, role/permission changes and account status on both mounts` — exact canonical/alias paths authorized for admin and denied for ordinary/suspended actors.
- `PATCH /api/v1/auth/admin/roles/:roleId` and `PATCH /api/auth/admin/roles/:roleId` — exact alias-equivalence test patches a role only for admin actors.
- `DELETE /api/v1/auth/admin/roles/:roleId` and `DELETE /api/auth/admin/roles/:roleId` — exact alias-equivalence test denies ordinary actors and permits super-admin deletion.
- `GET /api/v1/auth/admin/roles/:roleId/permissions` and `GET /api/auth/admin/roles/:roleId/permissions` — exact alias-equivalence test denies ordinary actors and allows admin reads.
- `POST /api/v1/auth/admin/roles/:roleId/permissions/:permissionId` and `POST /api/auth/admin/roles/:roleId/permissions/:permissionId` — exact alias-equivalence test verifies permission assignment.
- `DELETE /api/v1/auth/admin/roles/:roleId/permissions/:permissionId` and `DELETE /api/auth/admin/roles/:roleId/permissions/:permissionId` — exact alias-equivalence test verifies permission removal.
- `PUT /api/v1/auth/admin/roles/:roleId/permissions` and `PUT /api/auth/admin/roles/:roleId/permissions` — exact alias-equivalence test replaces permission sets.
- `GET /api/v1/auth/admin/permissions` and `GET /api/auth/admin/permissions` — exact alias-equivalence test verifies admin reads and ordinary denial.
- `POST /api/v1/auth/admin/permissions` and `POST /api/auth/admin/permissions` — exact alias-equivalence test verifies admin creation and ordinary denial.
- `POST /api/v1/auth/admin/users/:targetUserId/roles` and `POST /api/auth/admin/users/:targetUserId/roles` — exact alias-equivalence test verifies assignment by admin and denial for ordinary users.
- `GET/POST/DELETE /api/v1/auth/admin/roles/:roleId/permissions` and alias mount — Task 1D exact permission management tests.
- `GET/POST/PATCH /api/v1/auth/admin/users/:targetUserId/status` and alias mounts — Task 1D exact account-status tests.
- `POST/DELETE /api/v1/auth/admin/users/:targetUserId/roles` — Task 1D exact role assignment/removal tests.
- `GET /api/v1/auth/admin/audit` and `/api/auth/admin/audit` — Task 1D exact audit read tests.
- `POST /api/v1/auth/admin/permissions` — Task 1D exact permission creation test and unauthorized denial.
- Task 1C also verifies `/api/v1/auth/admin/roles`, `/api/v1/auth/admin/audit`, role assignment/removal, and suspended-session behavior.

### Organization

- `POST /api/v1/auth/organisations` — organization authorization test creates organizations.
- `GET/PATCH /api/v1/auth/organisations/:organizationId` — organization authorization test covers active owner/member and cross-organization/cross-member denial.
- `POST/GET/DELETE /api/v1/auth/organisations/:organizationId/invitations` — organization authorization test verifies owner-only invitation behavior.
- `POST /api/v1/auth/organisations/:organizationId/invitations/accept` — exact acceptance test.
- `PATCH/DELETE /api/v1/auth/organisations/:organizationId/members/:memberId` — revoked membership and role-change tests.

### Complaints and moderation

- `GET /api/v1/complaints/admin/queue` — Task 1C exact platform admin/moderator boundary test.
- `GET /api/v1/landlord/moderation/queue` — Task 1C exact moderator positive, ordinary denial test.

## Public-by-design

- `/health`, `/ready` — intentionally unauthenticated health/readiness probes.
- Payment callback/IPN routes — public provider boundaries; provider signature/token verification must remain implementation-specific.
- Google `/google/callback` routes — public OAuth callback protected by state/PKCE, redirect URI and token verification.

## Downgraded routes

The 69 routes downgraded from VERIFIED shared the broad payment, finance or admin prefix but had no exact named passing HTTP route request in the named suites. They remain UNVERIFIED.

## Remaining limitations

- 1033 routes remain UNVERIFIED.
- Public callback/provider verification must not be considered full route authorization evidence beyond its documented public boundary.
- Some exact route implementations still need direct positive and cross-user/cross-property tests.
