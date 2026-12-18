# Roles

| Role | Responsibilities | How the Account is Created |
| :--- | :--- | :--- |
| **REPORTER** | Submit, track, give feedback, reopen own issues | Self sign-up (no access code required) |
| **COORDINATOR** | Review, prioritise, merge duplicates, assign, analytics, export | Seed data only (log in at `/coordinator/login`) |
| **TECHNICIAN** | See and update only own work orders, submit resolution | Seed data or sign-up with `TECHNICIAN_INVITE_CODE` |

> **Rules:**
> - Coordinator registration is blocked (`403 Forbidden`), even via API/Postman.
> - Technician registration requires `TECHNICIAN_INVITE_CODE` (`403` if wrong, missing, or unconfigured).
> - Login requires selecting a role (or using `/coordinator/login` for Coordinators); a mismatch with the database role returns a generic `401`.
> - The JWT role always comes from the database.
