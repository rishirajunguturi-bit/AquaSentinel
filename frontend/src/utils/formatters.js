const ENUM_TOKENS = [
  'PUBLIC_TAP_LEAK',
  'PIPE_BURST',
  'TANK_OVERFLOW',
  'WATER_WASTAGE',
  'OTHER',
  'IN_PROGRESS',
  'OPEN',
  'TRIAGED',
  'ASSIGNED',
  'ACCEPTED',
  'INSPECTING',
  'RESOLVED',
  'DUPLICATE',
  'REOPENED',
  'LOW',
  'MEDIUM',
  'HIGH',
  'CRITICAL',
  'REPORTER',
  'COORDINATOR',
  'TECHNICIAN',
  'NORMAL',
  'URGENT',
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'FIRST_WARNING',
  'FINAL_WARNING',
  'PERMANENT_BAN',
  'PENDING_VERIFICATION',
  'REWORK_REQUIRED',
  'APPROVED_GENUINE',
  'CONFIRMED_FAKE'
]

export function formatEnum(value) {
  if (!value) return ''
  const lower = String(value).replace(/_/g, ' ').toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export function formatIssueId(id) {
  if (id === null || id === undefined) return ''
  return `AQS-${String(id).padStart(4, '0')}`
}

export function formatNotificationMessage(message) {
  if (!message) return ''
  let formatted = message
    .replace(/\bWork\s+Order\s+#(\d+)/gi, (_, n) => `Work Order #${n}`)
    .replace(/\bIssue\s+#(\d+)/gi, (_, n) => formatIssueId(n))
    .replace(/(?<!Work Order\s)#(\d+)/gi, (_, n) => formatIssueId(n))
  for (const token of ENUM_TOKENS) {
    const regex = new RegExp(`\\b${token}\\b`, 'g')
    formatted = formatted.replace(regex, formatEnum(token))
  }
  return formatted
}

export function formatIssueAge(startDate, endDate = null) {
  if (!startDate) return '—'
  const startMs = new Date(startDate).getTime()
  const endMs = endDate ? new Date(endDate).getTime() : Date.now()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return '—'

  const diffMinutes = Math.max(0, Math.floor((endMs - startMs) / 60000))
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m`

  const totalHours = Math.floor(diffMinutes / 60)
  const remMinutes = diffMinutes % 60
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`
  }

  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`
}
