# AquaSentinel

**Water Loss Reporting and Response Platform** with in-process ONNX ML leak verification, geospatial & visual duplicate detection, role-based administration, SLA monitoring, and Google Maps tracking.

---

## Key Capabilities

- **Citizen Leak Reporting & Tracking:** Submit water loss reports with photo evidence, interactive Google Maps pinpointing, address autocomplete, real-time status steppers, feedback, and issue reopening.
- **In-Process ONNX ML Verification:** Runs `aquasentinel_final.onnx` directly inside the Spring Boot backend via Microsoft ONNX Runtime (`1.20.0`) to score uploaded leak photos, plus `aquasentinel_mobilenetv3.onnx` embeddings for visual duplicate matching.
- **Geospatial & Visual Duplicate Detection:** Combines configurable radius matching (default `30m` geo / `150m` visual) with embedding similarity (`0.75` threshold) to flag and merge duplicate reports.
- **Role-Based Operations:** Dedicated portals and route guards for **Reporters (Citizens)**, **Service Coordinators**, **Field Technicians**, and **Admins**, including coordinator invitations and regional scoping.
- **Dispatch, SLA & Analytics:** Technician work-order assignment with turn-by-turn directions, automated workflow triage, scheduled SLA monitoring, and a live analytics map.
- **Mapping & Geocoding:** Uses `@vis.gl/react-google-maps` (Places API `AutocompleteSuggestion` + Geocoding API) on the frontend, backed by `GET /api/health/maps-key` and a server-side reverse-geocode fallback (`GET /api/geo/reverse?lat=&lng=`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Java 17, Spring Boot 3.4.5, Spring Security, JWT (`jjwt` 0.12.6), Spring Data JPA, MySQL, Microsoft ONNX Runtime 1.20.0, SpringDoc OpenAPI 2.8.5 |
| **Frontend** | React 19, Vite 6.2, React Router 7.4, Bootstrap 5.3, Axios, `@vis.gl/react-google-maps`, Lenis |
| **ML Models** | ONNX classifier (`dataset/aquasentinel_final.onnx`), MobileNetV3 embeddings (`docs/aquasentinel_mobilenetv3.onnx`), config (`dataset/model_config.json`) |

---

## Repository Structure

```text
AquaSentinel/
├── backend/                        # Spring Boot 3.4.5 REST API & ONNX ML service
│   ├── src/main/java/com/aquasentinel/
│   │   ├── config/                 # Security, CORS, data seeding, migrations
│   │   ├── controller/             # Auth, Issues, Coordinator, Technician, ML, Geo, Analytics, Admin
│   │   ├── service/                # Business logic, ONNX inference, SLA scheduler, workflows
│   │   ├── entity/ & repository/   # JPA entities & MySQL repositories
│   │   └── security/               # JWT filter & user details
│   └── src/main/resources/
│       └── application.properties.example
├── frontend/                       # React 19 + Vite SPA
│   └── src/
│       ├── api/                    # Axios client with JWT & 401 interceptors
│       ├── components/             # Layout shell, ProtectedRoute, reusable UI components
│       ├── context/                # AuthContext
│       ├── pages/                  # Citizen, Coordinator, Technician & Auth screens
│       └── styles/                 # Centralized design tokens & theme.css
├── dataset/                        # ONNX leak verifier model & model_config.json
├── docs/                           # Architecture, API plan, Postman collection, ER & flow diagrams
├── documentation/                  # Detailed frontend UI inventory, design system & user flows
└── application.properties.example    # Root environment variable template
```

---

## Prerequisites

- **Java 17+**
- **MySQL** running locally (schema `aquasentinel` is auto-created if missing)
- **Node.js 18+** and **npm**
- **Google Maps API Key** (optional for basic boot, required for interactive maps & autocomplete)

---

## Quick Start

### 1. Configure Environment Variables

You can either copy `application.properties.example` to `.env` in the `AquaSentinel/` root (automatically imported by Spring Boot) or export them in your PowerShell session:

```powershell
$env:DB_HOST="localhost"
$env:DB_PORT="3306"
$env:DB_NAME="aquasentinel"
$env:DB_USERNAME="root"
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="aquasentinel-dev-secret-key-at-least-32-chars"
$env:SEED_COORDINATOR_PASSWORD="your_primary_coordinator_password"
$env:GOOGLE_MAPS_API_KEY="your_google_maps_api_key"
```

> **Note:** Never hardcode credentials in tracked files. `backend/src/main/resources/application.properties.example` can also be copied to `backend/src/main/resources/application.properties` for local overrides.

### 2. Run the Backend (`backend/`)

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

- **Server URL:** `http://localhost:8080`
- **Health Check:** `GET http://localhost:8080/api/health`
- **OpenAPI / Swagger UI:** `http://localhost:8080/swagger-ui.html`

### 3. Run the Frontend (`frontend/`)

Create `frontend/.env` if you want to customize the API URL or Google Maps key:

```env
VITE_API_URL=http://localhost:8080
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key
```

Then install dependencies and start the Vite dev server:

```powershell
cd frontend
npm install
npm run dev
```

- **App URL:** `http://localhost:5173`

---

## Key Configuration Properties

Defined in `backend/src/main/resources/application.properties.example`:

| Variable / Property | Default | Purpose |
| :--- | :--- | :--- |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `3306` / `aquasentinel` | MySQL connection target |
| `DB_USERNAME` / `DB_PASSWORD` | `root` / — | MySQL credentials |
| `JWT_SECRET` | — | Signing key (32+ chars) for JWT auth |
| `JWT_EXPIRATION_MS` | `86400000` (24h) | JWT token lifetime |
| `SEED_COORDINATOR_PASSWORD` | — | Password for seeded coordinator account |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin |
| `GOOGLE_MAPS_API_KEY` | — | Server-configured Maps key (`/api/health/maps-key`) |
| `app.ml.uncertain-low-threshold` | `0.40` | Lower ML confidence boundary |
| `app.ml.positive-threshold` | `0.60` | Positive leak classification threshold |
| `app.ml.visual-duplicate-threshold` | `0.75` | Cosine similarity threshold for visual duplicates |
| `app.duplicate.radius-meters` | `30` | Geospatial duplicate search radius |

---

## Documentation & Diagrams

### System & Backend Docs (`docs/`)
- [Problem and Solution](docs/problem-and-solution.md)
- [Roles & Permissions](docs/roles.md)
- [Status Workflow](docs/workflow.md)
- [Architecture](docs/architecture.md)
- [API Plan](docs/api-plan.md)
- [Postman Collection](docs/AquaSentinel.postman_collection.json)
- [ER Diagram](docs/er-diagram.png)
- [Tech Stack Flow](docs/techstack-flow.png)

### Frontend UI Documentation (`documentation/`)
- [Frontend Documentation Index](documentation/README.md)
- [Screen Inventory](documentation/SCREEN_INVENTORY.md)
- [Design System](documentation/DESIGN_SYSTEM.md)
- [Component Inventory](documentation/COMPONENTS.md)
- [User Flows](documentation/USER_FLOWS.md)
- [Implementation Status](documentation/IMPLEMENTATION_STATUS.md)


### Frontend UI Documentation (`documentation/`)
- [Frontend Documentation Index](documentation/README.md)
- [Screen Inventory](documentation/SCREEN_INVENTORY.md)
- [Design System](documentation/DESIGN_SYSTEM.md)
- [Component Inventory](documentation/COMPONENTS.md)
- [User Flows](documentation/USER_FLOWS.md)
- [Implementation Status](documentation/IMPLEMENTATION_STATUS.md)