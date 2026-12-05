# Web Moderator Workspace Investigation (Phase 1)

## 1. Existing Web Architecture
- Web app: `Client/` — Next.js 16.4.6 (App Router), React 19, TypeScript, Tailwind v4, shadcn/Base UI.
- Location: `/home/jamal/Desktop/collab/get-keja-repo/Client`.
- Entry: `src/app/layout.tsx`, `src/app/page.tsx`. Route groups `(public)`, `(auth)`, `(portal)` exist as empty `.gitkeep` directories; no implemented routes beyond landing page.
- No API client, auth/session handling, layouts, navigation, or admin UI implemented in web app yet. Only shared UI primitive: `src/components/ui/button.tsx`.
- Tests: Vitest (`vitest.config.ts`), `button.test.tsx` only.

## 2. Existing Admin Workspace Structure (Web)
- None implemented in web. `src/app/(portal)/admin/.gitkeep` only. No admin routes/pages/components.

## 3. Existing Authentication and Authorization Flow (Backend)
- Backend: `server/` (Express/TS). Auth via Bearer JWT; sessions/MFA supported.
- Role assignment in `role_assignments` table; global scope. Moderator role granted directly (not self-registerable).
- Authorization middleware/service: `server/src/modules/auth/authorization.middleware.ts`, `authorization.service.ts`; permission cache invalidation via `invalidateUserPermissionCache`.
- Admin alias / role separation hardened (Task 1c/1d tests).

## 4. Moderator Backend Role and Permissions
- Role id: `moderator` (global scope). Granted via `INSERT INTO role_assignments (user_id, role_id, scope) VALUES (..., 'moderator', 'global')`.
- Permission: listing moderation actions require moderator role; admin-only operations (e.g. `complaint.manage`) deny moderators.
- Complaints admin queue explicitly denies moderators (`Missing permission: complaint.manage`).
- Financial/compliance roles cannot bypass moderation.

## 5. Available Moderation Endpoints and Capabilities
- `GET /api/v1/landlord/moderation/queue` — paginated pending queue; filters by status; moderator-only.
- `GET /api/v1/landlord/moderation/listings/:id` — listing + property + pricing + history + publication status.
- `POST /api/v1/landlord/listings/:id/moderation/approve` — approve; records history; validates publication.
- `POST /api/v1/landlord/listings/:id/moderation/reject` — reject (reason required); records history.
- `GET /api/v1/landlord/listings/:id/moderation` — moderation history.
- Immutable audit: `listing_moderation_reviews` rejects UPDATE/DELETE via trigger `trg_listing_moderation_immutable`.
- Stale decisions return 409; publication validation returns 422 with details.

## 6. Frontend Functionality Already Implemented
- None for moderation or admin. Web app is scaffold only.

## 7. Role-Separation Risks
- Critical: No frontend route/API guards exist yet; must implement both frontend and rely on backend enforcement.
- High: Admin and moderator routes must be distinct; moderator must not access admin APIs (backend enforces, but UI must not expose).
- Medium: Permission cache invalidation needed on role changes.
- Low: Shared components must be permission-neutral.

## 8. Proposed Moderator Workspace Architecture
- Next.js route group `(portal)/moderator/*` with dedicated layout + sidebar.
- Reuse shared UI primitives (button, etc.) but separate navigation shell from admin.
- Server-side/backend remains source of truth for authorization.

## 9. Proposed Routes and Navigation
- `/moderator/dashboard`
- `/moderator/reports` (queue)
- `/moderator/listings` (detail/review)
- `/moderator/history`
- `/moderator/profile`
- Sidebar: Dashboard, Reports Queue, Listings Review, History, Profile. No admin items.

## 10. Missing Functionality
- API client layer, auth/session management, role-aware routing, admin workspace, moderator workspace, moderation UI, error handling for 403/409/422, audit views.

## 11. Prioritized Implementation Roadmap
1. Auth/session + API client (Critical)
2. Role-aware route guards + layouts (Critical)
3. Moderator queue + detail + approve/reject UI (High)
4. History view (Medium)
5. Dashboard metrics (Medium)
6. Profile (Low)

## 12. Exact Source Files and Symbols
- `Client/src/app/layout.tsx`, `Client/src/app/page.tsx`
- `server/src/modules/landlord/task-16-11-moderation.test.ts` (endpoints)
- `server/src/modules/auth/authorization.middleware.ts`, `authorization.service.ts`
- `server/src/modules/complaints/complaints.authorization.test.ts` (moderator denial)
- `server/src/modules/landlord/publication.ts`, `landlord.repository.ts` (moderation detail)
- DB: `listing_moderation_reviews`, trigger `trg_listing_moderation_immutable`, `role_assignments`.

## Severity Classification
- Critical: Missing auth/API client and route guards.
- High: No moderator UI; risk of conflating with admin.
- Medium: Permission cache, error handling.
- Low: Profile/dashboard polish.

## Confirmed vs Proposed
- Confirmed: backend moderation endpoints, role id, permissions, immutability, denials.
- Proposed: all web workspace structure, routes, UI.
