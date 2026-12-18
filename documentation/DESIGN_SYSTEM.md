# AquaSentinel — Design System & Colour Palette

All values below are extracted directly from `frontend/index.html`, `frontend/src/styles/theme.css`, and the Bootstrap `5.3.3` utility classes used across `frontend/src/`.

## 1. Exact Colour Palette

| Colour Name | Exact HEX / Value | CSS Variable / Token | Where Used | Screenshot Reference |
| :--- | :--- | :--- | :--- | :--- |
| Deep Navy (Sidebar) | `#102D46` | `--aqs-sidebar` | Left sidebar background (`COORDINATOR`, `TECHNICIAN`, `REPORTER`), Citizen hero banner background | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Sidebar Hover | `rgba(255, 255, 255, 0.08)` | `--aqs-sidebar-hover` | Sidebar `.nav-link:hover` background | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Primary Blue | `#0875A5` | `--aqs-primary`, `--aqs-sidebar-active` | Active sidebar nav pill, primary buttons (`.btn-aqua`, `.btn-aqs-primary`), brand icon background, `.aqs-id` issue links, stepper current dot, focus ring border | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Primary Blue Hover | `#065E86` | `--aqs-primary-hover` | `.btn-aqua:hover`, `.btn-aqs-primary:hover` | [issue-detail.png](./screenshots/coordinator/issue-detail.png) |
| Main Background | `#F5F7FA` | `--aqs-bg` | Page `body` background across all dashboards and forms | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Card Background | `#FFFFFF` | `--aqs-card` | `.aqs-card`, `.aqua-card`, `.aqs-kpi-card`, `.aqs-topbar`, `.aqs-citizen-navbar` | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Primary Text | `#172B3A` | `--aqs-text` | `body` text, headings, brand title, outline button text | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Secondary Text | `#64748B` | `--aqs-text-secondary` | Subtitles, `.aqs-section-label`, table headers, timestamps, `.text-aqs-secondary` | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Border | `#DCE3E9` | `--aqs-border` | Card borders, topbar/navbar bottom border, table row dividers, form input borders, dashed `.aqua-empty-state` border | [issue-detail.png](./screenshots/coordinator/issue-detail.png) |
| Light Blue | `#E8F3FA` | `--aqs-light-blue` | `.aqs-pill-primary` background, KPI icon container background, active assignment callout box, outline button hover | [issue-detail.png](./screenshots/coordinator/issue-detail.png) |
| Success | `#10B981` | `--aqs-success` | Stepper done connector/dot, hero live dot, hero stat top accent border | [landing-desktop.png](./screenshots/shared/landing-desktop.png) |
| Success Pill Bg / Text | `#ECFDF5` / `#047857` | `--aqs-success-bg` / `--aqs-success-text` | `.aqs-pill-success` (`ASSIGNED`, `RESOLVED`, `UP`, `TECHNICIAN`, `Auto-Triage Active`, `Radius: 30m`) | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Warning | `#F59E0B` | `--aqs-warning` | Duplicate candidate card border in `DuplicateDetectionPage`, star rating icon color | [duplicates.png](./screenshots/coordinator/duplicates.png) |
| Warning Pill Bg / Text | `#FFFBEB` / `#B45309` | `--aqs-warning-bg` / `--aqs-warning-text` | `.aqs-pill-warning` (`TRIAGED`, `DUPLICATE`, `HIGH`, `Pending Review`) | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Critical / Danger | `#DC3545` | `--aqs-critical` | High-priority / reopened KPI metric text | [sla.png](./screenshots/coordinator/sla.png) |
| Critical Pill Bg / Text | `#FEF2F2` / `#B91C1C` | `--aqs-critical-bg` / `--aqs-critical-text` | `.aqs-pill-critical` (`DOWN`, `REOPENED`, `CRITICAL`, `URGENT`, `Overdue`) | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Neutral Pill Bg / Text | `#F1F5F9` / `#64748B` | `.aqs-pill-neutral` | `OPEN`, `LOW`, `COORDINATOR`, distance pills | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Table Header Surface | `#F8FAFC` | `.aqs-table thead th` | Subtle tint for table header row & empty-state container | [dashboard-desktop.png](./screenshots/coordinator/dashboard-desktop.png) |
| Hero Gradient | `#0b4a56` → `#083b5c` → `#044a75` | `.aqs-hero-ref` | Full-bleed landing page hero background with radial `#10B981` (`0.16`) and `#14B8A6` (`0.22`) glows | [landing-desktop.png](./screenshots/shared/landing-desktop.png) |

