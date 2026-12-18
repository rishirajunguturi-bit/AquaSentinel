const STATUS_STYLES = {
  UP: 'bg-success',
  DOWN: 'bg-danger',
  OPEN: 'bg-primary',
  TRIAGED: 'bg-info text-dark',
  ASSIGNED: 'bg-warning text-dark',
  ACCEPTED: 'bg-info text-dark',
  INSPECTING: 'bg-info text-dark',
  IN_PROGRESS: 'bg-primary',
  RESOLVED: 'bg-success',
  DUPLICATE: 'bg-secondary',
  REOPENED: 'bg-danger',
  REPORTER: 'bg-primary',
  COORDINATOR: 'bg-dark',
  TECHNICIAN: 'bg-info text-dark'
}

function StatusBadge({ status, className = '' }) {
  const badgeClass = STATUS_STYLES[status] || 'bg-secondary'
  return <span className={`badge ${badgeClass} ${className}`.trim()}>{status}</span>
}

export default StatusBadge
