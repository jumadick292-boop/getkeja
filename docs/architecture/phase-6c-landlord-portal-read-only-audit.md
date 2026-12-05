# Phase 6C - Landlord Portal Full-Fidelity Read-Only Audit

**Audit date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch:** `main`
**HEAD:** `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Read-only audit. No source or database changes.

## 1. Executive status

The Landlord experience is a large, partially implemented portal rather than a coherent, complete product. It has substantial Mobile routes and screens plus an extensive backend for properties, listings, inventory, visits, tenants, applications, proposals, issues, invoices and RMS-style financial workflows.

The Phase 6C authentication finding was later contradicted by direct source evidence and Phase 6B.2 reconciliation: `Mobile/lib/core/api/api_client.dart` and its test use real Bearer access-token headers. Tool-rendered `******` text was redaction, not a literal placeholder.

Confirmed backend findings include unscoped collection endpoints for listings, enquiries, proposals and invoices; these can expose or return cross-landlord records when called without a property filter. The dashboard repository is also unscoped when `propertyId` is omitted and would aggregate the whole database. The rental-payment endpoint derives invoice updates from client-supplied amount/status.

**Overall Landlord portal status: CONDITIONAL / BLOCKED**

## 2. Repository and preflight

### Identity

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`

### Initial preflight worktree snapshot

| Snapshot | Count |
|---|---:|
| Staged tracked files | 6 |
| Unstaged tracked files | 301 |
| Untracked files | 941 |

The staged view contains six entries, the unstaged view 301 tracked paths, and the untracked view 941 paths. These views are separate and must not be totaled. The report is a new untracked file, so the final untracked count is expected to increase by one.

No stage, unstaging, commit, reset, clean, stash or revert was performed.

### Existing architecture reports inspected

- `docs/architecture/flutter-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/phase-6b-1-tenant-portal-audit.md`
- `docs/architecture/house-seeker-enquiries-and-landlord-leads.md`
- `docs/architecture/phase-6b-3b-house-seeker-saved-search-integration-verification.md`

The House Seeker work is not reopened unless directly required by Landlord evidence. The direct dependency found here is shared authentication and conversation/application access.

## 3. Landlord route and screen inventory

### Mobile route inventory

The router in `Mobile/lib/app/router/app_router.dart` has 57 `/landlord` route matches.

