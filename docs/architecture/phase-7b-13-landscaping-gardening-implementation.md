# Phase 7B.13 - Landscaping and Gardening Implementation

## Status

**Phase 7B.13 - Landscaping and Gardening Provider and Customer Workflow: COMPLETE AND CLOSED.**

This phase implemented the two remaining active Landscaping-related categories:

- `landscaping_general` - Landscaping
- `gardening` - Gardening

Existing `landscaping` domain infrastructure and the `landscaping_mow` capability are reused.

## Repository preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- Starting HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Pre-edit worktree:
  - 12 staged paths
  - 382 unstaged paths
  - 419 untracked paths
- Existing dirty work was preserved.
- No reset, clean, stash, revert, stage, unstage, commit or push was performed.

## Existing contracts reused

- Categories:
  - `landscaping_general`
  - `gardening`
- Domain:
  - `landscaping`
- Capability:
  - `landscaping_mow`
- Provider identity reused:
  - `cleaning_service_provider`
- Operational lifecycle reused:
  - Cleaning & Property Care `cleaning_jobs`
- Shared infrastructure reused:
  - Marketplace request and quotation flow
  - Provider catalogue offerings and pricing
  - Provider discovery
  - Shared scheduling
  - Staff assignment
  - Evidence and attachments
  - Completion confirmation

No migration or new provider identity was required.

## Backend implementation

### Provider catalogue

Approved `cleaning_service_provider` profiles now resolve both:

- `cleaning`
- `landscaping`

The following files implement the mapping:

- `server/src/modules/provider/provider-catalogue.service.ts`
- `server/src/modules/location/provider-discovery.repository.ts`
- `server/src/modules/provider/provider.repository.ts`

Both coordinate-based discovery and text-based discovery map Cleaning providers to active Cleaning and Landscaping offerings.

### Offering publication

Cleaning providers can now publish:

- `landscaping_general`
- `gardening`

using the existing provider service offering, capability and pricing contracts.

Only `landscaping_mow` is used; no new capability IDs were invented.

### Strict customer request schema

The existing `landscapingDetailsSchema` remains strict and was extended with:

- `requestedTasks`
- `hazardsOrSpecialRequirements`

Existing fields include:

- `workType`
- `areaSize`
- `vegetation`
- `frequency`
- `siteConditions`
- `preferredDate`
- `accessInstructions`
- `notes`
- `photos`

Unknown and malformed fields continue to be rejected.

## Flutter implementation

The marketplace request form now detects:

- `landscaping_general`
- `gardening`

It collects:

- Work type
- Approximate area or size
- Vegetation/lawn/garden condition
- Requested tasks
- Frequency
- Site conditions and access restrictions
- Hazards or special requirements
- Preferred appointment date
- Additional notes
- Saved service location

Provider discovery now labels Cleaning providers as `Cleaning / Landscaping`.

Provider dashboard routing remains on the shared Cleaning operations workflow and is labeled `Cleaning / Landscaping operations`.

Provider service configuration now exposes the `landscaping_mow` capability for Landscaping/Gardening offerings.

## Lifecycle

Landscaping and Gardening now follow:

1. Customer request submission.
2. Provider discovery and active offering eligibility.
3. Marketplace quotation.
4. Pending-only customer acceptance.
5. Exactly-one accepted-quotation Cleaning job.
6. Assessment and scheduling.
7. Staff assignment.
8. Work execution and progress.
9. Materials, amendments or scope decisions when supported.
10. Evidence and attachments.
11. Completion and customer confirmation or problem reporting.

The accepted-quotation job is stored in `cleaning_jobs` and reuses `cleaning_operation_status`.

## Authorization and integrity

- Reuses approved `cleaning_service_provider` profile approval.
- Landscaping offerings require a valid `landscaping` category and domain.
- `landscaping_mow` is validated against the Landscaping capability set.
- Discovery requires approved profiles and active provider service areas.
- Discovery only gates providers with active or valid unavailable offerings in Cleaning/Landscaping domains.
- Customer saved locations remain ownership-checked.
- Accepted quotation job creation remains exactly-once and idempotent.
- Shared Cleaning job authorization continues to enforce customer/provider ownership and organization/staff boundaries.

## Tests

### Added focused regressions

- Provider catalogue:
  - Cleaning provider publishes active Landscaping/Gardening offering.
  - Landscaping capability and pricing are returned.
  - Text-based discovery finds the provider.
- Discovery repository:
  - Cleaning providers map to both `cleaning` and `landscaping` domains.
- Cleaning operations:
  - Landscaping accepted quotation creates exactly one shared visit job.
  - Repeated job creation returns the existing job.
- Marketplace Flutter:
  - Landscaping and Gardening categories are displayed.

### Validation results

- Disposable PostgreSQL: 186 migrations applied successfully.
- Exact backend Landscaping regressions: 3 test files passed, 3 tests passed.
- Marketplace/provider Flutter suites: 15 tests passed.
- Changed-file Flutter analysis: 28 existing info-level lints/deprecation notices, 0 errors, 0 warnings introduced as implementation failures.
- `git diff --check`: passed.

The broader provider catalogue run also had one unrelated existing permission-cache failure:

- `19. permission-cache invalidation on role change is honoured`
- It received 201 where the test expected 403.

The Landscaping provider-catalogue test passes independently.

## External dependencies

- Real Google/Maps coordinate discovery remains external infrastructure.
- Provider verification and capability qualification remain approval/operational decisions.
- No new farming, irrigation, chemical, surveillance or equipment integrations were introduced.

## Cleanup

- Disposable PostgreSQL and Redis containers were removed after validation.
- No shared/development database or Redis service was used for new database-backed tests.

## Final repository state

Final worktree counts:

- 12 staged paths
- 383 unstaged paths
- 420 untracked paths
- 805 changed paths

No existing change was reset, reverted, cleaned or discarded.

**Phase 7B.13 - Landscaping and Gardening Provider and Customer Workflow: COMPLETE AND CLOSED.**
