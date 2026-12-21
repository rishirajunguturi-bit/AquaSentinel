import { useMemo, useState } from 'react'
import StatusBadge from './StatusBadge.jsx'
import { IconAlertTriangle, IconCheck } from './Icons.jsx'

function formatDelta(prevIso, currentIso) {
  if (!prevIso || !currentIso) return null
  const diffSec = Math.max(0, Math.round((new Date(currentIso) - new Date(prevIso)) / 1000))
  if (diffSec < 5) return null
  if (diffSec < 60) return `+${diffSec}s`
  const mins = Math.floor(diffSec / 60)
  const secs = diffSec % 60
  if (mins < 60) return secs > 0 ? `+${mins}m ${secs}s` : `+${mins}m`
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  if (hrs < 24) return remMins > 0 ? `+${hrs}h ${remMins}m` : `+${hrs}h`
  const days = Math.floor(hrs / 24)
  const remHrs = hrs % 24
  return remHrs > 0 ? `+${days}d ${remHrs}h` : `+${days}d`
}

function formatTrackTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `${date}, ${time}`
}

function describeMilestone(ev) {
  const note = String(ev?.note || '')
  const status = ev?.newStatus || 'OPEN'

  if (/ml leakage check/i.test(note) || /ml review/i.test(note)) {
    return { title: 'AI Leakage Verification', tone: 'done' }
  }
  if (/auto-triaged/i.test(note) || status === 'TRIAGED') {
    return { title: 'Issue Triaged & Prioritized', tone: 'done' }
  }
  if (/auto-assigned/i.test(note) || status === 'ASSIGNED') {
    return { title: 'Technician Assigned', tone: 'done' }
  }
  if (status === 'ACCEPTED') {
    return { title: 'Job Accepted by Technician', tone: 'done' }
  }
  if (status === 'INSPECTING') {
    return { title: 'Site Inspection Started', tone: 'done' }
  }
  if (status === 'IN_PROGRESS') {
    return { title: 'Pipe Repair In Progress', tone: 'done' }
  }
  if (status === 'PENDING_VERIFICATION') {
    return { title: 'Pending Coordinator Verification', tone: 'warning' }
  }
  if (status === 'REWORK_REQUIRED') {
    return { title: 'Rework Required', tone: 'danger' }
  }
  if (status === 'RESOLVED') {
    return { title: 'Repair Verified & Resolved', tone: 'success' }
  }
  if (status === 'DUPLICATE') {
    return { title: 'Marked as Duplicate', tone: 'neutral' }
  }
  if (status === 'REOPENED') {
    return { title: 'Issue Reopened', tone: 'danger' }
  }
  return { title: 'Leak Reported', tone: 'done' }
}

function formatShortNote(note) {
  return String(note || '')
    .replace(/\bIssue\s+#(\d+)/gi, (_, n) => `AQS-${String(n).padStart(4, '0')}`)
}

function StatusTimeline({ events = [] }) {
  const [newestFirst, setNewestFirst] = useState(false)

  const enriched = useMemo(() => {
    const chronological = [...(events || [])].sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
    )
    const mapped = chronological.map((ev, idx) => {
      const prev = idx > 0 ? chronological[idx - 1] : null
      return {
        ev,
        meta: describeMilestone(ev),
        delta: prev ? formatDelta(prev.createdAt, ev.createdAt) : null,
        isCurrent: idx === chronological.length - 1
      }
    })
    return newestFirst ? [...mapped].reverse() : mapped
  }, [events, newestFirst])

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h2 className="h6 fw-bold mb-0">Status &amp; Activity Timeline</h2>
          {enriched.length > 0 && (
            <span className="aqs-pill aqs-pill-neutral">{enriched.length} updates</span>
          )}
        </div>
        {enriched.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-aqs-outline py-1"
            onClick={() => setNewestFirst((v) => !v)}
          >
            {newestFirst ? 'Newest first' : 'Oldest first'}
          </button>
        )}
      </div>

      {enriched.length === 0 ? (
        <p className="text-aqs-secondary mb-0 small">No tracking updates recorded yet.</p>
      ) : (
        <div className="aqs-order-track">
          {enriched.map(({ ev, meta, delta, isCurrent }) => {
            const isDanger = meta.tone === 'danger'
            const isSuccess = meta.tone === 'success'
            const stepTone = isCurrent
              ? isDanger
                ? 'is-current-danger'
                : isSuccess
                  ? 'is-current-success'
                  : 'is-current'
              : 'is-done'

            return (
              <div key={ev.id} className={`aqs-order-step ${stepTone}`}>
                <div className="aqs-order-marker" aria-hidden="true">
                  {isCurrent && isDanger ? (
                    <IconAlertTriangle size={11} />
                  ) : isCurrent ? (
                    <span className="aqs-order-inner-dot" />
                  ) : (
                    <IconCheck size={11} />
                  )}
                </div>

                <div className="aqs-order-content">
                  <div className="d-flex justify-content-between align-items-baseline gap-2 flex-wrap">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span
                        className="fw-semibold"
                        style={{
                          fontSize: '0.86rem',
                          color: isCurrent && isDanger ? 'var(--aqs-critical-text)' : '#092D40'
                        }}
                      >
                        {meta.title}
                      </span>
                      <StatusBadge status={ev.newStatus} />
                    </div>
                    <div className="d-flex align-items-center gap-2 flex-shrink-0">
                      {delta && <span className="aqs-vtimeline-delta">{delta}</span>}
                      <span className="text-aqs-secondary" style={{ fontSize: '0.74rem' }}>
                        {formatTrackTime(ev.createdAt)}
                      </span>
                    </div>
                  </div>
                  <div className="text-aqs-secondary mt-1" style={{ fontSize: '0.8rem' }}>
                    {formatShortNote(ev.note)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default StatusTimeline
