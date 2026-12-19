import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { GoogleReadOnlyIssueMap } from '../components/maps/GoogleMaps.jsx'
import { formatEnum, formatIssueAge, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

function ProtectedPhoto({ url }) {
  const [src, setSrc] = useState(null)

  useEffect(() => {
    let active = true
    let objectUrl = null

    async function load() {
      try {
        const res = await axiosClient.get(url, { responseType: 'blob' })
        objectUrl = URL.createObjectURL(res.data)
        if (active) setSrc(objectUrl)
      } catch {
        // Ignore failed image load
      }
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  if (!src) return null
  return <img src={src} alt="Issue evidence" className="img-fluid rounded border" style={{ maxHeight: '220px' }} />
}

function IssueDetailPage() {
  const { id } = useParams()
  const [issue, setIssue] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionMessage, setActionMessage] = useState(null)

  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [reason, setReason] = useState('')

  async function loadIssue() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get(`/api/issues/${id}`)
      setIssue(res.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load issue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadIssue()
  }, [id])

  async function handleFeedback(e) {
    e.preventDefault()
    setActionMessage(null)
    try {
      await axiosClient.post(`/api/issues/${id}/feedback`, { rating: Number(rating), comment })
      setActionMessage('Feedback submitted.')
      loadIssue()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit feedback')
    }
  }

  async function handleReopen(e) {
    e.preventDefault()
    setActionMessage(null)
    try {
      await axiosClient.post(`/api/issues/${id}/reopen`, { reason })
      setReason('')
      setActionMessage('Issue reopened.')
      loadIssue()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reopen issue')
    }
  }

  return (
    <PageContainer
      title={issue ? `${formatIssueId(issue.id)} — ${formatEnum(issue.category)}` : 'Issue Tracking'}
      subtitle={issue?.address || ''}
    >
      <div className="mb-3">
        <Link to="/reporter" className="btn btn-aqs-outline btn-sm">
          &larr; Back to Dashboard
        </Link>
      </div>

      {loading && <Loader message="Loading issue details..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {!loading && issue && (
        <>
          <Card className="mb-4">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
              <div>
                <h1 className="h4 fw-bold mb-1">
                  {formatIssueId(issue.id)} — {formatEnum(issue.category)}
                </h1>
                <div className="text-muted small">{issue.address}</div>
                {issue.landmark && (
                  <div className="text-muted small">Landmark: {issue.landmark}</div>
                )}
              </div>
              <div className="d-flex gap-2 align-items-center flex-wrap">
                {issue.mlVerificationStatus && (
                  <span
                    className={`aqs-pill ${
                      issue.mlVerificationStatus === 'POSITIVE'
                        ? 'aqs-pill-success'
                        : 'aqs-pill-warning'
                    }`}
                  >
                    {issue.mlVerificationStatus === 'POSITIVE'
                      ? 'Leak Verified (ML)'
                      : 'Pending Manual Review'}
                  </span>
                )}
                {issue.severity && (
                  <span className="badge bg-secondary">
                    Reporter&apos;s severity: {formatEnum(issue.severity)}
                  </span>
                )}
                <StatusBadge status={issue.status} />
              </div>
            </div>
            <div className="mb-2">
              <div className="fw-semibold small text-muted">Description:</div>
              <p className="mb-0">{issue.description}</p>
            </div>
            <div className="small text-secondary mb-3">
              Age: <strong>{formatIssueAge(issue.createdAt)}</strong>
              {issue.createdAt && ` (Reported ${new Date(issue.createdAt).toLocaleString()})`} | Coordinates: {issue.latitude}, {issue.longitude} | Reopen count: {issue.reopenCount}
            </div>

            {issue.status === 'DUPLICATE' ? (
              <Alert variant="secondary" className="py-2 small mb-3">
                This report was linked as a duplicate of an existing nearby issue.
              </Alert>
            ) : (
              <div className={`aqs-tracker bg-light rounded mb-3 ${issue.status === 'RESOLVED' ? 'is-resolved' : ''}`}>
                {[
                  { key: 'OPEN', label: 'Leak Reported', icon: '💧', stageClass: 'stage-open' },
                  { key: 'TRIAGED', label: 'Verification', icon: '🔍', stageClass: 'stage-triaged' },
                  { key: 'ASSIGNED', label: 'Assigned', icon: '🔧', stageClass: 'stage-assigned' },
                  { key: 'IN_PROGRESS', label: issue.status === 'REWORK_REQUIRED' ? 'Rework' : 'Repairing', icon: '🚰', stageClass: 'stage-repairing' },
                  { key: 'PENDING_VERIFICATION', label: 'Pending Review', icon: '🛡️', stageClass: 'stage-triaged' },
                  { key: 'RESOLVED', label: 'Resolved', icon: '✅', stageClass: 'stage-sealed' }
                ].map((step) => {
                  const order = ['OPEN', 'TRIAGED', 'ASSIGNED', 'ACCEPTED', 'INSPECTING', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'RESOLVED']
                  const effectiveStatus = issue.status === 'REWORK_REQUIRED' ? 'IN_PROGRESS' : issue.status
                  const currentIdx = order.indexOf(effectiveStatus)
                  const stepIdx = order.indexOf(step.key)
                  const isDone = currentIdx > stepIdx || (issue.status === 'RESOLVED' && step.key === 'RESOLVED')
                  const isCurrent = !isDone && currentIdx >= stepIdx && currentIdx !== -1
                  const activeClass = isDone ? `done ${step.stageClass}` : isCurrent ? `current ${step.stageClass}` : ''
                  return (
                    <div
                      key={step.key}
                      className={`aqs-tracker-step ${activeClass}`.trim()}
                    >
                      <div className="aqs-tracker-dot">{step.icon}</div>
                      <div className="small fw-medium mt-2">{step.label}</div>
                    </div>
                  )
                })}
              </div>
            )}

            {issue.status === 'PENDING_VERIFICATION' && (
              <Alert variant="warning" className="py-2 small mb-3">
                <strong>Pending Coordinator Verification:</strong> Technician submitted repair photos. The coordinator is verifying the work before marking it resolved and enabling feedback.
              </Alert>
            )}

            {issue.status === 'REWORK_REQUIRED' && (
              <Alert variant="danger" className="py-2 small mb-3">
                <strong>Rework In Progress:</strong> The coordinator requested technician corrections before marking this repair resolved. Feedback remains disabled until approval.
              </Alert>
            )}

            {issue.media?.length > 0 && (
              <div className="mt-3 d-flex gap-2 flex-wrap">
                {issue.media.map((m) => (
                  <ProtectedPhoto key={m.id} url={m.fileUrl} />
                ))}
              </div>
            )}

            <div className="mt-3">
              <GoogleReadOnlyIssueMap latitude={issue.latitude} longitude={issue.longitude} height="220px" />
            </div>
          </Card>

          {issue.resolution && (
            <Card className="mb-4">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <h2 className="h5 fw-semibold mb-0">
                  {issue.status === 'RESOLVED' ? 'Verified Repair Resolution' : 'Submitted Repair Evidence'}
                </h2>
                <StatusBadge status={issue.status} />
              </div>
              <p className="mb-1">
                <strong>Repair Notes:</strong> {issue.resolution.repairNotes}
              </p>
              <div className="small text-muted mb-3">
                Submitted: {new Date(issue.resolution.resolvedAt).toLocaleString()}
                {issue.resolution.verifiedAt &&
                  ` · Verified by ${issue.resolution.verifiedByCoordinatorName || 'Coordinator'}: ${new Date(issue.resolution.verifiedAt).toLocaleString()}`}
              </div>
              <div className="row g-3">
                {issue.resolution.beforeEvidenceUrl && (
                  <div className="col-sm-6">
                    <div className="small fw-semibold text-muted mb-1">Before Repair</div>
                    <ProtectedPhoto url={issue.resolution.beforeEvidenceUrl} />
                  </div>
                )}
                <div className={issue.resolution.beforeEvidenceUrl ? 'col-sm-6' : 'col-12'}>
                  <div className="small fw-semibold text-muted mb-1">After Repair</div>
                  <ProtectedPhoto url={issue.resolution.evidenceUrl} />
                </div>
              </div>
            </Card>
          )}

          <Card className="mb-4">
            <h2 className="h5 fw-semibold mb-3">Status Timeline</h2>
            {issue.timeline?.length === 0 ? (
              <p className="text-muted mb-0">No events recorded.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {issue.timeline.map((ev) => (
                  <li key={ev.id} className="list-group-item px-0 d-flex justify-content-between flex-wrap">
                    <div>
                      <StatusBadge status={ev.newStatus} className="me-2" />
                      <span>{formatNotificationMessage(ev.note)}</span>
                    </div>
                    <span className="small text-muted">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {issue.status === 'RESOLVED' && (
            <div className="row g-4">
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Submit Feedback</h2>
                  {issue.feedback ? (
                    <Alert variant="info" className="mb-0">
                      Rated <strong>{'⭐'.repeat(issue.feedback.rating)}</strong>:{' '}
                      {issue.feedback.comment || 'No comment'}
                    </Alert>
                  ) : (
                    <form onSubmit={handleFeedback}>
                      <div className="mb-3">
                        <label className="form-label fw-medium d-block">Rating</label>
                        <div className="d-flex gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              className="btn btn-sm border-0 p-1 fs-4"
                              aria-label={`${star} star${star > 1 ? 's' : ''}`}
                              onClick={() => setRating(star)}
                            >
                              {star <= Number(rating) ? '⭐' : '☆'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <Input
                        label="Comment (optional)"
                        type="text"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                      <Button type="submit">Submit Feedback</Button>
                    </form>
                  )}
                </Card>
              </div>
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Reopen Issue</h2>
                  <form onSubmit={handleReopen}>
                    <Input
                      label="Reason"
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                    />
                    <Button type="submit" variant="outline">
                      Reopen Issue
                    </Button>
                  </form>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </PageContainer>
  )
}

export default IssueDetailPage
