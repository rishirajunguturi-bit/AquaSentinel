# AquaSentinel — Role-Based Navigation & User Flows

All routes are defined in `frontend/src/App.jsx` and guarded by `frontend/src/components/ProtectedRoute.jsx`.

## 1. Authentication & Role Routing

```mermaid
flowchart TD
    Home["/ (HomePage)"] --> Login["/login (Reporter / Technician)"]
    Home --> Register["/register (Reporter / Technician)"]
    Home --> CoordLogin["/coordinator/login (Coordinator)"]

    Login -->|POST /api/auth/login| RoleCheck{User Role}
    Register -->|POST /api/auth/register| RoleCheck
    CoordLogin -->|POST /api/auth/coordinator/login| CoordDash["/coordinator"]

    RoleCheck -->|REPORTER| RepDash["/reporter"]
    RoleCheck -->|TECHNICIAN| TechDash["/technician"]

    RepDash --> SharedNotif["/notifications"]
    RepDash --> SharedProf["/profile"]
    CoordDash --> SharedNotif
    CoordDash --> SharedProf
    TechDash --> SharedNotif
    TechDash --> SharedProf
```

## 2. Citizen / Reporter Flow (`REPORTER`)

1. **Dashboard (`/reporter`)**: Views `My Reported Issues` (`GET /api/issues/mine`) and live `Notifications` (`GET /api/notifications`), with quick CTA `+ Report Water Leakage`.
2. **Submit Report (`/reporter/report`)**:
   - Selects `Category`, enters `Description`, picks location via Google Places search, interactive map click/drag, or `Use my current location` GPS toggle (auto-filling `Address` & `Landmark` via `Geocoder` / Nominatim fallback).
   - Selects `Observed At`, `Severity`, and optional `Photo`.
   - Submits `POST /api/issues` followed by optional `POST /api/issues/{id}/media`, then navigates to `/reporter/issues/:id`.
3. **My Reports (`/reporter/reports`)**: Paginated filterable list of submitted reports with `Track Timeline` links.
4. **Issue Detail & Feedback (`/reporter/issues/:id`)**:
   - Tracks 5-step progress (`Submitted` → `Verification` → `Assigned` → `In Progress` → `Resolved`) and chronological timeline.
   - Once `RESOLVED`, can submit 1–5 star rating & comment (`POST /api/issues/{id}/feedback`) or reopen the issue (`POST /api/issues/{id}/reopen`).

```mermaid
flowchart LR
    Rep["/reporter"] --> Report["/reporter/report"]
    Rep --> MyReports["/reporter/reports"]
    Report -->|POST /api/issues| Detail["/reporter/issues/:id"]
    MyReports --> Detail
    Detail -->|Status = RESOLVED| Feedback["Submit Feedback / Reopen"]
```

## 3. Service Coordinator Flow (`COORDINATOR`)

1. **Overview & Issues (`/coordinator`)**: Reviews KPI cards (`GET /api/reports/service-performance`) and filters `Processed Issue Queue` (`GET /api/issues`).
2. **Issue Triage Detail (`/coordinator/issues/:id`)**:
   - Inspects citizen photos, map pin, and status timeline.
   - **Priority Triage** (when `OPEN` or `REOPENED`): Sets `LOW` / `MEDIUM` / `HIGH` via `PATCH /api/issues/{id}/triage`.
   - **Duplicate Review** (when `OPEN`, `TRIAGED`, or `REOPENED`): Reviews nearby candidates within 30m (`GET /api/issues/{id}/duplicate-candidates`) and links duplicates via `PATCH /api/issues/{id}/triage`.
   - **Dispatch** (when `TRIAGED` with priority and no active assignment): Assigns a technician and due date via `POST /api/issues/{id}/assignments`.
   - **Citizen Update**: Sends custom status update via `POST /api/issues/{id}/updates`.
3. **Console Sub-Views**:
   - `/coordinator/duplicates`: Batch view of all active 30m duplicate candidate pairs.
   - `/coordinator/dispatch`: Assigns triaged issues across registered technicians (`GET /api/users/technicians`).
   - `/coordinator/sla`: Monitors active, high-priority, and reopened issues.
   - `/coordinator/analytics`: Status breakdown chart, multi-pin issue map, and CSV export (`GET /api/reports/export`).
   - `/coordinator/automation`: Overview of active server-side automation rules.

```mermaid
flowchart LR
    Coord["/coordinator"] --> Detail["/coordinator/issues/:id"]
    Coord --> Dup["/coordinator/duplicates"]
    Coord --> Disp["/coordinator/dispatch"]
    Coord --> SLA["/coordinator/sla"]
    Coord --> Analytics["/coordinator/analytics"]
    Coord --> Auto["/coordinator/automation"]
    Detail -->|PATCH triage| Triaged["Status: TRIAGED / DUPLICATE"]
    Triaged -->|POST assignments| Assigned["Status: ASSIGNED"]
```

## 4. Field Technician Flow (`TECHNICIAN`)

1. **Assigned Work Orders (`/technician`)**: Views KPI counts and paginated work orders (`GET /api/work-orders/mine`) filtered by status, highlighting overdue jobs.
2. **Work Order Detail (`/technician/work-orders/:id`)**:
   - Progresses status (`PATCH /api/work-orders/{id}/status`) with quick notes: `ASSIGNED` → `ACCEPTED` → `INSPECTING` → `IN_PROGRESS`.
   - Uploads before-repair photo (`POST /api/work-orders/{id}/before-photo`) during `ACCEPTED` or `INSPECTING`.
   - Submits repair resolution (`POST /api/work-orders/{id}/resolution`) with repair notes, completion timestamp, and required evidence photo during `IN_PROGRESS`, transitioning the work order and issue to `RESOLVED`.

```mermaid
flowchart LR
    Tech["/technician"] --> WO["/technician/work-orders/:id"]
    WO -->|Accept| Accepted["ACCEPTED"]
    Accepted -->|Start Inspection + Before Photo| Inspecting["INSPECTING"]
    Inspecting -->|Start Repair| InProg["IN_PROGRESS"]
    InProg -->|Submit Resolution + Evidence| Resolved["RESOLVED"]
```
