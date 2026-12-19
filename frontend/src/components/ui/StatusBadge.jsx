import { formatEnum } from '../../utils/formatters.js'

const PILL_STYLES = {
  UP: 'aqs-pill-success',
  DOWN: 'aqs-pill-critical',
  OPEN: 'aqs-pill-neutral',
  TRIAGED: 'aqs-pill-warning',
  ASSIGNED: 'aqs-pill-success',
  ACCEPTED: 'aqs-pill-primary',
  INSPECTING: 'aqs-pill-primary',
  IN_PROGRESS: 'aqs-pill-primary',
  REWORK_REQUIRED: 'aqs-pill-critical',
  RESOLVED: 'aqs-pill-success',
  DUPLICATE: 'aqs-pill-warning',
  REOPENED: 'aqs-pill-critical',
  LOW: 'aqs-pill-neutral',
  MEDIUM: 'aqs-pill-primary',
  HIGH: 'aqs-pill-warning',
  CRITICAL: 'aqs-pill-critical',
  URGENT: 'aqs-pill-critical',
  NORMAL: 'aqs-pill-neutral',
  OVERDUE: 'aqs-pill-critical',
  REPORTER: 'aqs-pill-primary',
  COORDINATOR: 'aqs-pill-neutral',
  TECHNICIAN: 'aqs-pill-success',
  ACTIVE: 'aqs-pill-success',
  SUSPENDED: 'aqs-pill-warning',
  BANNED: 'aqs-pill-critical',
  FIRST_WARNING: 'aqs-pill-warning',
  FINAL_WARNING: 'aqs-pill-critical',
  PERMANENT_BAN: 'aqs-pill-critical',
  PENDING_VERIFICATION: 'aqs-pill-warning',
  APPROVED_GENUINE: 'aqs-pill-success',
  CONFIRMED_FAKE: 'aqs-pill-critical',
  PENDING: 'aqs-pill-warning',
  USED: 'aqs-pill-success',
  REVOKED: 'aqs-pill-critical',
  EXPIRED: 'aqs-pill-neutral'
}

const DEFAULT_LABELS = {
  PENDING_VERIFICATION: 'Pending Coordinator Verification',
  REWORK_REQUIRED: 'Rework Required'
}

function StatusBadge({ status, label, className = '' }) {
  const pillClass = PILL_STYLES[status] || 'aqs-pill-neutral'
  return (
    <span className={`aqs-pill ${pillClass} ${className}`.trim()}>
      {label || DEFAULT_LABELS[status] || formatEnum(status)}
    </span>
  )
}

export default StatusBadge
