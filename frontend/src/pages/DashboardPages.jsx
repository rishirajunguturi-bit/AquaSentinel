import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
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

  async function markRead(id) {
    await axiosClient.patch(`/api/notifications/${id}/read`)
    window.dispatchEvent(new Event('notifications-updated'))
    loadNotifications()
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
              <select
                className="form-select form-select-sm w-auto aqua-input"
                value={statusFilter}
                onChange={(e) => {
                  setPage(0)
                  setStatusFilter(e.target.value)
                }}
              >
                <option value="">All statuses</option>
                <option value="OPEN">Open</option>
                <option value="TRIAGED">Triaged</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="PENDING_VERIFICATION">Pending Coordinator Verification</option>
                <option value="REWORK_REQUIRED">Rework Required</option>
                <option value="RESOLVED">Resolved</option>
                <option value="REOPENED">Reopened</option>
              </select>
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
            {notifications.length === 0 ? (
              <p className="text-aqs-secondary small mb-0">No notifications yet.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {notifications.slice(0, 5).map((n) => (
                  <li key={n.id} className="list-group-item px-0 d-flex justify-content-between align-items-start gap-2">
                    <span className={`small ${n.read ? 'text-aqs-secondary' : 'fw-semibold'}`}>
                      <ColoredNotificationText message={n.message} />
                    </span>
                    {!n.read && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none"
                        onClick={() => markRead(n.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </li>
                ))}
              </ul>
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
              <select
                className="form-select form-select-sm aqua-input"
                value={category}
                onChange={(e) => {
                  setPage(0)
                  setCategory(e.target.value)
                }}
              >
                <option value="">All Categories</option>
                <option value="PUBLIC_TAP_LEAK">Public tap leak</option>
                <option value="PIPE_BURST">Pipe burst</option>
                <option value="TANK_OVERFLOW">Tank overflow</option>
                <option value="WATER_WASTAGE">Water wastage</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div className="col-md-2 col-sm-4">
              <select
                className="form-select form-select-sm aqua-input"
                value={priority}
                onChange={(e) => {
                  setPage(0)
                  setPriority(e.target.value)
                }}
              >
                <option value="">All Priorities</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="col-md-3 col-sm-4">
              <select
                className="form-select form-select-sm aqua-input"
                value={status}
                onChange={(e) => {
                  setPage(0)
                  setStatus(e.target.value)
                }}
              >
                <option value="">All Statuses</option>
                <option value="OPEN">Open</option>
                <option value="TRIAGED">Triaged</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="REWORK_REQUIRED">Rework Required</option>
                <option value="RESOLVED">Resolved</option>
                <option value="DUPLICATE">Duplicate</option>
                <option value="REOPENED">Reopened</option>
              </select>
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
          <select
            className="form-select form-select-sm w-auto aqua-input"
            value={statusFilter}
            onChange={(e) => {
              setPage(0)
              setStatusFilter(e.target.value)
            }}
          >
            <option value="">All Statuses</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="INSPECTING">Inspecting</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="REWORK_REQUIRED">Rework Required</option>
            <option value="RESOLVED">Resolved</option>
          </select>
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
