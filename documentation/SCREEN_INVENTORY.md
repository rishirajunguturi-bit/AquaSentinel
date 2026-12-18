# AquaSentinel — Screen Inventory

Complete inventory of every implemented screen in `frontend/src/pages/` and `frontend/src/App.jsx`, organized by role.

> **Screenshot Coverage Note**: Live screenshots were captured against the running local frontend (`http://localhost:5173`) and backend (`http://localhost:8080`) for all Public/Auth screens, all Service Coordinator screens, and shared Account screens (`coordinator@aquasentinel.local`). Citizen (`REPORTER`) and Field Technician (`TECHNICIAN`) role-protected screens are documented below directly from their React source files; live screenshots for those routes were not captured because `DataSeeder.java` only seeds the Coordinator account and no test users were created in the database.

---

## 1. Public & Authentication Screens (`shared`)

### 1.1 Landing Page (`/`)
- **File**: `frontend/src/pages/HomePage.jsx`
- **Access**: Public (`PageContainer fullBleed`)
- **Description**: Full-bleed hero section (`min-height: calc(100vh - 4rem)`) with the top `Navbar`, live `Smart Municipal Water Protection` pill, `"Protect Every Drop. Respond Faster."` headline, 3 glassmorphic stat blocks (`99.4% Uptime`, `< 12m Avg Response`, `24/7 Dispatch`), 3 navigation CTAs (`Citizen & Technician Login`, `Create Account`, `Coordinator Console`), transparent 3-person team portrait (`hero-team.png`), and animated SVG water waves.

| Desktop (`1440×900`) | Mobile (`390×844`) |
| :---: | :---: |
| ![Landing Desktop](./screenshots/shared/landing-desktop.png) | ![Landing Mobile](./screenshots/shared/landing-mobile.png) |

### 1.2 Standard Login (`/login`)
- **File**: `frontend/src/pages/LoginPage.jsx`
- **Access**: Public
- **Description**: Centered card form (`POST /api/auth/login`) with Email, Password, Role selector (`REPORTER` or `TECHNICIAN`), link to `/coordinator/login`, and link to `/register`. Displays `sessionStorage.getItem('authMessage')` if redirected from an expired session.
- **Screenshot**: ![Login Page](./screenshots/shared/login.png)

### 1.3 Registration (`/register`)
- **File**: `frontend/src/pages/RegisterPage.jsx`
- **Access**: Public
- **Description**: Centered card form (`POST /api/auth/register`) with Name, Email, Password (`minLength={6}`), and Role selector (`REPORTER` or `TECHNICIAN`). Saves JWT and redirects to role home (`/reporter` or `/technician`).
- **Screenshot**: ![Register Page](./screenshots/shared/register.png)

### 1.4 Coordinator Login (`/coordinator/login`)
- **File**: `frontend/src/pages/CoordinatorLoginPage.jsx`
- **Access**: Public
- **Description**: Dedicated Coordinator sign-in card (`POST /api/auth/coordinator/login` with fixed `role: 'COORDINATOR'`), redirecting to `/coordinator`.
- **Screenshot**: ![Coordinator Login](./screenshots/shared/coordinator-login.png)

---

## 2. Shared Account Screens (All Authenticated Roles)

### 2.1 Notifications Inbox (`/notifications`)
- **File**: `frontend/src/pages/NotificationsPage.jsx`
- **Access**: `REPORTER`, `COORDINATOR`, `TECHNICIAN`
- **Description**: Displays notifications from `GET /api/notifications` with `All` / `Unread` filter toggle, unread count badge, formatted status messages (`formatNotificationMessage`), and `Mark read` (`PATCH /api/notifications/{id}/read`).
- **Screenshot**: ![Notifications Inbox](./screenshots/shared/notifications.png)

### 2.2 My Profile (`/profile`)
- **File**: `frontend/src/pages/ProfilePage.jsx`
- **Access**: `REPORTER`, `COORDINATOR`, `TECHNICIAN`
- **Description**: Loads `GET /api/users/me/profile` and protected avatar blob, allows updating Name, Phone, and Base Address (`PUT /api/users/me/profile`), and uploading a profile picture (`POST /api/users/me/profile/avatar`).
- **Screenshot**: ![Profile Page](./screenshots/shared/profile.png)