| Route | Screen / purpose | Status |
|---|---|---|
| `/landlord` | Landlord dashboard | Implemented with live provider |
| `/landlord/properties` | Property list/filter | Implemented |
| `/landlord/properties/new` | Create property | Implemented, category-specific form |
| `/landlord/properties/:propertyId` | Property detail | Implemented |
| `/landlord/properties/:propertyId/edit` | Property edit sections | Implemented |
| `/landlord/properties/:propertyId/inventory` | Inventory overview | Implemented |
| `/landlord/properties/:propertyId/pricing` | Pricing | Implemented |
| `/landlord/properties/:propertyId/media` | Media management | Implemented |
| `/landlord/properties/:propertyId/documents` | Property documents | Implemented |
| `/landlord/properties/:propertyId/tenancies` | Property tenants/tenancies | Implemented |
| `/landlord/properties/:propertyId/tenancies/:tenancyId` | Tenancy detail | Implemented |
| `/landlord/properties/:propertyId/tenancies/:tenancyId/documents` | Tenancy documents | Routed to property documents page |
| `/landlord/maintenance` | Landlord maintenance list | Implemented |
| `/landlord/properties/:propertyId/maintenance` | Property maintenance list | Implemented |
| `/landlord/maintenance/:issueId` | Maintenance detail | Implemented |
| `/landlord/listings` | Listing list/filter | Implemented |
| `/landlord/listings/new` | Create listing | Implemented |
| `/landlord/listings/:listingId/edit` | Edit listing | Implemented |
| `/landlord/enquiries` | CRM enquiries | Implemented |
| `/landlord/enquiries/new` | Create enquiry | Implemented |
| `/landlord/proposals` | Rental proposals | Implemented |
| `/landlord/site-visits` | Visit inbox | Implemented |
| `/landlord/site-visits/:visitId` | Visit detail | Implemented |
| `/landlord/site-visits/:visitId/reschedule` | Reschedule route | **Placeholder / broken** |
| `/landlord/leasing-dashboard` | Leasing dashboard | Implemented |
| `/landlord/applications` | Application inbox | Implemented UI, navigation concern |
| `/landlord/applications/:applicationId` | Application review | Implemented |
| `/landlord/billing` | Billing dashboard | Implemented |
| `/landlord/billing/deposits` | Deposits dashboard | Implemented |
| `/landlord/billing/deposits/:depositId` | Deposit detail | Implemented |
| `/landlord/billing/schedules` | Rent schedules | Implemented |
| `/landlord/billing/schedules/new` | Create schedule | Implemented |
| `/landlord/billing/schedules/:scheduleId` | Schedule detail | Implemented |
| `/landlord/billing/invoices` | Invoice list | Implemented |
| `/landlord/billing/finance` | Finance dashboard | Implemented |
| `/landlord/billing/invoices/:invoiceId` | Invoice detail | Implemented |
| `/receipts`, `/receipts/:receiptId` | Receipts | Implemented/reconciliation feature |
| `/landlord/receipts/:propertyId` | Property receipts | Implemented |
| `/arrears`, `/landlord/arrears/:propertyId`, `/my-arrears` | Arrears and debt workflows | Implemented |
| `/landlord/billing/expenses` | Expenses dashboard | Implemented |
| `/landlord/billing/expenses/new` | Create expense | Implemented |
| `/landlord/billing/expenses/:id` | Expense detail | Implemented |
| `/landlord/financials` | Statements dashboard | Implemented |
| `/landlord/financials/period` | Statement period | Implemented |
| `/landlord/financials/history` | Statement history | Implemented |
| `/landlord/financials/:id` | Statement detail | Implemented |
| `/landlord/financials/:id/transactions` | Statement transactions | Implemented |
| `/landlord/utilities` | Utility dashboard | Implemented |
| `/landlord/utilities/new` | Create utility configuration | Implemented |
| `/landlord/utilities/:id/edit` | Edit utility configuration | Implemented |
| `/landlord/utilities/providers`, `/accounts`, `/tariffs`, `/meters`, `/groups`, `/meters/:meterId/readings` | Utility operations | Implemented UI routes |

Primary feature files:

- Property management: `Mobile/lib/features/property_management/`
- Tenancies: `Mobile/lib/features/tenancies/`
- Maintenance: `Mobile/lib/features/maintenance/`
- Rental applications: `Mobile/lib/features/rental_applications/`
- Billing/finance/statements: `Mobile/lib/features/billing/`, `Mobile/lib/features/reconciliation/`, `Mobile/lib/features/statements/`, `Mobile/lib/features/expenses/`, `Mobile/lib/features/arrears/`, `Mobile/lib/features/utilities/`

## 4. Capability matrix

| Area | Implemented | Partial / inconsistent | Missing or blocked |
|---|---|---|---|
| Onboarding and identity | Role routing, account/profile and verification infrastructure | Landlord not directly offered by registration; provider category onboarding can represent landlord/property manager | Individual vs business identity, verification activation and suspension UX not clearly wired into Landlord route |
| Dashboard | Property/listing/unit/occupancy metrics and navigation | Enquiries card is sourced from tenant count; no pending applications, upcoming visits or revenue cards | Upcoming visits and application queues not included in main metrics |
| Properties | Create, list, detail, edit, delete, inventory, pricing, media and documents | Status and category details broad, but no full visual/e2e proof | Completion consistency and duplicate-property controls remain unverified |
| Listings | Create, list/filter, edit and backend transitions | Publish/moderation backend exists; Mobile edit surface and transition actions need contract verification | No confirmed Mobile preview/archive/pause/resume workflow across every status |
| Applications | Inbox, detail, review, transitions, notes, approval/onboarding | Backend has ownership scope; Mobile navigation uses named Navigator route | No complete widget/runtime journey established |
| Proposals | List/action/message workflows | Backend actions exist | State transitions weakly guarded; no create/enquiry UI trace confirmed |
| Visits | List/detail/confirm/reschedule/cancel/complete/no-show/backend availability | Reschedule dedicated route is a placeholder | Potential duplicate/conflict handling depends on backend/runtime evidence |
| Tenants | Property tenancy/tenant pages and backend scoped listing | Tenant lifecycle and documents split across screens | Existing tenant onboarding in approvals is more complete than manual management |
| Maintenance | List/detail/update/assignment backend and Mobile | Assignment is caretaker-focused | Full operational history and SLA workflows not established |
| Financials | Billing schedules, invoices, deposits, arrears, receipts, statements, expenses and utilities UI | Some backends exist; payment reconciliation is broader than landlord collection | Payout provider completeness and live end-to-end financial journeys unverified |
| Messaging | Shared conversation/start-conversation flow | Landlord opens House Seeker conversation route | Landlord-native conversation inbox not clearly separated |
| Security/settings | Authentication, role routing, resource checks | Resource scoping inconsistent across collection endpoints | MFA/recovery/device/account deletion are shared account features, not Landlord-verified |

