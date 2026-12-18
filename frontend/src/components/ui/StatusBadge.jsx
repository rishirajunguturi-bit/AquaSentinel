import { formatEnum } from '../../utils/formatters.js'

const STATUS_STYLES = {
  UP: 'bg-success',
  DOWN: 'bg-danger',
  OPEN: 'bg-secondary',
  TRIAGED: 'bg-warning text-dark',
  ASSIGNED: 'bg-success',
  ACCEPTED: 'bg-info text-dark',
  INSPECTING: 'bg-info text-dark',
  IN_PROGRESS: 'bg-primary',
  RESOLVED: 'bg-success',
  DUPLICATE: 'bg-secondary',
  REOPENED: 'bg-danger',
  LOW: 'bg-secondary',
  MEDIUM: 'bg-primary',
  HIGH: 'bg-warning text-dark',
  CRITICAL: 'bg-danger',
  REPORTER: 'bg-primary',
  COORDINATOR: 'bg-dark',
  TECHNICIAN: 'bg-info text-dark'
}

function StatusBadge({ status, className = '' }) {
  const badgeClass = STATUS_STYLES[status] || 'bg-secondary'
  return (
    <span className={`badge rounded-pill px-3 py-1 fw-medium ${badgeClass} ${className}`.trim()}>
      {formatEnum(status)}
    </span>
  )
}

export default StatusBadge