---

## 3. Service Coordinator Screens (`COORDINATOR`)

### 3.1 Coordinator Overview & Issues (`/coordinator`)
- **File**: `frontend/src/pages/DashboardPages.jsx` (`CoordinatorDashboard`)
- **Description**: 6-card KPI row (`Total Reports`, `Pending`, `High Priority`, `Duplicates`, `Resolved`, `Closure Rate`) backed by `GET /api/reports/service-performance`, plus the `Processed Issue Queue` table (`GET /api/issues`) with search (`q`), category, priority, and status filters, pagination, and `Inspect` links.

| Desktop (`1440×900`) | Mobile (`390×844`) |
| :---: | :---: |
| ![Coordinator Dashboard Desktop](./screenshots/coordinator/dashboard-desktop.png) | ![Coordinator Dashboard Mobile](./screenshots/coordinator/dashboard-mobile.png) |

### 3.2 Issue Triage Detail (`/coordinator/issues/:id`)
- **File**: `frontend/src/pages/CoordinatorIssueDetailPage.jsx`
- **Description**: 2-column triage workspace (`GET /api/issues/{id}`, `GET /api/users/technicians`, `GET /api/issues/{id}/duplicate-candidates`). Left column shows citizen evidence photos (`ProtectedPhoto`), description, metadata, Google Map proximity pin, repair resolution (if resolved), and status timeline. Right column provides priority triage (`PATCH /api/issues/{id}/triage`), nearby duplicate confirmation, technician dispatch (`POST /api/issues/{id}/assignments`), and citizen status updates (`POST /api/issues/{id}/updates`).
- **Screenshot**: ![Coordinator Issue Detail](./screenshots/coordinator/issue-detail.png)

### 3.3 Automated Duplicate Detection (`/coordinator/duplicates`)
- **File**: `frontend/src/pages/CoordinatorConsolePages.jsx` (`DuplicateDetectionPage`)
- **Description**: Scans active (`OPEN`, `TRIAGED`, `REOPENED`) issues against `GET /api/issues/{id}/duplicate-candidates` (30m radius), displays KPI summary (`Flagged Pairs`, `Avg GPS Distance`, `Detection Rule`), and renders side-by-side comparison cards with `View Triage Detail` and `Confirm Duplicate`.
- **Screenshot**: ![Duplicate Detection](./screenshots/coordinator/duplicates.png)

### 3.4 Technician Dispatch & Workload (`/coordinator/dispatch`)
- **File**: `frontend/src/pages/CoordinatorConsolePages.jsx` (`TechnicianDispatchPage`)
- **Description**: Lists triaged unassigned issues (`GET /api/issues?status=TRIAGED`) with issue selector and due date/time picker, paired with a grid of registered field technicians (`GET /api/users/technicians`) and one-click `Assign to AQS-XXXX` buttons (`POST /api/issues/{id}/assignments`).
- **Screenshot**: ![Technician Dispatch](./screenshots/coordinator/dispatch.png)

### 3.5 SLA Monitoring (`/coordinator/sla`)
- **File**: `frontend/src/pages/CoordinatorConsolePages.jsx` (`SlaMonitoringPage`)
- **Description**: Displays active queue KPIs (`Active Queue`, `High / Critical Priority`, `Reopened Issues`) and a table of all non-resolved, non-duplicate issues with direct `Inspect` links.
- **Screenshot**: ![SLA Monitoring](./screenshots/coordinator/sla.png)

### 3.6 Analytics & Live Issue Map (`/coordinator/analytics`)
- **File**: `frontend/src/pages/CoordinatorConsolePages.jsx` (`AnalyticsMapPage`)
- **Description**: Renders status breakdown progress bars from `GET /api/reports/service-performance`, an interactive Google Map plotting all issues with coordinates, and an `Export CSV Report` button (`GET /api/reports/export`).
- **Screenshot**: ![Analytics & Map](./screenshots/coordinator/analytics.png)

### 3.7 Workflow Automation (`/coordinator/automation`)
- **File**: `frontend/src/pages/CoordinatorConsolePages.jsx` (`WorkflowAutomationPage`)
- **Description**: Documents active server-side rules (30-Meter GPS Duplicate Radius, Automated SLA Scheduler, Live Status Notifications) with quick navigation links to the respective console views.
- **Screenshot**: ![Workflow Automation](./screenshots/coordinator/automation.png)

