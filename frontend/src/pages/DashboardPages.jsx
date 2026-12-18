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
      <Card className="mb-4">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <h1 className="h4 fw-bold mb-1">Reporter Dashboard</h1>
            <div className="small text-secondary">
              Signed in as <strong>{user?.name}</strong> ({user?.email})
            </div>
          </div>
          <Link to="/reporter/report" className="btn btn-aqua">
            + Report a Leak
          </Link>
        </div>
      </Card>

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
                <div className="list-group list-group-flush">
                  {issues.map((issue) => (
                    <Link
                      key={issue.id}
                      to={`/reporter/issues/${issue.id}`}
                      className="list-group-item list-group-item-action px-0 d-flex justify-content-between align-items-center"
                    >
                      <div>
                        <div className="fw-semibold">
                          #{issue.id} — {issue.category}
                        </div>
                        <div className="small text-muted">{issue.address}</div>
                      </div>
                      <StatusBadge status={issue.status} />
                    </Link>
                  ))}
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
            <h2 className="h5 fw-semibold mb-3">Notifications</h2>
            {notifications.length === 0 ? (
              <p className="text-muted small mb-0">No notifications yet.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {notifications.map((n) => (
                  <li key={n.id} className="list-group-item px-0 d-flex justify-content-between align-items-start gap-2">
                    <span className={`small ${n.read ? 'text-muted' : 'fw-semibold'}`}>
                      {n.message}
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
  return (
    <DashboardShell
      title="Coordinator Dashboard"
      description="Review, prioritise, merge duplicates, assign technicians, and view analytics."
      emptyTitle="Triage queue is empty"
      emptyDescription="Issue triage, technician assignment, and analytics will appear here in the next phase."
    />
  )
}

export function TechnicianDashboard() {
  return (
    <DashboardShell
      title="Technician Dashboard"
      description="View and update your assigned work orders and submit repair resolutions."
      emptyTitle="No assigned work orders"
      emptyDescription="Your assigned repair jobs and resolution upload will appear here in the next phase."
    />
  )
}
