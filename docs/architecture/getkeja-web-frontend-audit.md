# Get Keja Web Frontend Audit

## Scope and baseline

Audit of the current `Client/` Next.js App Router implementation before the public-site and internal-workspace redesign. The worktree already contains user-authored Moderator/authentication work; those routes and tests are treated as existing functionality and preserved.

## Existing routes and layouts

Route groups do not appear in the URL:

| Route | Current implementation | Baseline state |
|---|---|---|
| `/` | `src/app/page.tsx` | Unmodified Next.js starter template; not a marketing site. |
| `/login` | `src/app/(auth)/login/page.tsx` | Email/password then MFA screen; manual challenge ID field, minimal labels/styles; after success always sends users to Moderator. |
| `/forbidden` | `src/app/forbidden/page.tsx` | Shared authorization-denied page. |
| `/moderator/dashboard` | `src/app/(portal)/moderator/dashboard/page.tsx` | Live pending-review total from the moderation queue; has loading/error/empty states. |
| `/moderator/listings` | `src/app/(portal)/moderator/listings/page.tsx` | Live pending queue, pagination, listing navigation, loading/error/empty states. |
| `/moderator/listings/[listingId]` | `src/app/(portal)/moderator/listings/[listingId]/page.tsx` | Listing/property/pricing/publication details, current status, confirmation-based approve/reject, reason validation, server-error handling, and refresh after server-confirmed decisions. |
| `/moderator/listings/[listingId]/history` | `src/app/(portal)/moderator/listings/[listingId]/history/page.tsx` | Listing-scoped read-only review history. |
| `/moderator/history` | `src/app/(portal)/moderator/history/page.tsx` | Explanation/link to listing-scoped history. |
| `/moderator/reports` | `src/app/(portal)/moderator/reports/page.tsx` | Explicit not-implemented placeholder; does not reuse complaints or listings. |
| `/moderator/profile` | `src/app/(portal)/moderator/profile/page.tsx` | Raw `JSON.stringify` identity output; needs a real profile/security presentation. |

There are no existing public-information pages or Admin UI routes. Admin backend capabilities are present and separately permission-guarded; relevant routes include role and permission administration, account listing/detail/status actions, and authorization audit. No tenant, landlord, agent, caretaker, or provider web portal exists in the audited App Router tree.

## Authentication, authorization, and API

- `src/providers/auth-provider.tsx` restores a refresh-cookie session, loads `/auth/me`, stores the access token in memory, supports email/password plus MFA, and exposes logout and logout-all.
- `src/lib/api/client.ts` is the single API client. It attaches access tokens, attempts a single session refresh after 401, and returns typed status/message/details for HTTP and network errors.
- The root layout currently wraps all routes in `AuthProvider`, so public pages would make an unnecessary session-refresh request.
- The Moderator layout waits for restoration, redirects unauthenticated users to `/login`, and sends non-moderators to `/forbidden`. Moderator route links are currently always visible once admitted.
- The backend uses `property.moderate` for Moderator operations; Admin APIs use separate `admin.*` permissions. The Moderator role is not an Admin role.
- Login MFA challenge IDs are returned by the first step, but the current view also exposes an editable challenge-ID input. Successful login currently always navigates to Moderator.
- Backend Admin contracts inspected: `/auth/admin/roles`, `/auth/admin/permissions`, `/auth/admin/roles/:roleId/permissions`, `/auth/admin/audit`, `/auth/admin/users/:targetUserId/roles`; account Admin contracts `/auth/admin/users`, `/auth/admin/users/:targetUserId`, and `/auth/admin/users/:targetUserId/status`. User status changes require a reason and a deliberate action.
- There is no app-store listing URL or verified store listing asset in the web client. Existing mobile code links to `https://getkeja.com/privacy`, `https://getkeja.com/terms`, `https://getkeja.com/contact`, `https://help.getkeja.com`, and identifies `support@getkeja.com`.

## Shared UI, styling, brand, and responsiveness

- Tailwind CSS v4, shadcn Tailwind integration, Base UI primitives, `class-variance-authority`, and the existing shared Button component are configured. `lucide-react` is already installed.
- `src/app/globals.css` defines an existing palette: navy `#1b2a4a`, green `#00a86b`, terracotta `#e07a5f`, charcoal `#2b2d42`, soft gray `#f8f9fa`, and amber `#f26419`. These colors align with the existing Get Keja logo asset (`public/LOGO1.jpeg`) and are retained as the design foundation.
- Default font tokens are Arial/Helvetica; no local brand font was identified. The redesign keeps a system sans stack rather than downloading a new font.
- `public/HOMELISTING.jpeg` contains a property/hand-over image; `public/MOBILELOGO.jpeg` is an app icon. Other media include `HOME.jpeg`, `HOMELIST.jpeg`, `ROUTE.jpeg`, `LAUNDARY.jpeg`, `GARBAGE.jpeg`, and `rms.jpeg`. The site starter currently uses Vercel assets.
- Existing Moderator styles are mostly repeated utility strings: simple bordered cards, text links, and a fixed 15rem sidebar. There is no shared application shell, active navigation, mobile sidebar, public navigation/footer, shared page-header system, or workspace breadcrumbs.
- Login and Moderator layouts are not designed around consistent responsive breakpoints. Native controls are inconsistently labeled and page layouts do not establish a shared content width or spacing rhythm.

## Tests and build configuration

- Vitest + React Testing Library + jsdom; `src/**/*.{test,spec}.{ts,tsx}`.
- Existing tests cover the API client, AuthProvider refresh/MFA/logout, Moderator route guard, Moderator queue/detail/actions/history/report placeholder, and the Button primitive.
- Next.js 16 App Router uses Tailwind v4 and Turbopack; TypeScript is strict. Next 16's local App Router guidance was reviewed before route/layout changes.
- There was no Playwright dependency or maintained browser E2E suite at audit time.

## Baseline findings and plan

1. Replace the starter landing page with a public product site and real public routes; use verified copy and clearly identify unavailable store URLs rather than inventing them.
2. Keep public routes outside `AuthProvider`; scope the existing authentication foundation to login and protected workspaces.
3. Add a permission-aware Admin shell and implement only existing Admin API workflows; do not make a Moderator Admin or add customer web portals.
4. Refactor Moderator navigation and profile presentation without changing listing moderation contracts, confirmations, or server-truth behavior.
5. Centralize public/internal navigation, shared UI tokens, page hierarchy, focus states, and mobile layouts.
6. Add focused tests and run the existing frontend suite, TypeScript, lint, and production build. Browser/device validation is reported separately from component tests.
