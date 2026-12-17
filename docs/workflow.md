# Issue Status Workflow

Enforced in the service layer. Any transition not listed below returns `409`. Every change writes one `IssueEvent` in the same transaction (`IssueEvent` rows are never edited or deleted).

## Allowed Transitions

| From | To | Who |
| :--- | :--- | :--- |
| `(new)` | `OPEN` | Reporter |
| `OPEN`, `REOPENED` | `TRIAGED` | Coordinator |
| `OPEN`, `TRIAGED`, `REOPENED` | `DUPLICATE` | Coordinator |
| `TRIAGED` | `ASSIGNED` | Coordinator |
| `ASSIGNED` | `ACCEPTED` | Assigned technician |
| `ACCEPTED` | `INSPECTING` | Assigned technician |
| `INSPECTING` | `IN_PROGRESS` | Assigned technician |
| `IN_PROGRESS` | `RESOLVED` | Assigned technician (via resolution endpoint only) |
| `RESOLVED` | `REOPENED` | Reporter who owns it |

## Workflow Diagram

```mermaid
stateDiagram-v2
    [*] --> OPEN : Reporter submits
    OPEN --> TRIAGED : Coordinator
    OPEN --> DUPLICATE : Coordinator
    TRIAGED --> DUPLICATE : Coordinator
    TRIAGED --> ASSIGNED : Coordinator
    ASSIGNED --> ACCEPTED : Assigned Technician
    ACCEPTED --> INSPECTING : Assigned Technician
    INSPECTING --> IN_PROGRESS : Assigned Technician
    IN_PROGRESS --> RESOLVED : Assigned Technician (resolution endpoint)
    RESOLVED --> REOPENED : Owning Reporter
    REOPENED --> TRIAGED : Coordinator
    REOPENED --> DUPLICATE : Coordinator
```
