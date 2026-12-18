# AquaSentinel — Reusable Component Inventory

Inventory of all shared layout, routing, and UI components in `frontend/src/components/`.

---

## 1. Layout & Routing Components

### `PageContainer`
- **File**: `frontend/src/components/layout/PageContainer.jsx`
- **Purpose**: Unified page shell that adapts between the top `Navbar` (for unauthenticated or `fullBleed` pages) and the `#102D46` left sidebar + `.aqs-topbar` header (for all authenticated roles: `COORDINATOR`, `TECHNICIAN`, `REPORTER`).
- **Props**:
  - `children` (`ReactNode`): Page body content.
  - `className` (`string`, default `''`): Extra classes on `<main>`.
  - `title` (`string`, optional): Topbar `<h1>` title.
  - `subtitle` (`string`, optional): Topbar muted subtitle.
  - `headerRight` (`ReactNode`, optional): Right-aligned pills or action buttons in `.aqs-topbar`.
  - `fullBleed` (`boolean`, default `false`): Removes container padding so `HomePage` fills the viewport below `Navbar`.
- **Interactions**: Fetches `GET /api/users/me/profile` (for avatar blob) and `GET /api/notifications` (for unread badge count) on user/route change; handles `Sign Out` via `AuthContext.logout()`.
- **Responsive Behaviour**: Stacks sidebar above main content below `992px`; switches to a sticky `248px` left sidebar at `>= 992px`.

### `Navbar`
- **File**: `frontend/src/components/layout/Navbar.jsx`
- **Purpose**: Sticky white top navigation bar (`aqs-citizen-navbar`) for unauthenticated pages and the `fullBleed` landing page.
- **Props**: None (reads `useAuth()` and `useLocation()`).
- **Visual Appearance**: White bar with `#DCE3E9` bottom border, `#102D46` water-drop brand icon, `AquaSentinel` title, and `Login`, `Register`, `Coordinator Console` links (or `Dashboard` + `Logout` when signed in).

### `ProtectedRoute`
- **File**: `frontend/src/components/ProtectedRoute.jsx`
- **Purpose**: Client-side route guard validating JWT `exp` claim in `localStorage` and checking `user.role` against `allowedRoles`.
- **Props**: `allowedRoles` (`string[]`), `children` (`ReactNode`).
- **Behaviour**: Redirects expired/missing sessions to `/login` (with `sessionStorage` message); renders a `403 Forbidden` Bootstrap alert if the role is not permitted.

---

## 2. Reusable UI Components (`frontend/src/components/ui/`)

### `Card`
- **File**: `frontend/src/components/ui/Card.jsx`
- **Purpose**: White surface container (`.card.aqua-card`) with `12px` radius, `#DCE3E9` border, and subtle shadow.
- **Props**: `children`, `className = ''`, `bodyClassName = ''` (default inner padding `p-4`).
- **Used In**: Every dashboard, detail page, form page, and auth page.

### `StatusBadge`
- **File**: `frontend/src/components/ui/StatusBadge.jsx`
- **Purpose**: Rounded pill badge (`.aqs-pill`) mapping issue/work-order statuses, priorities, severities, health states, and roles to semantic Stitch palette colours.
- **Props**: `status` (`string`), `label` (`string`, optional override), `className = ''`.
- **Used In**: Tables, headers, timelines, and health/KPI cards across all roles.

### `Button`
- **File**: `frontend/src/components/ui/Button.jsx`
- **Purpose**: Standardized button wrapper supporting `primary` (`.btn-aqua` `#0875A5`), `outline` (`.btn-aqua-outline`), or Bootstrap variants.
- **Props**: `children`, `variant = 'primary'`, `type = 'button'`, `className = ''`, `...props`.

### `Input`
- **File**: `frontend/src/components/ui/Input.jsx`
- **Purpose**: Form field wrapper with label, automatic `id` generation, `.aqua-input` styling, and `as="select"` support.
- **Props**: `label`, `id`, `as = 'input'`, `className = ''`, `children`, `...props`.

### `Alert`
- **File**: `frontend/src/components/ui/Alert.jsx`
- **Purpose**: Bootstrap alert wrapper (`role="alert"`) for inline error, warning, info, and success banners.
- **Props**: `variant = 'info'`, `children`, `className = ''`.

### `EmptyState`
- **File**: `frontend/src/components/ui/EmptyState.jsx`
- **Purpose**: Dashed border container (`.aqua-empty-state`) shown when API queries return zero records.
- **Props**: `title`, `description`, `action = null`.

### `Loader`
- **File**: `frontend/src/components/ui/Loader.jsx`
- **Purpose**: Inline Bootstrap spinner (`role="status"`) paired with a status message while fetching API data.
- **Props**: `message = 'Loading...'`.

### `Icons`
- **File**: `frontend/src/components/ui/Icons.jsx`
- **Purpose**: Centralized inline SVG icon components (`IconDrop`, `IconGrid`, `IconCopy`, `IconWrench`, `IconClock`, `IconChart`, `IconCpu`, `IconBell`, `IconMapPin`, `IconAlertTriangle`, `IconCheckCircle`, `IconFileText`, `IconLogOut`).
- **Props**: `size` (`number`, default `15`–`18`).

---

## 3. Page-Local Helper Components

- `PlacesAddressInput` & `MapController` (`frontend/src/pages/ReportIssuePage.jsx`): Google Places autocomplete dropdown and map pan/zoom + GPS accuracy circle controller.
- `ProtectedPhoto` (`IssueDetailPage.jsx`, `CoordinatorIssueDetailPage.jsx`, `TechnicianWorkOrderDetailPage.jsx`): Fetches protected media endpoints as authenticated Axios `blob`s and manages `URL.createObjectURL` cleanup.
- `ColoredNotificationText` (`DashboardPages.jsx`): Highlights status keywords (`Resolved`, `Triaged`, `In progress`, `Overdue`, etc.) in Citizen dashboard notifications.
