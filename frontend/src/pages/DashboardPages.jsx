import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import StatusDropdown from '../components/ui/StatusDropdown.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconClock,
  IconCopy,
  IconCpu,
  IconFileText
} from '../components/ui/Icons.jsx'
import {
  formatEnum,
  formatIssueAge,
  formatIssueId,
  formatNotificationMessage
} from '../utils/formatters.js'
import {
  formatThreadStepMessage,
  groupNotificationsByIssue
} from '../utils/notificationGroups.js'

function ColoredNotificationText({ message }) {
  const text = formatNotificationMessage(message)
  const parts = text.split(/(Resolved|In progress|Inspecting|Accepted|Assigned|Triaged|Duplicate|Reopened|Overdue)/gi)
  const colorMap = {
    resolved: 'text-success fw-semibold',
    accepted: 'text-success fw-semibold',
    assigned: 'text-success fw-semibold',
    'in progress': 'text-primary fw-semibold',
    inspecting: 'text-info fw-semibold',
    triaged: 'text-warning fw-semibold',
    duplicate: 'text-secondary fw-semibold',
    reopened: 'text-danger fw-semibold',
    overdue: 'text-danger fw-semibold'
  }
  return (
    <>
      {parts.map((part, idx) => {
        const cls = colorMap[part.toLowerCase()]
        return cls ? (
          <span key={idx} className={cls}>
            {part}
          </span>
        ) : (
          <span key={idx}>{part}</span>
        )
      })}
    </>
  )
}

