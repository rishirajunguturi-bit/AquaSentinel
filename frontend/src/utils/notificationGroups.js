import { formatIssueId, formatNotificationMessage } from './formatters.js'

export function extractNotificationMeta(notification) {
  const raw = String(notification?.message || '')
  const issueMatch = raw.match(/\bIssue\s+#(\d+)\b/i)
  const woMatch = raw.match(/\bWork\s+Order\s+#(\d+)\b/i)

  const issueId = notification?.issueId ?? (issueMatch ? Number(issueMatch[1]) : null)
  const workOrderId = notification?.workOrderId ?? (woMatch ? Number(woMatch[1]) : null)

  return { issueId, workOrderId }
}

export function formatThreadStepMessage(message) {
  let text = formatNotificationMessage(message || '')
  // Clean redundant leading ID prefixes inside an already issue-grouped thread
  text = text
    .replace(/^Update on AQS-\d+:\s*/i, '')
    .replace(/^AQS-\d+\s+status updated to\s+/i, 'Status: ')
    .replace(/^Your report AQS-\d+\s+was\s+/i, 'Report ')
    .replace(/^AQS-\d+\s+submitted\s*\(([^)]+)\)\.?$/i, 'Submitted ($1)')
    .replace(/^AQS-\d+\s+/i, '')
    .trim()

  if (!text) return formatNotificationMessage(message || '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function groupNotificationsByIssue(notifications, userRole) {
  const map = new Map()

  for (const n of notifications || []) {
    const { issueId, workOrderId } = extractNotificationMeta(n)
    const key = issueId
      ? `issue-${issueId}`
      : workOrderId
        ? `wo-${workOrderId}`
        : 'general'

    const title = issueId
      ? formatIssueId(issueId)
      : workOrderId
        ? `Work Order #${workOrderId}`
        : 'Account & System Updates'

    let linkTo = null
    if (userRole === 'COORDINATOR' && issueId) {
      linkTo = `/coordinator/issues/${issueId}`
    } else if (userRole === 'REPORTER' && issueId) {
      linkTo = `/reporter/issues/${issueId}`
    } else if (userRole === 'TECHNICIAN' && workOrderId) {
      linkTo = `/technician/work-orders/${workOrderId}`
    }

    let bucket = map.get(key)
    if (!bucket) {
      bucket = {
        key,
        issueId,
        workOrderId,
        title,
        linkTo,
        items: [],
        unreadCount: 0,
        latestAt: n.createdAt
      }
      map.set(key, bucket)
    } else {
      if (!bucket.linkTo && linkTo) bucket.linkTo = linkTo
      if (!bucket.workOrderId && workOrderId) bucket.workOrderId = workOrderId
    }

    bucket.items.push(n)
    if (!n.read) bucket.unreadCount += 1
    if (new Date(n.createdAt) > new Date(bucket.latestAt)) {
      bucket.latestAt = n.createdAt
    }
  }

  const blocks = Array.from(map.values())
  // Order blocks newest-activity first, and inside each issue block order chronological (oldest -> newest)
  blocks.sort((a, b) => new Date(b.latestAt) - new Date(a.latestAt))
  for (const block of blocks) {
    block.items.sort((a, b) => {
      const diff = new Date(a.createdAt) - new Date(b.createdAt)
      return diff !== 0 ? diff : (a.id || 0) - (b.id || 0)
    })
  }
  return blocks
}
