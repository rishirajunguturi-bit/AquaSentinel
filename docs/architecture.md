# Architecture

AquaSentinel follows a layered full-stack architecture:

```mermaid
flowchart LR
    React["React (Vite)\nBootstrap, Router, Axios"] --> Security["Spring Security\nJWT & Role/Ownership Checks"]
    Security --> Controllers["Controllers\nREST API (/api/**)"]
    Controllers --> Services["Services\nBusiness Rules & Workflow"]
    Services --> Repositories["Repositories\nSpring Data JPA"]
    Repositories --> MySQL[("MySQL\naquasentinel")]
```