### End-to-end contract completeness by audit area

| Required area | Audit result |
|---|---|
| A - Onboarding and identity | Landlord/property-manager role routing exists. Registration only exposes House Seeker and Service Provider; provider onboarding includes landlord/property-manager categories and individual/organization modes. Individual vs organization activation, profile verification, suspension and restriction UX were not runtime-verified. |
| B - Dashboard | Source traced to `GET /api/v1/landlord/dashboard` and SQL counts. Metrics are properties, listings, units, tenants, visits and garbage. No pending applications, upcoming visits, revenue or payment summary. `totalTenants` is mislabeled Enquiries. |
| C - Property/listing management | Properties and listings have create/list/detail/edit and backend status/moderation coverage. Preview, archive, pause/resume and withdrawn UI behavior is partial or unverified. Classification, pricing, media and inventory validation exist; duplicate listing prevention and live publication journeys remain unverified. |
| D - Applications and tenants | Landlord application inbox/review and backend application lifecycle are implemented. Tenant and tenancy pages plus backend scoped lists are implemented. The application named-route path is inconsistent. |
| E - Enquiries, messaging and visits | Enquiry/visit backend and Mobile surfaces exist. Conversation ownership is shared with House Seeker/messaging infrastructure. The dedicated reschedule route is broken; reminder/notification runtime journeys are unverified. |
| F - Financial workflows | Billing, invoice, deposit, expense, statement, reconciliation, arrears and utility screens/routes are present. Live collection/provider/reconciliation/payout journeys are not established; payment recording is unsafe to client-supplied status/amount. |
| G - Property operations | Maintenance, caretaker assignment, documents, inspections and inventory exist at source level. Operational history and landlord/caretaker runtime journeys are only partially established. |
| H - Notifications and communication | Notification routes/service/outbox infrastructure is shared by the backend. There is no Landlord-specific end-to-end audit confirmation for recipient selection, opt-out, unread state, deep links, retry or email/SMS/push delivery. |
| I - Settings and security | Shared account profile/session/MFA/recovery/settings infrastructure exists. Landlord-specific resource authorization is source-traced, but account deletion, suspension, privacy/consent and device/MFA runtime behavior is not established. |
| Tests | Some unit/widget coverage | Backend integration tests database-backed | Runtime and live API journeys not established |

## 5. Backend and route surface

The Landlord router is mounted at `GET/POST/PATCH/DELETE /api/v1/landlord` in `server/src/app.ts`. It uses `requireAuth` for the entire router.

Major route groups:

- Listings, moderation and property inventory
- Properties and category-specific details
- Units and student rooms/beds
- Short-stay availability
- Property media and documents
- Site visits and availability
- Tenants
- Enquiries and conversations/messages
- Rental proposals
- Invoices, payments and rent ledger
- Maintenance/issues
- Rental agreements/documents/inspections
- Dashboard

The route file is `server/src/modules/landlord/landlord.routes.ts`.

## 6. End-to-end contract traces

### 6.1 Property create/list/detail/edit

Mobile:

- State: `PropertyNotifier`, `PropertyState`
- Repository: `PropertyRepository` / `PropertyRepositoryImpl`
- Datasource: `PropertyRemoteDataSource`
- HTTP: `POST /api/v1/landlord/properties`, `GET /api/v1/landlord/properties`, `GET/PATCH/DELETE /api/v1/landlord/properties/:propertyId`

