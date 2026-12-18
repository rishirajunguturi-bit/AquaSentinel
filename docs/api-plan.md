# API Plan (Planned — Not Yet Built)

> **Status:** All endpoints below are **planned** for upcoming phases and are **not yet built**. (Only `GET /api/health` is implemented in P1.)

## Core Endpoints (Required by PS — paths MUST match exactly)

| Method | Path | Role | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/issues` | Reporter | Submit a new water-loss issue report | `201`, `400` |
| `GET` | `/api/issues?status=OPEN&area=&page=0` | Coordinator | List/filter/paginate issues for triage | `200` |
| `PATCH` | `/api/issues/{id}/triage` | Coordinator | Triage an issue (set priority, mark duplicate) | `200`, `403`, `409` |
| `POST` | `/api/issues/{id}/assignments` | Coordinator | Assign an issue to a technician | `201`, `403` |
| `PATCH` | `/api/work-orders/{id}/status` | Assigned technician | Update work-order status (`ACCEPTED`, `INSPECTING`, `IN_PROGRESS`) | `200`, `403`, `409` |
| `POST` | `/api/work-orders/{id}/resolution` | Assigned technician | Submit repair resolution with notes, timestamp, and evidence photo | `201`, `422` |
| `POST` | `/api/issues/{id}/feedback` | Reporter | Submit rating (1–5) and comment for a resolved issue | `201`, `409` |
| `GET` | `/api/reports/service-performance` | Coordinator | View service performance analytics | `200`, `403` |

## Additional Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Reporter self-registration |
| `POST` | `/api/auth/login` | User login (returns JWT) |
| `GET` | `/api/issues/mine` | Reporter's own submitted issues |
| `GET` | `/api/issues/{id}` | Issue details with timeline |
| `GET` | `/api/issues/{id}/duplicate-candidates` | Nearby same-category duplicate candidates (Coordinator) |
| `POST` | `/api/issues/{id}/media` | Upload media for an issue |
| `POST` | `/api/issues/{id}/reopen` | Reporter reopens own resolved issue |
| `GET` | `/api/work-orders/mine` | Technician's assigned work orders |
| `GET` | `/api/users/technicians` | List technicians for assignment |
| `GET` | `/api/notifications` | List user notifications |
| `PATCH` | `/api/notifications/{id}/read` | Mark notification as read |
| `GET` | `/api/geo/search?q=` | Search Indian addresses via backend Photon adapter (cached, rate-limited) |
| `GET` | `/api/geo/reverse?lat=&lng=` | Reverse-geocode coordinates via backend Nominatim adapter (1 req/s, cached) |
| `GET` | `/api/reports/export` | Export report data as CSV |

## Standard Error Codes
- `400`: Field validation error
- `401`: No or expired token
- `403`: Wrong role or owner
- `404`: Missing resource
- `409`: State conflict
- `422`: Invalid business operation
