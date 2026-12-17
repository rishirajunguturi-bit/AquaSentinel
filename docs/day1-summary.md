# AquaSentinel — Day 1 Implementation Summary (Phases P1–P4)

This guide explains everything built on **Day 1** in simple terms, along with answers to the key questions for your architecture walkthrough.

---

## Phase P1: Project Skeleton (Backend + Frontend + MySQL)

### What Was Built
- **Backend (`/backend`):** A Spring Boot 3.4.5 (Java 17) application connected to a MySQL database named `aquasentinel`.
  - `GET /api/health` runs a real SQL check (`SELECT 1`) against MySQL and returns `{"status":"UP","database":"UP"}` only if the database responds.
  - `CorsConfig` allows requests only from the local React app (`http://localhost:5173`).
- **Frontend (`/frontend`):** A React + Vite app using Bootstrap, React Router, and Axios.
  - The Home page calls `GET /api/health` and shows **Loading**, **Error**, or **UP** status.
- **Repo Setup:** `.gitignore` (hides `.env`, `*.pdf`, `target/`, `node_modules/`), `.env.example`, and `README.md` with run steps.

### Beginner Q&A
1. **Why run `SELECT 1` in `/api/health` instead of just returning `{"status":"UP"}`?**
   - Returning a hardcoded `"UP"` only proves the Java server is running. Running `SELECT 1` proves the backend can actually talk to MySQL.
2. **Why read `DB_USERNAME` and `DB_PASSWORD` from environment variables?**
   - So passwords are never saved in code or pushed to GitHub. Anyone running the app sets their own local credentials.
3. **What happens if `CorsConfig` doesn't allow `http://localhost:5173`?**
   - The browser blocks React (`localhost:5173`) from reading responses from Spring Boot (`localhost:8080`) due to the Same-Origin Policy.

---

## Phase P2: Documentation (`/docs`)

### What Was Built
Created 5 contract-aligned docs in `/docs` and linked them in `README.md`:
- `problem-and-solution.md`: The water-loss reporting problem, AquaSentinel solution, SDG 6 & 11, and out-of-scope items.
- `roles.md`: `REPORTER`, `COORDINATOR`, and `TECHNICIAN` responsibilities and how accounts are created.
- `api-plan.md`: All planned REST endpoints (marked as planned, not yet built).
- `workflow.md`: Allowed issue status transitions + Mermaid state diagram.
- `architecture.md`: Mermaid diagram showing `React > Spring Security > Controllers > Services > Repositories > MySQL`.

---

## Phase P3: Authentication & Roles

### What Was Built
- **Backend:**
  - `User` entity (`users` table) with `REPORTER`, `COORDINATOR`, and `TECHNICIAN` roles.
  - `DataSeeder` automatically creates 1 Coordinator and 2 Technicians on startup using passwords from environment variables.
  - `Spring Security` + `BCrypt` + `JWT` (`JwtService`, `JwtAuthenticationFilter`): passwords are hashed with BCrypt, and logins return a signed JWT token with an expiry time.
  - `POST /api/auth/register` always creates a `REPORTER` (ignoring any role sent by the client).
  - `POST /api/auth/login` verifies credentials and returns the JWT + user info.
- **Frontend:**
  - `axiosClient` automatically attaches `Authorization: Bearer <token>` to every request.
  - `LoginPage`, `RegisterPage`, `ProtectedRoute`, and simple dashboards for each role.

### Beginner Q&A
1. **Why does `/api/auth/register` ignore any `role` sent by the client?**
   - Security: otherwise anyone could send `"role": "COORDINATOR"` and give themselves admin/coordinator powers.
2. **What is the difference between `401 Unauthorized` and `403 Forbidden`?**
   - `401` means *"We don't know who you are"* (missing, invalid, or expired token).
   - `403` means *"We know who you are, but your role isn't allowed to do this."*
3. **Why hash passwords with BCrypt instead of storing plain text?**
   - If the database is ever leaked, attackers cannot read users' real passwords. BCrypt also adds a random salt so identical passwords produce different hashes.

---

## Phase P4: Database Entities & Repositories

### What Was Built
Created the remaining 7 MySQL tables (via JPA entities), 3 enums, and 7 Spring Data JPA repositories:
- **Enums:** `IssueStatus`, `IssueCategory`, `Priority`.
- **Entities:**
  - `WaterIssue` (`water_issue`): The core water-loss report, with GPS coordinates, status, priority, `@Version` for concurrency, and indexes for fast filtering.
  - `IssueMedia` (`issue_media`): Photos attached to an issue.
  - `WorkOrder` (`work_order`): A repair job assigned by a coordinator to a technician.
  - `IssueEvent` (`issue_event`): An immutable audit log of every status change.
  - `Resolution` (`resolution`): The technician's repair notes, timestamp, and evidence photo (one per work order).
  - `Feedback` (`feedback`): The reporter's 1–5 rating and comment after resolution.
  - `Notification` (`notification`): In-app alerts for users.

### Beginner Q&A
1. **Why does `WaterIssue` have a `@Version` field?**
   - It enables optimistic locking. If two coordinators try to assign the same issue at the exact same time, the second one gets a `409 Conflict` instead of overwriting the first one's work.
2. **Why does `feedback` have a unique constraint on `(issue_id, cycle)` instead of just `issue_id`?**
   - Because an issue can be reopened (`reopen_count` increases). Each resolution cycle gets its own feedback, so `(issue_id, cycle)` allows one feedback per cycle.
3. **Why does `work_order` allow multiple rows per `issue_id`?**
   - If a resolved issue is reopened, a new work order is created for the new repair while keeping the old work order as history.
