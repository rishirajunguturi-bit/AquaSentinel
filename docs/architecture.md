# Architecture

AquaSentinel follows a layered full-stack architecture:

```mermaid
flowchart LR
    React["React (Vite)\nBootstrap, Router, Axios, Google Maps"] --> Security["Spring Security\nJWT & Role/Ownership Checks"]
    Security --> Controllers["Controllers\nREST API (/api/**)"]
    Controllers --> Services["Services\nBusiness Rules, Workflow & Geo Adapter"]
    Services --> Repositories["Repositories\nSpring Data JPA"]
    Repositories --> MySQL[("MySQL\naquasentinel")]
```

## Mapping & Geo Adapter Notes
- Frontend renders maps and India-restricted address autocomplete via `@vis.gl/react-google-maps` (Maps JavaScript API, Places API (New), Geocoding API), with backend `GET /api/geo/reverse` as automatic reverse-geocode fallback.