export function ReporterDashboard() {
  const [issues, setIssues] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notifications, setNotifications] = useState([])
  const [expandedNotifKeys, setExpandedNotifKeys] = useState({})
  const [strikeProfile, setStrikeProfile] = useState(null)

  async function loadIssues(currentPage, currentStatus) {
    try {
      setLoading(true)
      setError(null)
      const params = { page: currentPage, size: 10 }
      if (currentStatus) params.status = currentStatus
      const res = await axiosClient.get('/api/issues/mine', { params })
      setIssues(res.data.content || [])
      setTotalPages(res.data.totalPages || 0)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your issues')
    } finally {
      setLoading(false)
    }
  }

  async function loadNotifications() {
    try {
      const [notifRes, profRes] = await Promise.all([
        axiosClient.get('/api/notifications').catch(() => null),
        axiosClient.get('/api/users/me/profile').catch(() => null)
      ])
      if (notifRes?.data) setNotifications(notifRes.data || [])
      if (profRes?.data) setStrikeProfile(profRes.data)
    } catch {
      // Ignore notification fetch error
    }
  }

  useEffect(() => {
    loadIssues(page, statusFilter)
  }, [page, statusFilter])

  useEffect(() => {
    loadNotifications()
  }, [])

  async function markBlockRead(block) {
    const unread = (block?.items || []).filter((n) => !n.read)
    if (unread.length === 0) return
    await Promise.all(unread.map((n) => axiosClient.patch(`/api/notifications/${n.id}/read`)))
    window.dispatchEvent(new Event('notifications-updated'))
    loadNotifications()
  }

  const notificationBlocks = groupNotificationsByIssue(notifications, 'REPORTER')

  function toggleNotifBlock(key) {
    setExpandedNotifKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <PageContainer
      title="Citizen Water-Loss Portal"
      subtitle="Track your reported water leaks and community repair updates"
      headerRight={
        <Link to="/reporter/report" className="btn btn-aqua">
          + Report Water Leakage
        </Link>
      }
    >
      <div className="aqua-hero p-4 mb-4 shadow-sm">
        <div className="aqs-section-label mb-1" style={{ color: 'rgba(255,255,255,0.68)' }}>
          Citizen &amp; Reporter Portal
        </div>
        <h2 className="h5 fw-bold mb-2">Report &amp; Track Community Water Loss</h2>
        <div className="row g-2 small" style={{ color: 'rgba(255,255,255,0.84)' }}>
          <div className="col-md-4">1. Snap &amp; Pin Location on Google Maps</div>
          <div className="col-md-4">2. Automated Triage &amp; Technician Dispatch</div>
          <div className="col-md-4">3. Live Timeline &amp; Resolution Feedback</div>
        </div>
      </div>

      {strikeProfile && strikeProfile.violationCount > 0 && (
        <Alert variant={strikeProfile.violationCount >= 2 ? 'danger' : 'warning'} className="mb-4">
          <div className="fw-bold mb-1">
            {strikeProfile.violationCount >= 2
              ? `FINAL WARNING (Strike ${strikeProfile.violationCount}/3)`
              : `First Warning (Strike ${strikeProfile.violationCount}/3)`}
          </div>
          <div className="small">
            One or more photo submissions were verified as fake or non-leakage images. Reaching 3 verified strikes results in a permanent ban.
          </div>
          {strikeProfile.warnings?.length > 0 && (
            <ul className="mb-0 mt-2 ps-3 small">
              {strikeProfile.warnings.slice(0, 3).map((w) => (
                <li key={w.id}>
                  <strong>{formatEnum(w.warningLevel)}</strong> on {formatIssueId(w.issueId)}
                  {w.reason ? `: ${w.reason}` : ''}
                </li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      <div className="row g-4">
        <div className="col-lg-8">
          <Card>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <h2 className="h6 fw-bold mb-0">My Reported Issues</h2>
              <StatusDropdown
                value={statusFilter}
                onChange={(val) => {
                  setPage(0)
                  setStatusFilter(val)
                }}
                options={[
                  '',
                  'OPEN',
                  'TRIAGED',
                  'ASSIGNED',
                  'IN_PROGRESS',
                  'PENDING_VERIFICATION',
                  'REWORK_REQUIRED',
                  'RESOLVED',
                  'REOPENED'
                ]}
              />
            </div>

            {loading && <Loader message="Loading your issues..." />}
            {error && <Alert variant="danger">{error}</Alert>}

            {!loading && !error && issues.length === 0 && (
              <EmptyState
                title="No reports found"
                description="Submit a water-loss report to start tracking repairs."
              />
            )}

            {!loading && !error && issues.length > 0 && (
              <>
                <div className="table-responsive">
                  <table className="table table-hover align-middle aqs-table mb-0">
                    <thead>
                      <tr>
                        <th>Issue</th>
                        <th>Category</th>
                        <th>Address</th>
                        <th>Severity</th>
                        <th>Age</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issues.map((issue) => (
                        <tr key={issue.id}>
                          <td>
                            <Link to={`/reporter/issues/${issue.id}`} className="aqs-id text-decoration-none">
                              {formatIssueId(issue.id)}
                            </Link>
                          </td>
                          <td>{formatEnum(issue.category)}</td>
                          <td className="text-aqs-secondary">{issue.address}</td>
                          <td>
                            {issue.severity ? <StatusBadge status={issue.severity} /> : '—'}
                          </td>
                          <td
                            className="text-aqs-secondary text-nowrap"
                            title={issue.createdAt ? `Reported: ${new Date(issue.createdAt).toLocaleString()}` : ''}
                          >
                            {formatIssueAge(issue.createdAt)}
                          </td>
                          <td>
                            <StatusBadge status={issue.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="d-flex justify-content-between align-items-center mt-3">
                    <Button
                      variant="outline"
                      className="btn-sm"
                      disabled={page === 0}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <span className="small text-aqs-secondary">
                      Page {page + 1} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      className="btn-sm"
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>

        <div className="col-lg-4">
          <Card>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h6 fw-bold mb-0">Notifications</h2>
              <Link to="/notifications" className="small text-decoration-none">
                Open Inbox
              </Link>
            </div>
            {notificationBlocks.length === 0 ? (
              <p className="text-aqs-secondary small mb-0">No notifications yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {notificationBlocks.slice(0, 5).map((block) => {
                  const isExpanded = Boolean(expandedNotifKeys[block.key])
                  return (
                    <div
                      key={block.key}
                      className="rounded border overflow-hidden"
                      style={{
                        borderColor: block.unreadCount > 0 ? 'var(--aqs-primary)' : 'var(--aqs-border)',
                        backgroundColor: block.unreadCount > 0 ? '#F8FBFD' : '#FFFFFF'
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => toggleNotifBlock(block.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleNotifBlock(block.key)
                          }
                        }}
                        className="p-2 px-3 d-flex justify-content-between align-items-center gap-2"
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                      >
                        <div className="d-flex align-items-center gap-2 min-w-0">
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{
                              color: '#0875A5',
                              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                              transition: 'transform 0.18s ease',
                              flexShrink: 0
                            }}
                          >
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                          <span className="aqs-id small fw-bold">{block.title}</span>
                          <span className="aqs-pill aqs-pill-neutral">
                            {block.items.length}
                          </span>
                        </div>
                        {block.unreadCount > 0 && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-decoration-none"
                            onClick={(e) => {
                              e.stopPropagation()
                              markBlockRead(block)
                            }}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      {isExpanded && (
                        <div className="px-3 pb-2 pt-1 border-top bg-white">
                          <div className="ps-2 border-start d-flex flex-column gap-1" style={{ borderColor: '#CBD5E1' }}>
                            {block.items.map((n) => (
                              <div
                                key={n.id}
                                className={`small ${n.read ? 'text-aqs-secondary' : 'fw-semibold'}`}
                              >
                                <span className="me-1" style={{ color: '#0875A5' }}>&rarr;</span>
                                <ColoredNotificationText message={formatThreadStepMessage(n.message)} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export function CoordinatorDashboard() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [totalElements, setTotalElements] = useState(0)
  const [summary, setSummary] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [priority, setPriority] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function loadIssues() {
    try {
      setLoading(true)
      setError(null)
      const params = { page, size: 10 }
      if (q.trim()) params.q = q.trim()
      if (status) params.status = status
      if (category) params.category = category
      if (priority) params.priority = priority
      const [issuesRes, summaryRes] = await Promise.all([
        axiosClient.get('/api/issues', { params }),
        axiosClient.get('/api/reports/service-performance').catch(() => ({ data: null }))
      ])
      setIssues(issuesRes.data.content || [])
      setTotalElements(issuesRes.data.totalElements ?? (issuesRes.data.content || []).length)
      setTotalPages(issuesRes.data.totalPages || 0)
      if (summaryRes?.data) setSummary(summaryRes.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load triage board')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadIssues()
  }, [page, status, category, priority])

  const totalReports = summary?.totalIssues ?? 0
  const resolvedCount = summary?.resolvedIssues ?? 0
  const duplicateCount = summary?.countsByStatus?.DUPLICATE ?? 0
  const pendingVerificationCount = summary?.countsByStatus?.PENDING_VERIFICATION ?? 0
  const highPriorityCount = summary?.highPriorityIssues ?? 0
  const pendingCount = Math.max(0, totalReports - resolvedCount - duplicateCount)

  const isPrimaryCoordinator = Boolean(user?.primaryCoordinator)
  const regionScopeLabel = [user?.assignedDistrict, user?.assignedState].filter(Boolean).join(', ')

  return (
    <PageContainer
      title="Service Coordinator Dashboard"
      subtitle="Automated triage, duplicate verification, priority scoring & field dispatch"
      headerRight={
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <Link to="/coordinator/verifications" className="btn btn-aqua btn-sm">
            Pending Verifications ({pendingVerificationCount})
          </Link>
          <span className={`aqs-pill ${isPrimaryCoordinator ? 'aqs-pill-success' : 'aqs-pill-primary'}`}>
            <IconCpu size={14} />{' '}
            {isPrimaryCoordinator
              ? 'Super Admin (Global)'
              : `Region: ${regionScopeLabel || 'Assigned Scope'}`}
          </span>
          {isPrimaryCoordinator && (
            <Link to="/coordinator/admin" className="btn btn-aqs-outline btn-sm">
              Admin &amp; Access Control
            </Link>
          )}
        </div>
      }
    >
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">Total Reports</span>
              <span className="aqs-kpi-icon">
                <IconFileText size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold">{totalReports}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">Pending</span>
              <span className="aqs-kpi-icon">
                <IconClock size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold">{pendingCount}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">High Priority</span>
              <span className="aqs-kpi-icon critical">
                <IconAlertTriangle size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold" style={{ color: 'var(--aqs-critical)' }}>
              {highPriorityCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">Duplicates</span>
              <span className="aqs-kpi-icon warning">
                <IconCopy size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold" style={{ color: 'var(--aqs-warning-text)' }}>
              {duplicateCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">Resolved</span>
              <span className="aqs-kpi-icon success">
                <IconCheckCircle size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold" style={{ color: 'var(--aqs-success-text)' }}>
              {resolvedCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className="aqs-kpi-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small text-aqs-secondary fw-medium">Closure Rate</span>
              <span className="aqs-kpi-icon success">
                <IconCheckCircle size={16} />
              </span>
            </div>
            <div className="fs-3 fw-bold">{summary?.closureRatePercent ?? 0}%</div>
          </div>
        </div>
      </div>

      <Card bodyClassName="p-0">
        <div className="p-4 pb-3">
          <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
            <div>
              <h2 className="h6 fw-bold mb-1">Processed Issue Queue</h2>
              <div className="small text-aqs-secondary">
                Click any issue ID to inspect citizen evidence, duplicate candidates, and assign a technician.
              </div>
            </div>
            <span className="aqs-pill aqs-pill-primary">
              Showing {issues.length} of {totalElements} issues
            </span>
          </div>

          <div className="row g-2">
            <div className="col-md-5">
              <div className="input-group input-group-sm">
                <input
                  type="text"
                  className="form-control aqua-input"
                  placeholder="Search description or address..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                <Button
                  className="btn-sm"
                  onClick={() => {
                    setPage(0)
                    loadIssues()
                  }}
                >
                  Search
                </Button>
              </div>
            </div>
            <div className="col-md-2 col-sm-4">
              <StatusDropdown
                className="w-100"
                grouped={false}
                align="left"
                allLabel="All Categories"
                menuTitle="Filter by Category"
                ariaLabel="Filter issues by category"
                value={category}
                onChange={(val) => {
                  setPage(0)
                  setCategory(val)
                }}
                options={[
                  { value: '', label: 'All Categories', shortLabel: 'All Categories', hint: 'Show every leak & infrastructure type', tone: 'all' },
                  { value: 'PUBLIC_TAP_LEAK', label: 'Public tap leak', shortLabel: 'Public tap leak', hint: 'Street tap, standpost, or public valve', tone: 'primary' },
                  { value: 'PIPE_BURST', label: 'Pipe burst', shortLabel: 'Pipe burst', hint: 'Pressurized water main or underground rupture', tone: 'critical' },
                  { value: 'TANK_OVERFLOW', label: 'Tank overflow', shortLabel: 'Tank overflow', hint: 'Overhead reservoir or sump overflowing', tone: 'warning' },
                  { value: 'WATER_WASTAGE', label: 'Water wastage', shortLabel: 'Water wastage', hint: 'Continuous unattended runoff or spillage', tone: 'neutral' },
                  { value: 'OTHER', label: 'Other', shortLabel: 'Other', hint: 'Other water-loss or drainage issue', tone: 'neutral' }
                ]}
              />
            </div>
            <div className="col-md-2 col-sm-4">
              <StatusDropdown
                className="w-100"
                grouped={false}
                align="left"
                allLabel="All Priorities"
                menuTitle="Filter by Priority"
                ariaLabel="Filter issues by priority"
                value={priority}
                onChange={(val) => {
                  setPage(0)
                  setPriority(val)
                }}
                options={[
                  { value: '', label: 'All Priorities', shortLabel: 'All Priorities', hint: 'Show every severity & SLA level', tone: 'all' },
                  { value: 'LOW', label: 'Low', shortLabel: 'Low', hint: 'Minor drip · 48h SLA target', tone: 'neutral' },
                  { value: 'MEDIUM', label: 'Medium', shortLabel: 'Medium', hint: 'Moderate leak · 24h SLA target', tone: 'primary' },
                  { value: 'HIGH', label: 'High', shortLabel: 'High', hint: 'Significant flow loss · 12h SLA target', tone: 'warning' },
                  { value: 'CRITICAL', label: 'Critical', shortLabel: 'Critical', hint: 'Emergency burst · 4h SLA target', tone: 'critical' }
                ]}
              />
            </div>
            <div className="col-md-3 col-sm-4">
              <StatusDropdown
                className="w-100"
                allLabel="All Statuses"
                value={status}
                onChange={(val) => {
                  setPage(0)
                  setStatus(val)
                }}
                options={[
                  '',
                  'OPEN',
                  'TRIAGED',
                  'ASSIGNED',
                  'IN_PROGRESS',
                  'PENDING_VERIFICATION',
                  'REWORK_REQUIRED',
                  'RESOLVED',
                  'DUPLICATE',
                  'REOPENED'
                ]}
              />
            </div>
          </div>
        </div>

        {loading && (
          <div className="p-4">
            <Loader message="Loading issues..." />
          </div>
        )}
        {error && (
          <div className="px-4 pb-3">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}

        {!loading && !error && issues.length === 0 && (
          <div className="p-4 pt-2">
            <EmptyState
              title="No issues found"
              description="No water-loss reports match your current filters."
            />
          </div>
        )}

        {!loading && !error && issues.length > 0 && (
          <>
            <div className="table-responsive">
              <table className="table table-hover align-middle aqs-table mb-0">
                <thead>
                  <tr>
                    <th className="ps-4">Issue ID</th>
                    <th>Category</th>
                    <th>Location</th>
                    <th>Submitted Date</th>
                    <th>Priority</th>
                    <th>Current Status</th>
                    <th className="pe-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {issues.map((issue) => (
                    <tr key={issue.id}>
                      <td className="ps-4">
                        <Link
                          to={`/coordinator/issues/${issue.id}`}
                          state={{ issue }}
                          className="aqs-id text-decoration-none"
                        >
                          {formatIssueId(issue.id)}
                        </Link>
                      </td>
                      <td>{formatEnum(issue.category)}</td>
                      <td className="text-aqs-secondary">{issue.address}</td>
                      <td className="text-aqs-secondary small">
                        {new Date(issue.createdAt).toLocaleString()}
                      </td>
                      <td>
                        {issue.priority ? <StatusBadge status={issue.priority} /> : '—'}
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-1 flex-wrap">
                          <StatusBadge status={issue.status} />
                          {issue.mlModerationStatus === 'CONFIRMED_FAKE' && (
                            <span className="aqs-pill aqs-pill-critical">Confirmed Fake</span>
                          )}
                          {issue.mlManualReviewRequired && issue.mlModerationStatus !== 'CONFIRMED_FAKE' && (
                            <span
                              className="aqs-pill aqs-pill-warning"
                              title="Flagged by ONNX model for manual coordinator review"
                            >
                              ML Review
                            </span>
                          )}
                          {issue.mlVerificationStatus === 'POSITIVE' && (
                            <span
                              className="aqs-pill aqs-pill-success"
                              title={`ML Leak Verified (${Math.round((issue.mlLeakProbability || 0) * 100)}%)`}
                            >
                              ML Verified
                            </span>
                          )}
                          {issue.aiAutoAssigned && (
                            <span
                              className="aqs-pill aqs-pill-primary"
                              title={issue.aiWorkflowSummary || 'Automatically dispatched by AI + rule engine'}
                            >
                              Auto-Assigned
                            </span>
                          )}
                          {issue.aiEscalated && (
                            <span
                              className="aqs-pill aqs-pill-critical"
                              title={issue.aiWorkflowSummary || 'Escalated — no available technician'}
                            >
                              Escalated
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="pe-4 text-end">
                        <Link
                          to={`/coordinator/issues/${issue.id}`}
                          state={{ issue }}
                          className="btn btn-aqs-outline btn-sm"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center p-3 px-4 border-top">
                <Button
                  variant="outline"
                  className="btn-sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="small text-aqs-secondary">
                  Page {page + 1} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  className="btn-sm"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </PageContainer>
  )
}

export function TechnicianDashboard() {
  const [jobs, setJobs] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function loadJobs(currentPage, currentStatus) {
    try {
      setLoading(true)
      setError(null)
      const params = { page: currentPage, size: 10 }
      if (currentStatus) params.status = currentStatus
      const res = await axiosClient.get('/api/work-orders/mine', { params })
      setJobs(res.data.content || [])
      setTotalPages(res.data.totalPages || 0)
    } catch (err) {
      const status = err.response?.status ? `[${err.response.status}] ` : ''
      setError(`${status}${err.response?.data?.message || err.message || 'Failed to load your work orders'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadJobs(page, statusFilter)
  }, [page, statusFilter])

  const isOverdue = (wo) =>
    wo.dueAt &&
    new Date(wo.dueAt) < new Date() &&
    wo.status !== 'RESOLVED' &&
    wo.status !== 'PENDING_VERIFICATION'

  const activeCount = jobs.filter((wo) => wo.status !== 'RESOLVED').length
  const overdueCount = jobs.filter(isOverdue).length
  const completedCount = jobs.filter((wo) => wo.status === 'RESOLVED').length

  return (
    <PageContainer
      title="Assigned Work Orders"
      subtitle="Manage field inspections, upload before/after photos, and submit resolutions"
      headerRight={<StatusBadge status="TECHNICIAN" />}
    >
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Shown Jobs</div>
            <div className="fs-2 fw-bold">{jobs.length}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Active Queue</div>
            <div className="fs-2 fw-bold">{activeCount}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Overdue</div>
            <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-critical)' }}>
              {overdueCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Completed</div>
            <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-success-text)' }}>
              {completedCount}
            </div>
          </div>
        </div>
      </div>

      <Card bodyClassName="p-0">
        <div className="p-4 pb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
          <h2 className="h6 fw-bold mb-0">Work Order Queue</h2>
          <StatusDropdown
            allLabel="All Statuses"
            value={statusFilter}
            onChange={(val) => {
              setPage(0)
              setStatusFilter(val)
            }}
            options={[
              '',
              'ASSIGNED',
              'ACCEPTED',
              'INSPECTING',
              'IN_PROGRESS',
              'PENDING_VERIFICATION',
              'REWORK_REQUIRED',
              'RESOLVED'
            ]}
          />
        </div>

        {loading && (
          <div className="p-4">
            <Loader message="Loading your jobs..." />
          </div>
        )}
        {error && (
          <div className="px-4 pb-3">
            <Alert variant="danger">{error}</Alert>
          </div>
        )}

        {!loading && !error && jobs.length === 0 && (
          <div className="p-4 pt-2">
            <EmptyState
              title="No assigned work orders"
              description="Jobs assigned to you by a coordinator will appear here."
            />
          </div>
        )}

        {!loading && !error && jobs.length > 0 && (
          <>
            <div className="table-responsive">
              <table className="table table-hover align-middle aqs-table mb-0">
                <thead>
                  <tr>
                    <th className="ps-4">Job</th>
                    <th>Category</th>
                    <th>Address</th>
                    <th>Severity</th>
                    <th>Priority</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th className="pe-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((wo) => (
                    <tr key={wo.id}>
                      <td className="ps-4">
                        <Link
                          to={`/technician/work-orders/${wo.id}`}
                          className="aqs-id text-decoration-none"
                        >
                          {formatIssueId(wo.issue?.id)}
                        </Link>
                      </td>
                      <td>{formatEnum(wo.issue?.category)}</td>
                      <td className="text-aqs-secondary">{wo.issue?.address}</td>
                      <td>
                        {wo.issue?.severity ? <StatusBadge status={wo.issue.severity} /> : '—'}
                      </td>
                      <td>
                        {wo.issue?.priority ? <StatusBadge status={wo.issue.priority} /> : '—'}
                      </td>
                      <td className="small text-aqs-secondary">
                        {wo.dueAt ? new Date(wo.dueAt).toLocaleString() : '—'}
                      </td>
                      <td>
                        <div className="d-flex gap-1 align-items-center flex-wrap">
                          <StatusBadge status={wo.status} />
                          {isOverdue(wo) && <StatusBadge status="OVERDUE" label="Overdue" />}
                        </div>
                      </td>
                      <td className="pe-4 text-end">
                        <Link
                          to={`/technician/work-orders/${wo.id}`}
                          className="btn btn-aqs-outline btn-sm"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center p-3 px-4 border-top">
                <Button
                  variant="outline"
                  className="btn-sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="small text-aqs-secondary">
                  Page {page + 1} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  className="btn-sm"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </PageContainer>
  )
}
