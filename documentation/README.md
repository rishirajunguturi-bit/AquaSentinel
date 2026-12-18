# AquaSentinel — Frontend UI Implementation Documentation

Complete technical and visual documentation of the **AquaSentinel — Water Loss Reporting & Response** frontend (`frontend/`), generated from direct inspection of the React source code, CSS design tokens, routing configuration, and live application screenshots.

## Documentation Index

| Document | Description |
| :--- | :--- |
| [SCREEN_INVENTORY.md](./SCREEN_INVENTORY.md) | Every implemented screen across Public/Auth, Citizen/Reporter, Service Coordinator, Field Technician, and Shared Account routes, with file paths and embedded screenshots. |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | Exact HEX colour palette, CSS variables, typography, spacing, border radius, shadows, responsive breakpoints, and animations from `frontend/src/styles/theme.css`. |
| [COMPONENTS.md](./COMPONENTS.md) | Reusable layout and UI component inventory, props, visual appearance, and responsive behaviour. |
| [USER_FLOWS.md](./USER_FLOWS.md) | Role-based navigation, route guards, authentication flows, and end-to-end workflows with Mermaid flowcharts. |
| [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) | Clear breakdown of implemented, partially implemented, and planned/missing UI features, plus screenshot coverage notes. |

## Tech Stack & Architecture

- **Framework**: React `19.0.0` + Vite `6.2.0` (`frontend/package.json`)
- **Routing**: `react-router-dom` `7.4.0` (`frontend/src/App.jsx`)
- **Styling**: Bootstrap `5.3.3` + centralized CSS variables and component classes in `frontend/src/styles/theme.css` (no Tailwind CSS configuration)
- **Maps & Geocoding**: `@vis.gl/react-google-maps` `1.10.2` (Google Maps JavaScript API, Places `AutocompleteSuggestion`, Geocoding API) with OpenStreetMap Nominatim fallback for reverse geocoding (`leaflet` / `react-leaflet` are installed in `package.json` but unused in `src/`)
- **HTTP Client**: Axios `1.8.4` (`frontend/src/api/axiosClient.js`) with JWT `Bearer` request interceptor and `401` session-expiry redirect interceptor
- **Smooth Scrolling**: `lenis` `1.3.31` initialized in `frontend/src/App.jsx`

## Project Folder Structure (`frontend/src/`)

```text
frontend/src/
├── App.jsx                          # Root router, Lenis smooth scroll, AuthProvider
├── main.jsx                         # Bootstrap CSS, theme.css, BrowserRouter mount
├── api/
│   ├── axiosClient.js               # Axios instance, JWT header & 401 redirect interceptors
│   └── healthApi.js                 # GET /api/health helper
├── assets/
│   ├── hero-team.jpg                # Source 3-person hero portrait
│   └── hero-team.png                # Transparent-background 3-person hero portrait
├── components/
│   ├── ProtectedRoute.jsx           # JWT validation + role-based route guard
│   ├── layout/
│   │   ├── Navbar.jsx               # Top bar for unauthenticated & full-bleed landing views
│   │   └── PageContainer.jsx        # Unified layout shell (top navbar vs. #102D46 sidebar)
│   └── ui/
│       ├── Alert.jsx                # Bootstrap alert wrapper
│       ├── Button.jsx               # Primary / outline / Bootstrap variant button
│       ├── Card.jsx                 # White surface card (.aqua-card)
│       ├── EmptyState.jsx           # Dashed empty-state container
│       ├── Icons.jsx                # Inline SVG icon set
│       ├── Input.jsx                # Form input & select wrapper
│       ├── Loader.jsx               # Spinner + loading text
│       └── StatusBadge.jsx          # Pill status/priority/severity/role badge
├── context/
│   └── AuthContext.jsx              # localStorage-backed user & JWT session state
├── pages/
│   ├── CoordinatorConsolePages.jsx  # DuplicateDetectionPage, TechnicianDispatchPage, SlaMonitoringPage, AnalyticsMapPage, WorkflowAutomationPage
│   ├── CoordinatorIssueDetailPage.jsx
│   ├── CoordinatorLoginPage.jsx
│   ├── DashboardPages.jsx           # ReporterDashboard, CoordinatorDashboard, TechnicianDashboard
│   ├── HomePage.jsx                 # Full-bleed hero landing page
│   ├── IssueDetailPage.jsx          # Citizen issue tracking, stepper, feedback & reopen
│   ├── LoginPage.jsx
│   ├── MyReportsPage.jsx
│   ├── NotificationsPage.jsx
│   ├── ProfilePage.jsx
│   ├── RegisterPage.jsx
│   ├── ReportIssuePage.jsx          # Citizen report form + interactive map + photo upload
│   └── TechnicianWorkOrderDetailPage.jsx
├── styles/
│   └── theme.css                    # Design tokens, shell, cards, tables, hero & stepper CSS
└── utils/
    └── formatters.js                # formatEnum, formatIssueId (AQS-0001), formatNotificationMessage
```

## Live Application Preview

| Landing Page (`/`) | Service Coordinator Dashboard (`/coordinator`) |
| :---: | :---: |
| ![Landing Page](./screenshots/shared/landing-desktop.png) | ![Coordinator Dashboard](./screenshots/coordinator/dashboard-desktop.png) |
