# Task 15.1 — Get Keja Property Categories, Classification & Listing Architecture

**Date:** 2026-11-28
**Status:** COMPLETE
**Migration:** `159_property_classification.sql` (applied)

## Objective

Introduce a comprehensive, extensible property classification system shared across
all property markets (residential, commercial, student, short-stay, land). Four
distinct concepts — listing intent, market category, property type, intended
audience — are modelled explicitly and never collapsed. The backend is the
authoritative source; Flutter consumes the taxonomy and enforces the same rules
client-side. Legacy listings remain discoverable and editable.

## Design

### Four orthogonal concepts

| Concept | Enum | Values |
|---|---|---|
| Listing intent | `listing_intent` | `rent`, `sale`, `short_stay` |
| Market category | `property_market_category` | `residential`, `commercial`, `student`, `short_stay`, `land` |
| Property type | `property_type_key` (varchar 80) | 48 keys, each mapped to exactly one category |
| Intended audience | `property_audience` | `general`, `students`, `professionals`, `families`, `tourists` |

Audience is orthogonal to physical type (e.g. a studio can target students).

### Validation rules (enforced server-side + client-side)

- `bedsitter` → residential only
- `warehouse` → commercial only
- `agricultural_land` → land only
- `short_stay` intent requires `short_stay` category
- `sale` + `short_stay` is invalid
- `property_type_key.category` must equal `market_category`

### Legacy compatibility

Legacy rows keep `market_category = NULL` and their original `property_type`
value unchanged. `mapLegacyPropertyType` maps old free-text types to canonical
keys where possible (`apartment`→`one_bedroom_apartment`,
`house`→`detached_house`, `commercial`→`commercial_building`,
`land`→`residential_plot`, `hostel`→`student_hostel`); `mixed_use`/`other` map
to `null` and remain unclassified. All legacy listings stay discoverable and
editable.

## Backend changes

| File | Change |
|---|---|
| `server/src/db/migrations/159_property_classification.sql` | Additive enums + nullable columns (`listing_intent` default `rent`, `market_category`, `property_type_key`, `intended_audience` default `general`). No destructive changes. |
| `server/src/modules/property/classification.ts` | Central taxonomy (`LISTING_INTENTS`, `MARKET_CATEGORIES`, `PROPERTY_TYPES`, `AUDIENCES`), `validateClassification`, `typesForCategory`, `mapLegacyPropertyType`. |
| `server/src/modules/landlord/landlord.schema.ts` | `createPropertySchema` / `updatePropertySchema` extended with classification fields + `superRefine` validation. |
| `server/src/modules/landlord/landlord.repository.ts` | `createProperty`, `updateProperty`, `findPropertyById`, `listProperties` persist + return new columns. |
| `server/src/modules/landlord/landlord.controller.ts` | `createProperty` / `updateProperty` pass classification through. |
| `server/src/modules/listings/listings.controller.ts` | `classification` handler returns authoritative taxonomy. |
| `server/src/modules/listings/listings.routes.ts` | `GET /api/v1/listings/classification` (requireAuth). |

### Endpoint

```
GET /api/v1/listings/classification
→ { listingIntents, marketCategories, propertyTypes, audiences }
```

## Flutter changes

| File | Change |
|---|---|
| `data/datasources/property_remote_datasource.dart` | `getClassification()` + `createProperty` classification params. |
| `presentation/state/classification_state.dart` | Models + `classificationProvider` (FutureProvider). |
| `presentation/widgets/property_classification_selector.dart` | Reusable selector (intent → category → type → audience), dynamic type filtering, audience only for student category. |
| `data/repositories/property_repository_impl.dart` | `getClassification()` + `remoteDataSource` getter + createProperty params. |
| `domain/repositories/property_repository.dart` | `getClassification()` on interface + createProperty params. |
| `domain/usecases/create_property.dart` | Threaded classification params. |
| `presentation/state/property_state.dart` | Notifier `createProperty` threaded. |
| `presentation/pages/create_property_page.dart` | Classification selector integrated; review step shows intent/category/type/audience. |

## Tests

### Backend — `task-15-1-classification.test.ts` (12 tests)

- Taxonomy shape (intents, categories, types, audiences counts).
- `typesForCategory` filters correctly per category.
- `validateClassification` accepts valid combos, rejects invalid (bedsitter+commercial, sale+short_stay, type/category mismatch).
- `mapLegacyPropertyType` mappings.
- Property creation persists classification columns.
- Property update changes classification.
- Listings endpoint returns taxonomy.

### Backend regression

```
npx vitest run src/modules/landlord src/modules/listings src/modules/house-seeker src/modules/agent src/modules/property
→ 236 passed (8 files)
```

### Flutter — `property_classification_test.dart` (6 tests)

- Provider parses categories/types/intents/audiences from backend.
- `typesForCategory` filters correctly.
- Widget renders header + 3 dropdowns.
- Type dropdown disabled until category selected.
- Audience field hidden for non-student, shown for student.
- `PropertyClassification.isValid` requires intent+category+type.

### Flutter regression

```
flutter test test/features/property_management/ test/features/moving/
→ 29 passed
```

### Static analysis

- `flutter analyze lib/features/property_management` → no errors (info/lint only).
- `tsc --noEmit` → no errors in Task 15.1 files (pre-existing RMS/tenant errors remain, unrelated).

## Verdict

Task 15.1 is complete. The classification system is authoritative on the
backend, consumed by Flutter, enforced on both sides, and fully backward
compatible with legacy listings. No existing functionality was removed. No
commits were made.