---

## 4. Citizen / Reporter Screens (`REPORTER`)

*Implemented in source code; uses the `#102D46` left sidebar (`Citizen Portal`: `Dashboard`, `Report Leakage`, `My Reports`, `Notifications Inbox`).*

### 4.1 Citizen Dashboard (`/reporter`)
- **File**: `frontend/src/pages/DashboardPages.jsx` (`ReporterDashboard`)
- **Features**: Topbar (`Citizen Water-Loss Portal` + `+ Report Water Leakage` button), `#102D46` 3-step hero card (`Snap & Pin Location`, `Automated Triage & Dispatch`, `Live Timeline & Feedback`), `My Reported Issues` table (`GET /api/issues/mine`) with status filter and pagination, and `Notifications` card (`GET /api/notifications`).

### 4.2 Report Water Leakage (`/reporter/report`)
- **File**: `frontend/src/pages/ReportIssuePage.jsx`
- **Features**: Category select (`PUBLIC_TAP_LEAK`, `PIPE_BURST`, `TANK_OVERFLOW`, `WATER_WASTAGE`, `OTHER`), description textarea, Google Places autocomplete (`AutocompleteSuggestion`), landmark input, interactive Google Map with `Use my current location` GPS toggle + accuracy circle + draggable marker + click-to-pin, automatic reverse geocoding (`Geocoder` with OpenStreetMap Nominatim fallback), fallback manual lat/lng inputs, `Observed At` datetime, `Severity` select (`LOW`, `MEDIUM`, `HIGH`), and optional photo upload (`POST /api/issues/{id}/media`).

### 4.3 My Reports (`/reporter/reports`)
- **File**: `frontend/src/pages/MyReportsPage.jsx`
- **Features**: Full paginated table (`size: 10`) of the citizen's reports (`GET /api/issues/mine`) with status filter (`OPEN` through `REOPENED`) and `Track Timeline` action links.

### 4.4 Issue Tracking & Feedback (`/reporter/issues/:id`)
- **File**: `frontend/src/pages/IssueDetailPage.jsx`
- **Features**: 5-step progress stepper (`Submitted` → `Verification` → `Assigned` → `In Progress` → `Resolved`, or duplicate notice banner), evidence photos, repair resolution card (when resolved), chronological status timeline, 5-star rating & comment form (`POST /api/issues/{id}/feedback`), and reopen form (`POST /api/issues/{id}/reopen`).

---

## 5. Field Technician Screens (`TECHNICIAN`)

*Implemented in source code; uses the `#102D46` left sidebar (`Technician Console`: `Assigned Work Orders`, `Notifications Inbox`).*

### 5.1 Technician Dashboard (`/technician`)
- **File**: `frontend/src/pages/DashboardPages.jsx` (`TechnicianDashboard`)
- **Features**: 4-card KPI row (`Shown Jobs`, `Active Queue`, `Overdue`, `Completed`) and `Assigned Work Orders` table (`GET /api/work-orders/mine`) with status filter (`ASSIGNED`, `ACCEPTED`, `INSPECTING`, `IN_PROGRESS`, `RESOLVED`), overdue badges, pagination, and `Open` links.

### 5.2 Work Order Detail & Resolution (`/technician/work-orders/:id`)
- **File**: `frontend/src/pages/TechnicianWorkOrderDetailPage.jsx`
- **Features**: 2-column layout (`GET /api/work-orders/{id}`). Left column shows job details, SLA due date, coordinates, citizen evidence photos, Google Map pin + `Open Directions in Google Maps` external link, resolution proof, and status timeline. Right column provides:
  - Status progression (`PATCH /api/work-orders/{id}/status`) with quick note presets (`Looking forward to work`, `On my way`, `Will inspect shortly`) advancing `ASSIGNED → ACCEPTED → INSPECTING → IN_PROGRESS`.
  - Before-photo upload (`POST /api/work-orders/{id}/before-photo`) when status is `ACCEPTED` or `INSPECTING`.
  - Repair resolution form (`POST /api/work-orders/{id}/resolution`) with preset notes, completion timestamp, and required evidence photo with live preview when status is `IN_PROGRESS`.
