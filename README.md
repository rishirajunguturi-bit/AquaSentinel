# AquaSentinel

Water Loss Reporting and Response platform with in-process ONNX ML verification, duplicate image matching, role-based administration, and Google Maps tracking.

## Prerequisites
- Java 17+
- MySQL running locally
- Node.js 18+ and npm

## 1. Set Environment Variables (PowerShell)
Set your MySQL credentials in the PowerShell session before starting the backend (never hardcode passwords):

```powershell
$env:DB_USERNAME="root"
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="aquasentinel-dev-secret-key-at-least-32-chars"
$env:SEED_COORDINATOR_PASSWORD="your_primary_coordinator_password"
$env:GOOGLE_MAPS_API_KEY="your_google_maps_api_key"
```

## 2. Run the Backend (`/backend`)
Copy `backend/src/main/resources/application.properties.example` to `backend/src/main/resources/application.properties` (and fill in your local DB password and Google Maps key), or configure root `.env` from `application.properties.example`:
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```
The backend starts on `http://localhost:8080`.
Health check endpoint: `GET http://localhost:8080/api/health`

## Mapping & Geocoding Architecture
- **Maps & Autocomplete (Frontend):** Google Maps JavaScript API (`@vis.gl/react-google-maps`) with Places API (New) `AutocompleteSuggestion` and Geocoding API across Report a Leak, Profile, issue detail pages, Analytics live map, and technician directions.
- **Google Maps Key:** Set `GOOGLE_MAPS_API_KEY` in `.env` or `app.google-maps-key` in `backend/src/main/resources/application.properties` (exposed cleanly to signed-in/page sessions via `GET /api/health/maps-key`), or `VITE_GOOGLE_MAPS_API_KEY` in `frontend/.env`.
- **Reverse-Geocode Fallback (Backend Adapter):** `GET /api/geo/reverse?lat=&lng=` serves as a server-side fallback if browser Geocoding API fails.

## 3. Run the Frontend (`/frontend`)
Copy `application.properties.example` to `.env` (for backend env vars) or create `frontend/.env` with `VITE_API_URL=http://localhost:8080`, then:

```powershell
cd frontend
npm install
npm run dev
```
The frontend starts on `http://localhost:5173` and displays the `/api/health` result.

## Documentation & Diagrams
- [Problem and Solution](docs/problem-and-solution.md)
- [Roles](docs/roles.md)
- [API Plan (Planned)](docs/api-plan.md)
- [Status Workflow](docs/workflow.md)
- [Architecture](docs/architecture.md)
- [ER Diagram](docs/er-diagram.png)
- [Tech Stack Flow](docs/techstack-flow.png)