Backend:

- Controller: create/get/list/update/delete property
- Zod: `createPropertySchema`, `updatePropertySchema`
- Service boundaries: direct controller/repository authorization helpers
- Repository/SQL: `properties`, `property_ownerships`
- Create is transactional and creates an individual active ownership for `createdBy`.
- List is scoped in SQL to active ownership, active assignment, unit access or organization membership.
- Detail/update/delete use property access helpers. Update/delete permit manager/agent listing-management access.
- Pagination: list limit/offset.

Evidence: `landlord.schema.ts:654`, `landlord.controller.ts:1528`, `landlord.repository.ts:1935`.

### 6.2 Listing create/list/edit/publish

Mobile:

- `ListingsPage`, `CreateListingPage`, `EditListingPage`
- `PropertyNotifier` -> `GetListings/CreateListing/UpdateListing` -> repository/datasource
- HTTP: `POST/GET/PATCH/DELETE /api/v1/landlord/listings`; publish/pause/resume/withdraw/archive; submit-review and moderation.

Backend:

- Zod enforces one inventory target (unit, room or bed), positive rent and nonnegative deposit.
- Create verifies property/listing management access and unit access, and verifies inventory belongs to the property.
- Update and publish verify listing inventory and publication rules.
- Publishing/moderation is row-locked and transactional.
- Moderation decisions require `property.moderate` permission for moderator actions.

Database:

- `property_listings`
- `listing_status_history`
- `listing_moderation_reviews`
- `units`, `student_rooms`, `student_beds`

Evidence: `landlord.schema.ts:49`, `landlord.repository.ts:50`, `landlord.repository.ts:330`, `169_listing_moderation.sql`.

**Confirmed defect:** `listListings` calls an owner-neutral repository query. It has no authenticated user or ownership predicate. `findListings` filters only optional property, unit, status, type, city, county and rent/furnished values.

**Confirmed defect:** `deleteListing` only calls basic `assertPropertyAccess`, which may include unit-access-only or other basic visibility. It does not use the stricter listing-management helper used for create/update/publish.

### 6.3 Dashboard

Mobile:

- `LandlordDashboardPage` calls `loadDashboardStats()`
- HTTP: `GET /api/v1/landlord/dashboard`

Backend:

- `getDashboardStats(propertyId?)`
- Counts properties, listings, units, tenancy, tenants, scheduled visits and garbage assignments
- If no `propertyId`, repository queries whole-table counts.

The Mobile dashboard does not supply `propertyId`, so metrics are not landlord-scoped.

The UI labels the `totalTenants` value as `Enquiries`. That metric comes from `tenants`, not enquiries.

### 6.4 Rental applications

Mobile:

- Inbox: `RentalApplicationsInboxPage`
- Review: `RentalApplicationReviewPage`
- Datasource: `RentalApplicationRemoteDataSource`
- HTTP: `GET /api/v1/rental-applications/applications`, `GET/:id`, `POST/:id/transition`, `/approve`, `/onboard`, `/notes`

Backend:

- Applicant ownership and manager scope checks in `getManagerScope`
- Managers are active owners or active `property_manager` / `letting_agent` assignments
- Inbox SQL is owner/assignment scoped
- Detail, transition and document access use manager scope
- Approval locks the unit, rejects occupied units and competing approved applications
- On approval, tenant onboarding is part of the workflow

Database:

- `rental_applications`
- `rental_application_history`
- `rental_application_notes`
- `rental_application_documents`
- `tenancies`, `tenancy_participants`, `tenants`, `units`

**Confirmed defect:** `_InboxTile` uses `Navigator.of(context).pushNamed('rental-application-review', ...)`. The application route is GoRouter-based, and no standard `onGenerateRoute` named-route bridge is established in the inspected source.

### 6.5 Rental proposals

Mobile:

- `LandlordProposalsPage`
- HTTP list: `GET /api/v1/landlord/rental-proposals`
- HTTP action: `POST /api/v1/landlord/rental-proposals/:proposalId/action`

Backend:

