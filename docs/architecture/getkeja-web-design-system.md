# Get Keja Web Design System

## Direction

The public website and internal workspaces share a restrained, property-focused
visual language: confident navy, a clear green action colour, quiet neutral
surfaces, compact line icons, and generous content spacing. Public marketing
navigation is separate from permission-gated internal navigation.

The existing brand palette and system sans-serif stack are retained. The site
does not add an external font, icon set, or component framework.

## Colour and typography

| Token           | Value     | Use                                               |
| --------------- | --------- | ------------------------------------------------- |
| Keja navy       | `#1b2a4a` | Brand, internal shell, high-emphasis text         |
| Keja green      | `#00a86b` | Primary actions, active states, positive emphasis |
| Keja terracotta | `#e07a5f` | Existing brand accent token                       |
| Keja charcoal   | `#2b2d42` | Existing body text token                          |
| Keja soft gray  | `#f8f9fa` | Existing page background token                    |
| Keja amber      | `#f26419` | Existing warning token                            |
| Public ink      | `#202b3e` | Marketing text                                    |
| Public muted    | `#657185` | Supporting copy                                   |

Typography uses the existing Arial/Helvetica system stack. Public display
headings use compact, negative tracking and responsive `clamp()` sizing;
internal pages use smaller, denser titles and metadata suited to review work.
Text is not used as a replacement for visual state labels in tables or forms.

## Layout and components

- **Public header:** sticky, light surface, four primary destinations, one
  app-download action, and a keyboard-operable mobile menu.
- **Public footer:** product information, verified support channels, public
  routes, and existing official legal destinations.
- **Marketing sections:** a strong hero, ordered how-it-works steps, image-led
  audience cards, trust guidance, FAQ disclosures, and a final download CTA.
- **Internal shell:** separate Moderator and Admin sidebars, active route
  indication, account identity, security label, and logout/logout-all actions.
- **Cards and tables:** thin neutral borders, mostly square corners, restrained
  shadows, clear empty/loading/error states, and horizontally scrollable tables
  on narrow screens.
- **Forms and consequential actions:** visible labels, native validation,
  explicit reason fields where required, confirmation before status or
  permission changes, disabled submission while pending, and success only
  after a successful API response.
- **Icons:** existing `lucide-react` line icons; no emoji interface icons.

## Responsive and accessibility behaviour

The public navigation switches to a collapsible mobile menu below 700px.
Marketing and internal layouts reflow to one column on narrow viewports;
internal navigation becomes a horizontally scrollable row. Content widths,
type sizes, and imagery adapt at mobile, tablet, and desktop breakpoints.

Interactive elements use native links, buttons, form controls, visible labels,
status/alert semantics, `aria-current`, `aria-expanded`, and focus styles.
Reduced-motion preferences are respected. Images include meaningful alt text;
decorative icons are hidden from assistive technology.
Moderator admission requires both the `moderator` role and
`property.moderate`; Administrator routes and navigation remain separately
permission-gated.

## Internal reference-workspace patterns

The internal workspaces use the existing Get Keja brand palette. Workspace
tokens alias the established brand colors; pale states are derived with
`color-mix` rather than introducing a second palette:

| Token                    | Existing platform color         | Use                                       |
| ------------------------ | ------------------------------- | ----------------------------------------- |
| Workspace sidebar        | Keja navy `#1b2a4a`             | Admin and Moderator navigation rail       |
| Workspace active surface | Keja navy mixed with Keja green | Active navigation row                     |
| Workspace primary        | Keja green `#00a86b`            | Primary actions and selected review item  |
| Workspace canvas         | Keja soft gray `#f8f9fa`        | Internal page background                  |
| Workspace amber          | Keja amber `#f26419`            | Active marker and pending-review emphasis |
| Workspace text           | Keja charcoal `#2b2d42`         | Internal headings and body text           |

- **Admin account directory:** tabular user records, server-driven search and
  status filtering, offset pagination, and a right-side account drawer with
  Profile and Roles tabs. Account status actions remain permission-gated,
  require a reason and confirmation, and only show success after the API
  confirms the change. Fields and activity not returned by the API are
  explicitly identified as unavailable.
- **Moderator workbench:** a responsive, role-separated navigation drawer and
  real pending-listings queue with API pagination and refresh. Selecting a
  record opens its returned details, available image URLs, publication checks,
  read-only history, and existing decision workflow without duplicating
  decision logic. Tablet and mobile use a single-pane queue/detail flow.
  Reports is not a navigation item because no Moderator-authorized reports
  workflow exists.
- **Admin dashboard:** summary cards and recent-account/audit panels use only
  the records and role/session data already returned by permitted Admin APIs.
  The cards explicitly describe sample sizes; no total-user counts, growth
  chart, system-health status, notification count, or unsupported queue is
  represented as live platform data.
- **Admin shell:** the responsive sidebar uses only Admin routes and granted
  permissions. Its mobile drawer closes on Escape or backdrop activation. The
  top-bar user search submits to the existing Admin directory search; no
  decorative search, notification, or health control is shown.
- **Data boundaries:** the current backend does not provide platform analytics
  or chart series, provider verification queues, report moderation queues, or
  per-user activity. These are not represented as working tabs, fabricated
  metrics, or mocked operational data.

## Data and trust constraints

- Google Play and App Store destinations are explicitly marked unavailable
  until verified URLs exist; they are not clickable placeholders.
- Marketing copy avoids invented ratings, testimonials, statistics, and
  company claims.
- Official privacy and terms content links to the verified Get Keja URLs rather
  than copying unverified legal text.
- Admin summaries use API responses only; no fabricated operational metrics
  or activity are shown.
- Moderator and Admin navigation are distinct. Admin route access checks
  `admin.*` permissions, while backend endpoints remain authoritative.
