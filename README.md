# AquaSentinel

Water Loss Reporting and Response system (Phase P1: Project Skeleton).

## Prerequisites
- Java 17+
- MySQL running locally
- Node.js 18+ and npm

## 1. Set Environment Variables (PowerShell)
Set your MySQL credentials in the PowerShell session before starting the backend (never hardcode passwords):

```powershell
$env:DB_USERNAME="root"
$env:DB_PASSWORD="your_mysql_password"
```

## 2. Run the Backend (`/backend`)
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```
The backend starts on `http://localhost:8080`.
Health check endpoint: `GET http://localhost:8080/api/health`

## 3. Run the Frontend (`/frontend`)
Copy `.env.example` (or create `frontend/.env` with `VITE_API_URL=http://localhost:8080`), then:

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