- `assertPropertyAccess(..., 'property.update')` on create/get/update/action
- Repository list has no authenticated-owner filter; only optional property/unit/applicant/status/type filters.
- Action is a switch over send/request_changes/accept/decline/withdraw/confirm, not clearly a validated lifecycle state machine.
- Proposal-to-conversation and notification hooks exist.

**Confirmed defect:** unauthenticated by role? It is authenticated, but any authenticated landlord can enumerate every proposal if no property filter is supplied.

### 6.6 Site visits

Mobile:

- Visit list/detail/reschedule pages
- Datasource calls `/api/v1/landlord/site-visits` and action endpoints

Backend:

- List is SQL-scoped by `hosted_by_user_id`/landlord logic and optional property/status.
- Detail requires property access.
- Confirm/decline/reschedule/cancel/complete/no-show use `requireSiteVisitAccess` plus route validation.
- Availability rules/exceptions are property-access guarded.

**Confirmed defect:** `/landlord/site-visits/:visitId/reschedule` builds `LandlordSiteVisitDetailPage(visitId: '')` with a comment saying the form is handled on the detail page. It does not preserve the actual `visitId`.

### 6.7 Enquiries, CRM and messaging

Mobile:

- `EnquiriesPage`, `CreateEnquiryPage`
- HTTP: `/api/v1/landlord/enquiries`, `/notes`
- Shared messaging is under `/api/v1/messaging` and `/api/v1/house-seeker`.

Backend:

- Enquiry mutations should be traced through property access in `getEnquiry` and note handlers.
- `listEnquiries` has no owner/property-ids scoping in the controller or repository. Optional property/listing/unit filters do not protect a caller who omits them.
- Conversation and message routes are protected and have separate ownership checks.

### 6.8 Tenants and tenancies

Mobile:

- `LandlordPropertyTenanciesPage`
- `TenancyDetailPage`
- Datasource calls `/api/v1/landlord/tenants` and tenancy modules

Backend:

- Tenant list explicitly derives accessible property IDs and filters repository results.
- Property/unit/tenancy filters each check access before query.
- Tenant create/update is guarded by property/tenancy access and active assignment rules.

This is one of the stronger resource-scoping implementations.

### 6.9 Maintenance

Mobile:

- Landlord maintenance list/detail
- Datasource: `/api/v1/landlord/issues`

Backend:

- Create/update/get enforce property access.
- List either checks supplied property/unit/tenancy or derives all property IDs and filters by access.
- Assignment is limited to active caretakers assigned to the property.
- Issue assignment history is recorded.

### 6.10 Financial workflows

Mobile routes and datasources cover:

- Billing schedules
- Invoices
- Deposits
- Finance
- Receipts/reconciliation
- Arrears
- Expenses
- Statements
- Utilities

Backend:

- Landlord module: `/invoices`, `/payments`, `/rent-ledger`
- Separate RMS routes: billing, reconciliation, expenses, statements, arrears and utilities

**Confirmed P0/P1 defect:** `recordPayment` accepts `amount`, `status`, provider and provider transaction details as caller-controlled values. It looks up the invoice, verifies property access, then creates a transaction and if `status === 'completed'` updates invoice paid/outstanding by `data.amount`. Amount and status are not server-derived from a provider callback or invoice reconciliation.

**Confirmed defect:** `listInvoices` does not apply authenticated owner/property scoping when no property filter is supplied.

**Confirmed defect:** list rent ledger only checks property access if propertyId is supplied. If called with tenant/tenancy filters, some downstream/authorization behavior exists, but no single consistent unscoped protection was established.

## 7. Database tables and migrations

Core references:

