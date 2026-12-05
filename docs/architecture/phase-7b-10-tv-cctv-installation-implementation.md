# Phase 7B.10 — TV / CCTV and Technical Installation Services

**Mode:** Full category implementation using existing shared platform infrastructure  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Before implementation:
  - Staged paths: 6
  - Unstaged paths: 373
  - Untracked paths: 969
- Final:
  - Staged paths: 6
  - Unstaged paths: 375
  - Untracked paths: 972
- Existing work was preserved.
- No reset, clean, stash, revert, stage, unstage, commit or push was performed.
- Migrations and tests ran only against disposable PostgreSQL/Redis services.

## 2. Catalogue and domain design

The implementation adds a dedicated `technical_installation` service domain.

### Categories

| Category ID | Display name | Domain |
|---|---|---|
| `tv_installation` | TV Installation & Mounting | `technical_installation` |
| `cctv_installation` | CCTV & Security Camera Installation | `technical_installation` |

### Provider identity

- `technical_installation_service_provider`

This one provider category is shared by both TV and CCTV offerings. A future provider can publish both category offerings.

### TV capabilities

- `tech_tv_wall_mount`
- `tech_tv_stand`
- `tech_tv_cable`

### CCTV capabilities

- `tech_cctv_indoor`
- `tech_cctv_outdoor`
- `tech_cctv_wired`
- `tech_cctv_wireless`
- `tech_cctv_testing`

## 3. Database changes

Migration `186_tv_cctv_technical_installation.sql` adds the enum values:

- `technical_installation`
- `technical_installation_service_provider`

Migration `187_tv_cctv_catalogue.sql` seeds:

- Both service categories
- Eight service capabilities

The enum and seed changes are separate because PostgreSQL enum values cannot be used in the same transaction that creates seeded category rows.

## 4. Backend implementation

### Provider catalogue

Added technical-installation domain support to:

- Provider service domain types
- Zod offering/catalogue schemas
- Eligible catalogue resolution
- Provider discovery
- Profile category schema and repository
- Provider category types and authorization context

### Strict request schemas

Added:

- `tvInstallationDetailsSchema`
- `cctvInstallationDetailsSchema`

TV fields include:

- TV quantity
- Screen sizes
- Installation type
- Wall/surface type
- Bracket availability
- Cable concealment
- Power/signal requirements
- Preferred date

CCTV fields include:

- Property use
- Camera quantity
- Indoor/outdoor requirement
- Wired/wireless/mixed preference
- Existing equipment
- Coverage areas
- Recorder/storage
- Power/network availability
- Preferred date

Both schemas are mapped into `detailsSchemaForCategory`.

### Installation reuse

Both categories use the existing `installation-operations` module:

- Accepted quotation creates exactly one installation job
- Assessment and work plans
- Equipment/material records
- Testing and commissioning records
- Staff assignment
- Scheduling
- Completion and handover
- Customer confirm/reject
- Invalid lifecycle transitions rejected

The request job creation also projects canonical saved-location address data.

## 5. Flutter implementation

Updated provider surfaces:

- Provider onboarding
- Provider discovery
- Provider services
- Provider dashboard

TV/CCTV provider capability selection is available when creating a technical-installation offering.

Updated marketplace request form:

- TV category form
- CCTV category form
- Saved-location reuse
- Category-specific fields
- Strict submitted details

Existing installation customer/provider screens remain the operational UI.

## 6. Security

Existing installation authorization remains active:

- Customer ownership
- Provider profile ownership
- Organization context
- Active staff assignment and permissions
- Cross-provider isolation
- Saved-location ownership
- Pending-only decisions
- Private attachment references
- Exactly-one accepted-quotation job creation

No camera feed, recording storage or surveillance feature was added.

## 7. Test and validation results

### Isolated migrations

Disposable PostgreSQL and Redis:

- PostgreSQL: `127.0.0.1:55432`
- Redis: `127.0.0.1:6389`
- Migrations `186_tv_cctv_technical_installation` and `187_tv_cctv_catalogue` applied successfully

### Backend

Command:

```bash
cd server
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_ISOLATED=true
TEST_REDIS_URL='redis://127.0.0.1:6389/0'
TEST_REDIS_ISOLATED=true
npm test -- src/modules/installation-operations/installation-operations.test.ts src/modules/profile/profile.schema.test.ts
```

Result:

- 2 test files passed
- 21 tests passed
- 0 failed

Coverage includes:

- TV/CCTV strict category request details
- Exactly-one accepted-quotation job creation
- Cross-provider and cross-customer isolation
- Lifecycle transitions
- Profile category support
- Pending-only customer decisions
- Saved-location ownership

### Flutter

Command:

```bash
cd Mobile
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/provider/provider_onboarding_test.dart \
  test/features/finishing_operations/finishing_operations_test.dart \
  test/features/installation_operations/installation_operations_test.dart
```

Result:

- 15 tests passed
- 0 failed

Coverage includes:

- Technical provider onboarding
- Existing installation operations
- Existing provider and Finishing/UI regressions

### Analyzer

Changed-file Flutter analysis completed with:

- 0 errors
- 0 warnings
- 54 info-level findings

### Backend typecheck

The backend typecheck remains blocked by existing unrelated Redis/auth/landlord/RMS/tenant errors.

No touched TV/CCTV or installation source error appeared.

### Diff check

`git diff --check`: passed.

## 8. Cleanup

- Disposable PostgreSQL and Redis containers, volume and network removed.
- No shared/development database was used.

## 9. Remaining dependencies

- External mounting bracket and hardware supplier integration is not included.
- CCTV feed viewing, remote surveillance and video storage are not implemented.
- Manufacturer-specific camera configuration is not included.
- No payment, subscription or hardware-retail integration was added.

## 10. Final completion assessment

**Phase 7B.10 — TV / CCTV and Technical Installation Services: COMPLETE AND CLOSED.**

Both categories now have formal catalogue entries, provider profile support, strict request schemas, offering/capability support and shared installation-job behavior.
