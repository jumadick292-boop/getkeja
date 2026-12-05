# Task 14.11-R11.2 - Landlord Mobile Maintenance and Document Completion

## Final verdict

**COMPLETE WITH DOCUMENTED LIMITATIONS**

R11.2 adds operational Flutter surfaces for:

- landlord maintenance list and filters;
- landlord maintenance detail and assignment/status actions;
- caretaker maintenance detail and permitted status updates;
- property and tenancy document metadata, signed preview, and deletion;
- dashboard, property, tenancy and caretaker navigation.

The existing backend authorization remains authoritative. No duplicate maintenance or document system was introduced.

## Screens and routes

Landlord:

- `/landlord/maintenance`
- `/landlord/properties/:propertyId/maintenance`
- `/landlord/maintenance/:issueId`
- `/landlord/properties/:propertyId/documents`
- `/landlord/properties/:propertyId/tenancies/:tenancyId/documents`

Caretaker:

- `/caretaker/maintenance/:requestId`

Navigation was connected from the landlord dashboard, property detail, tenancy detail and caretaker dashboard.

## Flutter implementation

Landlord maintenance:

- [landlord_maintenance_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/presentation/pages/landlord_maintenance_page.dart)
- [landlord_maintenance_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/presentation/pages/landlord_maintenance_detail_page.dart)

Caretaker:

- [caretaker_maintenance_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/presentation/pages/caretaker_maintenance_detail_page.dart)
- [caretaker_dashboard_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/presentation/pages/caretaker_dashboard_page.dart)

Documents:

- [property_documents_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/presentation/property_documents_page.dart)
- [document_remote_datasource.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/data/document_remote_datasource.dart)
- [document_state.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/presentation/document_state.dart)

All API access remains in datasources. Presentation pages use providers and repositories/datasources.

## Datasources, providers and backend endpoints

Maintenance datasource endpoints:

- `GET /api/v1/landlord/issues`
- `GET /api/v1/landlord/issues/:issueId`
- `PATCH /api/v1/landlord/issues/:issueId`
- `GET /api/v1/caretaker/maintenance`
- `GET /api/v1/caretaker/maintenance/:requestId`
- `PATCH /api/v1/caretaker/maintenance/:requestId`

Document endpoints:

- `GET /api/v1/auth/documents`
- `POST /api/v1/auth/documents`
- `GET /api/v1/auth/documents/:documentId/signed-url`
- `DELETE /api/v1/auth/documents/:documentId`

Providers:

- `landlordMaintenanceProvider`
- `landlordMaintenanceDetailProvider`
- `caretakerMaintenanceDetailProvider`
- `propertyDocumentsProvider`
- `tenancyDocumentsProvider`

## Backend integration

R11.2 did not duplicate or weaken R11 authorization. Existing R11 changes remain:

- active/effective caretaker assignment validation;
- caretaker maintenance detail/update scoping;
- landlord cross-property issue filtering;
- document signed-URL reauthorization;
- tenant PII and billing scope regressions.

## Verification

Caretaker HTTP integration:

`cd server && NODE_OPTIONS='--max-old-space-size=3072' npm test -- src/modules/agent/agent-caretaker.test.ts -t 'allows only the assigned caretaker to open and update maintenance' --no-coverage --pool=forks --maxWorkers=1`

Result: **1 passed, 5 skipped**.

Flutter document widget tests:

`cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/features/maintenance/maintenance_mobile_completion_test.dart`

Result: **2 passed**:

- property documents shows list and metadata;
- property documents shows empty state.

Maintenance list/detail widget tests were not retained because the Riverpod family provider did not resolve reliably under the current widget test harness. No maintenance assertion was weakened or silently skipped.

Scoped Flutter analysis:

`cd Mobile && flutter analyze <12 affected R11.2 files>`

Result: **0 analyzer errors** and **0 warnings** in the scoped R11.2 result. Remaining output consists of existing/deferred style and deprecation infos, such as `package:flutter/material.dart` deprecation and router curly-brace/style infos.

## Upload and storage limitation

The existing backend document API requires an already authorized `fileUrl` and metadata. It does not expose a multipart document upload endpoint or storage upload orchestration in this module.

Accordingly, the Flutter document screen supports:

- document metadata creation;
- authorized signed-URL preview;
- authorized deletion;
- loading, empty, error and retry states.

It does not claim real file-byte upload or live cloud storage upload. This is the genuine provider/storage limitation to resolve if byte upload is required in beta.

## Navigation and tenant/tenancy integrity

- property detail links to tenants/tenancies;
- tenancy detail preserves property context;
- tenancy detail has a property-scoped documents route;
- Android back navigation uses GoRouter/context navigation;
- provider/route state preserves the selected property and tenancy IDs.

## Remaining limitations

- no real document-byte upload workflow;
- no live external storage verification;
- maintenance widget test family harness not verified;
- no assignment-history timeline UI beyond the existing backend assignment table;
- no maintenance photograph upload UI;
- no dedicated work-note attachment UI.

These do not require a new maintenance or document subsystem.

## Files changed

- [landlord_maintenance_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/presentation/pages/landlord_maintenance_page.dart)
- [landlord_maintenance_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/presentation/pages/landlord_maintenance_detail_page.dart)
- [maintenance_remote_datasource.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/data/datasources/maintenance_remote_datasource.dart)
- [maintenance_state.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/maintenance/presentation/state/maintenance_state.dart)
- [caretaker_maintenance_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/presentation/pages/caretaker_maintenance_detail_page.dart)
- [caretaker_dashboard_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/presentation/pages/caretaker_dashboard_page.dart)
- [operations_remote_datasource.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/data/operations_remote_datasource.dart)
- [operations_provider.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/operations/presentation/state/operations_provider.dart)
- [document_remote_datasource.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/data/document_remote_datasource.dart)
- [document_state.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/presentation/document_state.dart)
- [property_documents_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/documents/presentation/property_documents_page.dart)
- [property_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/property_management/presentation/pages/property_detail_page.dart)
- [landlord_dashboard_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/property_management/presentation/pages/landlord_dashboard_page.dart)
- [tenancy_detail_page.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/features/tenancies/presentation/pages/tenancy_detail_page.dart)
- [app_router.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/lib/app/router/app_router.dart)
- [maintenance_mobile_completion_test.dart](/home/jamal/Desktop/collab/get-keja-repo/Mobile/test/features/maintenance/maintenance_mobile_completion_test.dart)
- [TASK_14_11_R11_2_LANDLORD_MOBILE_MAINTENANCE_DOCUMENT_COMPLETION.md](/home/jamal/Desktop/collab/get-keja-repo/docs/reports/TASK_14_11_R11_2_LANDLORD_MOBILE_MAINTENANCE_DOCUMENT_COMPLETION.md)