| Area | Tables | Migration references |
|---|---|---|
| Properties/ownership/assignments | `properties`, `property_ownerships`, `property_assignments`, `unit_access_assignments`, `organisations`, `organisation_members` | `039_create_properties_table.sql`, `040_create_property_ownerships_table.sql`, `041_create_property_assignments_table.sql`, `043_create_unit_access_assignments_table.sql` |
| Units | `units`, `student_rooms`, `student_beds` | `042_create_units_table.sql`, `082_add_units_building_column.sql`, `162_student_accommodation.sql`, `164_property_inventory.sql` |
| Listings | `property_listings`, `listing_status_history`, `listing_moderation_reviews` | `069_create_property_listings_table.sql`, `084_add_pricing_frequency_to_listings.sql`, `167_listing_inventory_scope.sql`, `169_listing_moderation.sql` |
| Tenancies | `tenancies`, `tenancy_participants`, `tenants` | `044_create_tenancies_table.sql`, `045_create_tenancy_participants_table.sql`, `070_create_tenants_table.sql`, `098_unique_active_tenant_per_unit.sql`, `099_tenant_unit_matches_tenancy_unit.sql` |
| Documents | `property_documents`, `property_document_access_log`, `lease_documents` | `046_create_property_documents_table.sql`, `080_create_lease_document_tables.sql` |
| Visits | `site_visits`, availability rules/exceptions | `047_create_site_visits_table.sql`, `087_create_site_visit_availability_and_links.sql`, `148_add_site_visit_assignment.sql` |
| Applications | `rental_applications`, history, notes, documents | `048_create_rental_applications_table.sql`, `095_conversation_rental_application_link.sql` |
| Communication | enquiries, conversations, messages | `075_create_enquiry_tables.sql`, `076_create_communication_tables.sql` |
| Proposals | `rental_proposals`, versions | `077_create_rental_proposal_tables.sql`, `097_add_rental_application_id_to_rental_proposals.sql` |
| Finance | invoices, payments, rent ledger, receipts/reconciliation | `078_create_financial_tables.sql`, `102_create_payment_receipts_and_callback_audit.sql`, `131_create_recurring_billing.sql`, `133_create_financial_ledger.sql`, `136_create_payment_reconciliation.sql` |
| Maintenance | issues, assignment/history | `079_create_maintenance_tables.sql`, `149_create_tenant_lifecycle_and_maintenance_history.sql` |
| Media | `property_media` | `147_create_property_media.sql` |
| Expenses/statements/arrears/utilities | RMS-specific tables | `137_create_arrears_debt_management.sql`, `139_create_property_expenses_accounting.sql`, `141_create_financial_statements.sql`, `143_create_utility_service_config.sql`, `144_create_utility_providers_tariffs_meters.sql`, `145_create_meter_readings_consumption.sql` |

## 8. Authorization and ownership findings

### Confirmed P0/P1 defects

1. **P0 - Mobile authentication bearer is invalid:** [api_client.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/core/api/api_client.dart) writes `******` instead of `Bearer <token>`. Its test explicitly expects that placeholder. The backend requires bearer access sessions.

2. **P0/P1 - Cross-landlord collection data:** unscoped list routes exist for listings, enquiries, proposals and invoices. Optional filters are not a tenant boundary.

3. **P1 - Global dashboard:** no `propertyId` means the dashboard repository counts every property/listing/unit/tenant/visit in the database.

4. **P0/P1 - Financial trust:** payment amount/status/provider state are accepted from the client and used to adjust invoice balance.

5. **P1 - Listing deletion weak scope:** delete listing uses basic property access rather than listing-management access.

### Confirmed safer boundaries

- Properties list is SQL-scoped to ownership, assignment, unit access or organization membership.
- Rental application inbox/detail/transition is owner/manager scoped.
- Tenant list derives accessible property IDs and rejects inaccessible supplied IDs.
- Issue list derives accessible property IDs.
- Site-visit detail and availability require property access; transitions use dedicated access/permission middleware.
- Listing create/update/publish require owner or active manager/letting-agent delegation.
- Listing inventory references are checked for same-property membership.
- Property media requires `property.update` plus property access.

### Suspected risks / missing evidence

- Proposal and invoice list scoping should be fixed at the repository boundary, not only UI filter state.
- The `recordPayment` endpoint may be a manual-recording workflow, but it still needs invoice-derived status/amount or provider callback reconciliation.
- Listing status actions need an explicit UI-to-route matrix and runtime tests.
- Conversations/notifications need deeper cross-party recipient testing.

## 9. Workflow and state-transition findings

