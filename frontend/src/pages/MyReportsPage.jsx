import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import { formatEnum, formatIssueAge, formatIssueId } from '../utils/formatters.js'

function MyReportsPage() {
  const [issues, setIssues] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function loadReports(currentPage, currentStatus) {
    try {
      setLoading(true)
      setError(null)
      const params = { page: currentPage, size: 10 }
      if (currentStatus) params.status = currentStatus
      const res = await axiosClient.get('/api/issues/mine', { params })
      setIssues(res.data.content || [])
      setTotalPages(res.data.totalPages || 0)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your reports')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports(page, statusFilter)
  }, [page, statusFilter])

  return (
    <PageContainer title="My Reports" subtitle="Browse all submitted water-loss reports and open live timelines">
      <Card>
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <h2 className="h6 fw-bold mb-0">Submitted History</h2>
          <div className="d-flex gap-2 align-items-center">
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
              <option value="ACCEPTED">Accepted</option>
              <option value="INSPECTING">Inspecting</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="PENDING_VERIFICATION">Pending Coordinator Verification</option>
              <option value="REWORK_REQUIRED">Rework Required</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DUPLICATE">Duplicate</option>
              <option value="REOPENED">Reopened</option>
            </select>
            <Link to="/reporter/report" className="btn btn-sm btn-aqua">
              + Report a Leak
            </Link>
          </div>
        </div>

        {loading && <Loader message="Loading your reports..." />}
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
                    <th>Age</th>
                    <th>Reported</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {issues.map((issue) => (
                    <tr key={issue.id}>
                      <td className="fw-semibold">{formatIssueId(issue.id)}</td>
                      <td className="small">{formatEnum(issue.category)}</td>
                      <td className="small">
                        {issue.address}
                        {issue.landmark && (
                          <div className="text-muted">Landmark: {issue.landmark}</div>
                        )}
                      </td>
                      <td>
                        {issue.severity ? (
                          <span className="badge bg-secondary">{formatEnum(issue.severity)}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="small text-muted text-nowrap">
                        {formatIssueAge(issue.createdAt)}
                      </td>
                      <td className="small text-muted">
                        {new Date(issue.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <Link
                          to={`/reporter/issues/${issue.id}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Timeline
                        </Link>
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

export default MyReportsPage
