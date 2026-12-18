# AquaSentinel — UI Implementation Status

Accurate status of implemented, partially implemented, and unimplemented/planned UI features based on direct inspection of `frontend/src/` and `backend/src/main/java/com/aquasentinel/controller/`.

## 1. Fully Implemented & API-Connected

- **Authentication & Session Management**:
  - `HomePage` (`/`), `LoginPage` (`/login`), `RegisterPage` (`/register`), `CoordinatorLoginPage` (`/coordinator/login`).
  - JWT storage in `localStorage`, automatic `Bearer` header injection, `401` auto-logout redirect, and `ProtectedRoute` role enforcement.
- **Citizen / Reporter Portal**:
  - `ReporterDashboard` (`/reporter`): Paginated report table + live notifications.
  - `ReportIssuePage` (`/reporter/report`): Category, description, Google Places autocomplete, interactive Google Map (click, drag, GPS accuracy circle), Google Geocoder + Nominatim reverse-geocode fallback, severity, observed time, and photo upload.
  - `MyReportsPage` (`/reporter/reports`): Status-filtered paginated reports.
  - `IssueDetailPage` (`/reporter/issues/:id`): 5-step visual tracker, evidence photos, repair resolution proof, timeline, 5-star feedback, and reopen form.
- **Service Coordinator Console**:
  - `CoordinatorDashboard` (`/coordinator`): Live KPI cards (`/api/reports/service-performance`) + searchable, filterable issue queue (`/api/issues`).
  - `CoordinatorIssueDetailPage` (`/coordinator/issues/:id`): Evidence, map pin, timeline, priority triage, 30m duplicate candidates, technician assignment, and reporter updates.
  - `DuplicateDetectionPage` (`/coordinator/duplicates`), `TechnicianDispatchPage` (`/coordinator/dispatch`), `SlaMonitoringPage` (`/coordinator/sla`), `AnalyticsMapPage` (`/coordinator/analytics` with CSV export & multi-pin map), `WorkflowAutomationPage` (`/coordinator/automation`).
- **Field Technician Console**:
  - `TechnicianDashboard` (`/technician`): KPI summary + filterable work order table with overdue indicators.
  - `TechnicianWorkOrderDetailPage` (`/technician/work-orders/:id`): Status progression (`ASSIGNED → ACCEPTED → INSPECTING → IN_PROGRESS`), before-photo upload, Google Maps directions link, and resolution submission with evidence photo preview.
- **Shared Account Pages**:
  - `NotificationsPage` (`/notifications`) and `ProfilePage` (`/profile`) with avatar upload.

## 2. Partially Implemented / Backend Gaps

- **Overdue Explanation Form (Technician)**:
  - Backend endpoint `POST /api/work-orders/{id}/overdue-explanation` exists in `TechnicianController.java`, but no UI form currently calls it in `TechnicianWorkOrderDetailPage.jsx`.
- **Coordinator Priority Score & Technician Workload Metrics**:
  - `CoordinatorDashboard` and `TechnicianDispatchPage` display real issue/technician records from `/api/issues`, `/api/reports/service-performance`, and `/api/users/technicians`. Numeric AI/automated priority scores (e.g., `94/100`), GPS distance-per-technician ranking, and active job count per technician are **not** returned by the current backend DTOs and are intentionally omitted to avoid mock data.
- **Workflow Automation Configuration (`/coordinator/automation`)**:
  - Currently displays read-only documentation cards describing the server-side rules (`app.duplicate.radius-meters=30`, `app.sla.scheduler-minutes=15`); no backend endpoint exists to edit these rules from the UI.
- **Unused Dependencies in `frontend/package.json`**:
  - `leaflet` (`1.9.4`) and `react-leaflet` (`5.0.0`) are listed in `package.json` but are not imported anywhere in `frontend/src/` (the app uses `@vis.gl/react-google-maps`).

## 3. Screenshot Coverage Notes

- **Captured (`15` screenshots)**:
  - `documentation/screenshots/shared/`: `landing-desktop.png`, `landing-mobile.png`, `login.png`, `register.png`, `coordinator-login.png`, `notifications.png`, `profile.png`.
  - `documentation/screenshots/coordinator/`: `dashboard-desktop.png`, `dashboard-mobile.png`, `issue-detail.png`, `duplicates.png`, `dispatch.png`, `sla.png`, `analytics.png`, `automation.png`.
- **Not Captured**:
  - `documentation/screenshots/citizen/` and `documentation/screenshots/technician/` are empty because `DataSeeder.java` only seeds the Coordinator account (`coordinator@aquasentinel.local`), and no test accounts were created in the database to preserve strict read-only/no-DB-modification constraints.