- Properties: draft/published/archived-style statuses exist, but UI archive and preview actions are not established.
- Listings: draft -> pending_review -> published/rejected/paused/withdrawn/archived transitions are represented in backend/schema.
- Moderation approval/rejection is row-locked and audit-persisted atomically.
- Rental applications: lifecycle module and database history are implemented; approval has unit availability and competing approval checks.
- Rental proposals: action switch exists; no complete confirmed Mobile-to-backend state table was established.
- Site visits: confirm/decline/reschedule/cancel/complete/no-show endpoints exist. Dedicated reschedule route is broken.
- Maintenance: status updates exist but UI/route coverage for all lifecycle states is partial.
- Payments: manual record status can modify paid/outstanding balances.

## 10. UX and navigation findings

1. The reschedule route passes an empty visit ID.
2. Application inbox uses `Navigator.pushNamed` for a GoRouter route.
3. Dashboard `Enquiries` card is actually `totalTenants`.
4. Dashboard no stale-data timestamp and no explicit empty data card semantics.
5. Several pages contain English-only labels; only some listing/status surfaces use generated l10n.
6. No landlord onboarding route is directly offered during registration; registration exposes only House Seeker and Service Provider.
7. Provider onboarding exposes `landlord` and `property_manager` categories, but category-profile activation does not clearly grant authoritative Landlord roles.
8. Loading/error/empty states vary by page; some use skeletons/notices, while others use plain text.
9. Deep-link correctness for application and reschedule routes is unverified.
10. Mobile API interceptor failure prevents meaningful runtime verification of all protected portals.

## 11. Onboarding and account findings

Landlord role routing recognizes `landlord` and `property_manager`. Provider onboarding includes Landlord and Property Manager categories and individual/organization modes, but registration itself does not present them as account types.

Profile verification, organization membership and suspension behavior exist elsewhere in account/provider infrastructure, but no end-to-end Landlord-specific activation/approval journey was established.

### Notifications and communication

- In-app, email/SMS/push delivery infrastructure is present through the shared auth notification service/outbox and job workers.
- Landlord pages use shared notifications only indirectly; no Landlord-specific notification read/unread state, deep-link destination or preference opt-out contract was fully traced.
- Proposal, application and maintenance events are candidates for notification dispatch, but recipient correctness and runtime delivery are unverified.
- Retry and delivery attempt tables/workers exist in source, but no runtime delivery or failure-recovery journey was executed.

### Settings and security

- Profile and account settings are separate shared account surfaces from the Landlord role dashboard.
- Session/device/MFA/password/recovery routes exist outside the Landlord module and were not re-audited as House Seeker functionality.
- Resource-level checks for Landlord properties, listings, applications, tenants and visits exist but are inconsistent across collection endpoints.
- Account deletion, privacy/consent, suspension and restriction behavior lack confirmed Landlord-specific runtime evidence.
- Private property documents and media require source-level access checks, but signed/private URL handling and cross-landlord download behavior are not runtime-established.

## 12. Test coverage

### Executed

| Command | Result |
|---|---|
| `flutter test test/features/authentication/role_routing_test.dart` | **27 tests passed** |
| `npx vitest run src/modules/landlord/property-media.validation.test.ts` | **Failed before test execution**: Vitest config requires `TEST_REDIS_URL`; test Redis isolation was not configured |

The role-routing test passed after a 120-second startup wait and established 27/27 passing role-routing assertions.

### Existing tests inspected, not run

- `server/src/modules/landlord/landlord.test.ts`
- `server/src/modules/landlord/landlord-r2-integration.test.ts`
- `server/src/modules/landlord/task-16-3-listing-scope.test.ts`
- `server/src/modules/landlord/task-16-6-pricing-listing.test.ts`
- `server/src/modules/landlord/task-16-11-moderation.test.ts`
- `server/src/modules/landlord/task-16-13-bulk.test.ts`
- `Mobile/test/features/property_management/landlord_proposals_page_test.dart`
- `Mobile/test/features/property_management/inventory_test.dart`
- `Mobile/test/features/property_management/pricing_test.dart`
- `Mobile/test/features/rental_applications/rental_application_test.dart`
- `Mobile/test/features/billing/billing_navigation_test.dart`
- `Mobile/test/features/maintenance/maintenance_mobile_completion_test.dart`

The backend Landlord integration tests mutate PostgreSQL and create users/identities/properties/listings. They were not run because no isolated shared test database guard was established.

