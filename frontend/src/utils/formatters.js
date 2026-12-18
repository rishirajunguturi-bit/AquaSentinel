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
  'REPORTER',
  'COORDINATOR',
  'TECHNICIAN',
  'NORMAL',
  'URGENT'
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
    .replace(/\bIssue\s+#(\d+)/gi, (_, n) => formatIssueId(n))
    .replace(/#(\d+)/g, (_, n) => formatIssueId(n))
  for (const token of ENUM_TOKENS) {
    const regex = new RegExp(`\\b${token}\\b`, 'g')
    formatted = formatted.replace(regex, formatEnum(token))
  }
  return formatted
}
