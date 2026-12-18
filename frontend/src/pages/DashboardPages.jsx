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
import { formatEnum, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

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

function DashboardShell({ title, description, emptyTitle, emptyDescription }) {
  const { user } = useAuth()

  return (
    <PageContainer>
      <Card className="mb-4">
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
          <div>
            <h1 className="h4 fw-bold mb-1">{title}</h1>
            <p className="text-muted mb-2">{description}</p>
            <div className="small text-secondary">
              Signed in as <strong>{user?.name}</strong> ({user?.email})
            </div>
          </div>
          {user?.role && <StatusBadge status={user.role} />}
        </div>
      </Card>

      <EmptyState title={emptyTitle} description={emptyDescription} />
    </PageContainer>
  )
}

export function ReporterDashboard() {
  const { user } = useAuth()
  const [issues, setIssues] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notifications, setNotifications] = useState([])

  async function loadIssues(currentPage, currentStatus) {
    try {
      setLoading(true)
      setError(null)
      const params = { page: currentPage, size: 5 }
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
      const res = await axiosClient.get('/api/notifications')
      setNotifications(res.data || [])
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
    loadNotifications()
  }

  return (
    <PageContainer>
      <div className="aqua-hero p-4 p-md-5 mb-4 shadow-sm">
        <div className="aqs-section-label text-white-50 mb-1">Citizen &amp; Reporter Portal</div>
        <h1 className="h3 fw-bold mb-2">Report &amp; Track Community Water Loss</h1>
        <p className="mb-0 text-white-50 small">
          1. Pin the leak &amp; upload a photo &rarr; 2. Municipal team verifies &amp; assigns &rarr; 3. Track repair to resolution.
        </p>
      </div>

      <div className="row g-4">
        <div className="col-lg-8">
          <Card>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <h2 className="h5 fw-semibold mb-0">My Reported Issues</h2>
              <select
                className="form-select form-select-sm w-auto aqua-input"
                value={statusFilter}
                onChange={(e) => {
                  setPage(0)
                  setStatusFilter(e.target.value)
                }}
              >
                <option value="">All Statuses</option>
                <option value="OPEN">OPEN</option>
                <option value="TRIAGED">TRIAGED</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="REOPENED">REOPENED</option>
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
                  <table className="table table-hover align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Issue</th>
                        <th>Category</th>
                        <th>Address</th>
                        <th>Severity</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issues.map((issue) => (
                        <tr key={issue.id}>
                          <td>
                            <Link
                              to={`/reporter/issues/${issue.id}`}
                              className="aqs-id text-decoration-none"
                            >
                              {formatIssueId(issue.id)}
                            </Link>
                          </td>
                          <td className="small">{formatEnum(issue.category)}</td>
                          <td className="small">{issue.address}</td>
                          <td>
                            {issue.severity ? (
                              <span className="badge rounded-pill bg-secondary">
                                {formatEnum(issue.severity)}
                              </span>
                            ) : (
                              '—'
                            )}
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
                    <span className="small text-muted">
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
              <h2 className="h5 fw-semibold mb-0">Notifications</h2>
              <Link to="/notifications" className="small text-decoration-none">
                Open Inbox
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-muted small mb-0">No notifications yet.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {notifications.slice(0, 5).map((n) => (
                  <li key={n.id} className="list-group-item px-0 d-flex justify-content-between align-items-start gap-2">
                    <span className={`small ${n.read ? 'text-muted' : 'fw-semibold'}`}>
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
  const pendingCount = Math.max(0, totalReports - resolvedCount - duplicateCount)

  return (
    <PageContainer>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <div className="aqs-section-label">Municipal Operations</div>
          <h1 className="h4 fw-bold mb-0">Coordinator Triage Board</h1>
        </div>
        <span className="small text-muted">
          Signed in as <strong>{user?.name}</strong>
        </span>
      </div>

      {summary && (
        <div className="row g-3 mb-4">
          <div className="col-6 col-lg-3">
            <Card bodyClassName="p-3">
              <div className="aqs-section-label">Total Reports</div>
              <div className="fs-3 fw-bold mt-1">{totalReports}</div>
            </Card>
          </div>
          <div className="col-6 col-lg-3">
            <Card bodyClassName="p-3">
              <div className="aqs-section-label">Pending</div>
              <div className="fs-3 fw-bold text-primary mt-1">{pendingCount}</div>
            </Card>
          </div>
          <div className="col-6 col-lg-3">
            <Card bodyClassName="p-3">
              <div className="aqs-section-label">Duplicates</div>
              <div className="fs-3 fw-bold text-secondary mt-1">{duplicateCount}</div>
            </Card>
          </div>
          <div className="col-6 col-lg-3">
            <Card bodyClassName="p-3">
              <div className="aqs-section-label">Resolved</div>
              <div className="fs-3 fw-bold text-success mt-1">
                {resolvedCount}{' '}
                <span className="fs-6 fw-normal text-muted">
                  ({summary.closureRatePercent}%)
                </span>
              </div>
            </Card>
          </div>
        </div>
      )}

      <Card>
        <div className="row g-2 mb-3">
          <div className="col-md-4">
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
          <div className="col-md-3">
            <select
              className="form-select form-select-sm aqua-input"
              value={status}
              onChange={(e) => {
                setPage(0)
                setStatus(e.target.value)
              }}
            >
              <option value="">All Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="TRIAGED">TRIAGED</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DUPLICATE">DUPLICATE</option>
              <option value="REOPENED">REOPENED</option>
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select form-select-sm aqua-input"
              value={category}
              onChange={(e) => {
                setPage(0)
                setCategory(e.target.value)
              }}
            >
              <option value="">All Categories</option>
              <option value="PUBLIC_TAP_LEAK">PUBLIC_TAP_LEAK</option>
              <option value="PIPE_BURST">PIPE_BURST</option>
              <option value="TANK_OVERFLOW">TANK_OVERFLOW</option>
              <option value="WATER_WASTAGE">WATER_WASTAGE</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div className="col-md-2">
            <select
              className="form-select form-select-sm aqua-input"
              value={priority}
              onChange={(e) => {
                setPage(0)
                setPriority(e.target.value)
              }}
            >
              <option value="">All Priorities</option>
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
            </select>
          </div>
        </div>

        {loading && <Loader message="Loading issues..." />}
        {error && <Alert variant="danger">{error}</Alert>}

        {!loading && !error && issues.length === 0 && (
          <EmptyState
            title="No issues found"
            description="No water-loss reports match your current filters."
          />
        )}

        {!loading && !error && issues.length > 0 && (
          <>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Category</th>
                    <th>Address</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Reporter</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {issues.map((issue) => (
                    <tr key={issue.id}>
                      <td>
                        <Link
                          to={`/coordinator/issues/${issue.id}`}
                          state={{ issue }}
                          className="aqs-id text-decoration-none"
                        >
                          {formatIssueId(issue.id)}
                        </Link>
                      </td>
                      <td className="small">{formatEnum(issue.category)}</td>
                      <td className="small">{issue.address}</td>
                      <td>
                        {issue.priority ? (
                          <span className="badge bg-warning text-dark">{issue.priority}</span>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="small">#{issue.reporterId}</td>
                      <td className="small text-muted">
                        {new Date(issue.createdAt).toLocaleString()}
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
                <span className="small text-muted">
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
  const { user } = useAuth()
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
    wo.dueAt && new Date(wo.dueAt) < new Date() && wo.status !== 'RESOLVED'

  return (
    <PageContainer>
      <Card className="mb-4">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <h1 className="h4 fw-bold mb-1">Technician Dashboard — My Jobs</h1>
            <div className="small text-secondary">
              Signed in as <strong>{user?.name}</strong> ({user?.email})
            </div>
          </div>
          <StatusBadge status="TECHNICIAN" />
        </div>
      </Card>

      <Card>
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <h2 className="h5 fw-semibold mb-0">Assigned Work Orders</h2>
          <select
            className="form-select form-select-sm w-auto aqua-input"
            value={statusFilter}
            onChange={(e) => {
              setPage(0)
              setStatusFilter(e.target.value)
            }}
          >
            <option value="">All Statuses</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="ACCEPTED">ACCEPTED</option>
            <option value="INSPECTING">INSPECTING</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
        </div>

        {loading && <Loader message="Loading your jobs..." />}
        {error && <Alert variant="danger">{error}</Alert>}

        {!loading && !error && jobs.length === 0 && (
          <EmptyState
            title="No assigned work orders"
            description="Jobs assigned to you by a coordinator will appear here."
          />
        )}

        {!loading && !error && jobs.length > 0 && (
          <>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Category</th>
                    <th>Address</th>
                    <th>Severity</th>
                    <th>Priority</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((wo) => (
                    <tr key={wo.id}>
                      <td>
                        <Link
                          to={`/technician/work-orders/${wo.id}`}
                          className="aqs-id text-decoration-none"
                        >
                          {formatIssueId(wo.issue?.id)}
                        </Link>
                      </td>
                      <td className="small">{formatEnum(wo.issue?.category)}</td>
                      <td className="small">{wo.issue?.address}</td>
                      <td>
                        {wo.issue?.severity ? (
                          <span className="badge bg-secondary">{wo.issue.severity}</span>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td>
                        {wo.issue?.priority ? (
                          <span className="badge bg-warning text-dark">{wo.issue.priority}</span>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td className="small text-muted">
                        {wo.dueAt ? new Date(wo.dueAt).toLocaleString() : '—'}
                      </td>
                      <td>
                        <div className="d-flex gap-1 align-items-center flex-wrap">
                          <StatusBadge status={wo.status} />
                          {isOverdue(wo) && <span className="badge bg-danger">OVERDUE</span>}
                        </div>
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
                <span className="small text-muted">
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