No database migrations, seeds or database-backed tests were run. No live API journey or emulator evidence was established.

## 13. Confirmed defects, risks and priorities

### P0

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C-P0-01 | CONTRADICTED | The prior bearer-placeholder finding was not present in actual source; it was tooling redaction | `api_client.dart:33-38`, `api_client_test.dart`, Phase 6B.2 reconciliation |
| 6C-P0-02 | P0 | Manual payment amount/status can alter invoice balance | `landlord.controller.ts:2863-2908` |
| 6C-P0-03 | P0 | Listing/enquiry/proposal/invoice collection can cross landlord scopes | `landlord.controller.ts` list handlers and repository queries |

### P1

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C-P1-01 | P1 | Dashboard aggregates all records with no landlord/property scope | `landlord.repository.ts:1829` |
| 6C-P1-02 | P1 | Listing deletion scope is weaker than create/update/publish | `landlord.controller.ts:292` |
| 6C-P1-03 | P1 | Reschedule route uses empty visit ID | `app_router.dart:1307` |
| 6C-P1-04 | P1 | Application detail navigation uses a named Navigator route instead of confirmed GoRouter navigation | `application_review_page.dart` uses GoRouter for next surface; inbox uses `Navigator.pushNamed` |
| 6C-P1-05 | P1 | Proposal actions are switch-based and lack a complete UI/DB lifecycle matrix | `landlord.controller.ts:2752` |
| 6C-P1-06 | P1 | No direct Landlord account onboarding in registration | `register_page.dart:19-22` |

### P2

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C-P2-01 | P2 | Dashboard calls tenant count “Enquiries” | `landlord_dashboard_page.dart` |
| 6C-P2-02 | P2 | Listing UI archive/pause/resume/preview matrix not fully established | route backend vs Mobile edit/list files |
| 6C-P2-03 | P2 | Main dashboard lacks pending applications, upcoming visits and financial summaries | dashboard source |
| 6C-P2-04 | P2 | Localization, navigation consistency and loading/error variants vary across Landlord screens | Landlord pages |

### P3

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| 6C-P3-01 | P3 | English-only labels exist across several Landlord screens | page source |
| 6C-P3-02 | P3 | Refresh and stale-data behavior is inconsistent | page state implementations |

## 14. Unverified assumptions and runtime gaps

- No live authenticated Mobile journey established.
- No emulator, browser screenshot or TalkBack/keyboard evidence.
- Backend role and permission assignments in this worktree were not runtime-verified.
- Listing moderation UI actions and moderation queue destination were not end-to-end verified.
- Deposit/refund, payout and provider callback end-to-end behavior was not established.
- The exact status of utilities, statements and expense endpoints in live deployment is unknown.
- Notification delivery, retry, opt-out and deep-link behavior were source-inspected but not runtime-tested.
- Shared database-backed tests require isolated PostgreSQL/Redis and were not run.

## 15. Prioritized remediation roadmap

1. Fix Mobile bearer-token transport, refresh retries and add exact-header tests.
2. Add authenticated owner/scope predicates to landlord listings, enquiries, proposals and invoices.
3. Derive payment amounts/status from invoice/provider reconciliation, not client completion fields; add idempotency and callback audit enforcement.
4. Scope dashboard aggregates and all optional property filters to the authenticated Landlord/assignment scope.
5. Strengthen listing delete scope and proposal state transitions.
6. Replace placeholder reschedule route and verify application GoRouter navigation.
7. Add direct Landlord and Property Manager registration/onboarding activation.
8. Complete the dashboard metrics for applications, visits and financial summaries only after source contracts are verified.
9. Add isolated Landlord integration tests for cross-landlord access, status transitions, payments and media.
10. Complete localization, stale/loading/error and accessibility passes after core safety defects are corrected.

## 16. Final worktree comparison and preservation evidence

Pre-audit snapshot:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged: 6
- Unstaged: 301
- Untracked: 941

Post-report actual snapshot:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8` unchanged
- Staged: 6 unchanged
- Unstaged: 301 unchanged
- Untracked: 942
- Added report path: `docs/architecture/phase-6c-landlord-portal-read-only-audit.md`

No staged or unstaged source file was changed during this audit. The existing dirty worktree was preserved in full.