## 2. Typography

- **Primary Font**: `'Inter', system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` (loaded from Google Fonts in `frontend/index.html` with weights `400, 500, 600, 700, 800`)
- **Monospace Font**: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (used by `.aqs-id` for issue IDs like `AQS-0001` and coordinates)
- **Scale & Weights**:
  - Hero Headline (`display-4 fw-bold`): Bootstrap `display-4` (`calc(1.475rem + 2.7vw)`), `font-weight: 700`, `line-height: 1.12`, `letter-spacing: -0.02em`
  - Topbar Page Title (`h5 fw-bold`): `1.25rem`, `700`
  - Card Section Title (`h6 fw-bold`): `1rem`, `700`
  - Body Copy: `0.9rem` (`14.4px`), `line-height: 1.5`
  - Table Cells: `0.84rem` (`13.4px`); Table Headers: `0.74rem` (`11.8px`), `600`
  - Section Labels (`.aqs-section-label`): `0.7rem`, `700`, uppercase, `letter-spacing: 0.07em`
  - Sidebar Group Labels (`.aqs-sidebar-group-label`): `0.68rem`, `700`, uppercase, `letter-spacing: 0.08em`, `rgba(255,255,255,0.45)`
  - Buttons (`.btn-aqs-primary`, `.btn-aqs-outline`): `0.84rem`, `600` (primary) / `500` (outline)

## 3. Spacing, Radius & Elevation

- **Border Radius**:
  - Cards (`.aqs-card`, `.aqua-card`, `.aqs-kpi-card`): `12px` (`--aqs-radius`)
  - Buttons, Nav Links, Form Inputs: `8px` (`--aqs-radius-sm`)
  - Pills / Status Badges (`.aqs-pill`): `999px`
  - Brand Icon Box (`.aqs-brand-icon`): `10px` (`36px × 36px` in sidebar, `32px × 32px` in navbar)
- **Shadows**:
  - Default Card (`--aqs-shadow`): `0 1px 3px rgba(16, 45, 70, 0.05), 0 1px 2px rgba(16, 45, 70, 0.04)`
  - Hover KPI Card (`--aqs-shadow-hover`): `0 4px 12px rgba(16, 45, 70, 0.08)`
  - Primary Hero CTA (`.aqs-hero-cta-primary`): `0 10px 24px -6px rgba(8, 117, 165, 0.6)`
- **Grid & Layout**:
  - Bootstrap 12-column responsive grid (`row g-3`, `row g-4`)
  - Sidebar width on desktop (`>= 992px`): `248px` sticky (`height: 100vh`)
  - Topbar padding: `0.9rem 1.5rem`; Main content padding: `p-3 p-md-4` (`1rem` mobile, `1.5rem` tablet/desktop)

## 4. Icons, Breakpoints & Animations

- **Icons**: Custom inline SVGs in `frontend/src/components/ui/Icons.jsx` (`strokeWidth="2"`, `strokeLinecap="round"`, `strokeLinejoin="round"`). Sizes: `14px–19px`.
- **Responsive Breakpoints** (Bootstrap 5 + custom media queries in `theme.css`):
  - `< 992px`: `.aqs-shell` stacks vertically (sidebar renders above main content); hero team portrait stacks below hero copy.
  - `>= 992px`: `.aqs-shell` switches to horizontal flex row with `248px` sticky left sidebar.
  - `576px` (`sm`), `768px` (`md`), `1200px` (`xl`): Standard Bootstrap grid columns (`col-6 col-md-4 col-xl-2` for Coordinator KPIs).
- **Animations (`theme.css`)**:
  - `aquaPageEnter`: `0.22s ease-out` fade + `6px` upward slide on route change.
  - `aqsWaveSlide`: `18s` (slow) and `12s` reverse (fast) horizontal wave translation at bottom of landing hero.
  - `aqsFloatUp`: `7s–10s` floating droplet particle rise on landing hero.
