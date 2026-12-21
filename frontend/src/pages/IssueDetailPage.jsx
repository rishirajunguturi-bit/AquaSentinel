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
import StatusTimeline from '../components/ui/StatusTimeline.jsx'
import ProtectedPhoto from '../components/ui/ProtectedPhoto.jsx'
import { GoogleReadOnlyIssueMap } from '../components/maps/GoogleMaps.jsx'
import {
  IconCheck,
  IconCheckCircle,
  IconDrop,
  IconSearch,
  IconShield,
  IconUserCheck,
  IconWrench
} from '../components/ui/Icons.jsx'
import { formatEnum, formatIssueAge, formatIssueId } from '../utils/formatters.js'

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
      <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
        <Link to="/reporter" className="btn btn-aqs-outline btn-sm">
          &larr; Back to Dashboard
        </Link>
        {issue && <StatusBadge status={issue.status} />}
      </div>

      {loading && <Loader message="Loading issue details..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {!loading && issue && (
        <>
          {issue.status === 'PENDING_VERIFICATION' && (
            <Alert variant="warning" className="py-2 small mb-4">
              <strong>Pending Coordinator Verification:</strong> Technician submitted repair photos. The coordinator is verifying the work before marking it resolved and enabling feedback.
            </Alert>
          )}

          {issue.status === 'REWORK_REQUIRED' && (
            <Alert variant="danger" className="py-2 small mb-4">
              <strong>Rework In Progress:</strong> The coordinator requested technician corrections before marking this repair resolved. Feedback remains disabled until approval.
            </Alert>
          )}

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

            {issue.status === 'DUPLICATE' ? (
              <Alert variant="secondary" className="py-2 small mb-0">
                This report was linked as a duplicate of an existing nearby issue.
              </Alert>
            ) : (
              (() => {
                const steps = [
                  { key: 'OPEN', label: 'Leak Reported', Icon: IconDrop },
                  { key: 'TRIAGED', label: 'ML & Triage', Icon: IconSearch },
                  { key: 'ASSIGNED', label: 'Tech Assigned', Icon: IconUserCheck },
                  {
                    key: 'IN_PROGRESS',
                    label: issue.status === 'REWORK_REQUIRED' ? 'Rework Repair' : 'Field Repair',
                    Icon: IconWrench
                  },
                  { key: 'PENDING_VERIFICATION', label: 'Coordinator Review', Icon: IconShield },
                  { key: 'RESOLVED', label: 'Resolved', Icon: IconCheckCircle }
                ]
                const order = [
                  'OPEN',
                  'TRIAGED',
                  'ASSIGNED',
                  'ACCEPTED',
                  'INSPECTING',
                  'IN_PROGRESS',
                  'PENDING_VERIFICATION',
                  'RESOLVED'
                ]
                const isRework = issue.status === 'REWORK_REQUIRED'
                const isResolved = issue.status === 'RESOLVED'
                const effectiveStatus = isRework ? 'IN_PROGRESS' : issue.status
                const currentIdx = order.indexOf(effectiveStatus)
                const activeStageNumber = steps.reduce((acc, step, idx) => {
                  const sIdx = order.indexOf(step.key)
                  return currentIdx >= sIdx && currentIdx !== -1 ? idx + 1 : acc
                }, 1)

                return (
                  <div
                    className={`aqs-tracker-card ${
                      isResolved ? 'is-resolved' : isRework ? 'is-rework' : ''
                    }`.trim()}
                  >
                    <div className="aqs-tracker-header">
                      <span className="aqs-section-label mb-0">Repair Lifecycle Tracking</span>
                      <span className="aqs-tracker-meta">
                        {isResolved
                          ? 'Completed (6 / 6)'
                          : isRework
                            ? 'Rework Requested'
                            : `Stage ${activeStageNumber} of ${steps.length}`}
                      </span>
                    </div>
                    <div className="aqs-tracker">
                      {steps.map((step, idx) => {
                        const stepIdx = order.indexOf(step.key)
                        const isDone =
                          currentIdx > stepIdx || (isResolved && step.key === 'RESOLVED')
                        const isCurrent = !isDone && idx + 1 === activeStageNumber && currentIdx !== -1
                        const stateClass = isDone
                          ? 'done'
                          : isCurrent
                            ? `current ${isRework && step.key === 'IN_PROGRESS' ? 'is-rework-step' : ''}`
                            : ''
                        const StepIcon = step.Icon
                        const subText = isDone
                          ? 'Done'
                          : isCurrent
                            ? isRework && step.key === 'IN_PROGRESS'
                              ? 'Rework needed'
                              : isResolved
                                ? 'Verified'
                                : 'In progress'
                            : 'Pending'

                        return (
                          <div key={step.key} className={`aqs-tracker-step ${stateClass}`.trim()}>
                            <div className="aqs-tracker-dot">
                              {isDone && !isResolved ? (
                                <IconCheck size={17} />
                              ) : (
                                <StepIcon size={17} />
                              )}
                            </div>
                            <div>
                              <div className="aqs-tracker-label">{step.label}</div>
                              <div className="aqs-tracker-sub">{subText}</div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()
            )}
          </Card>

          <div className="row g-4">
            <div className="col-lg-7 d-flex flex-column gap-4">
              <Card>
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <h2 className="h6 fw-bold mb-0">Report Details &amp; Citizen Evidence</h2>
                  {issue.activeAssignment && (
                    <span className="aqs-pill aqs-pill-primary">
                      Assigned: {issue.activeAssignment.technicianName}
                    </span>
                  )}
                </div>

                <div className="mb-3">
                  <div className="aqs-section-label mb-1">Description</div>
                  <p className="mb-0">{issue.description}</p>
                </div>

                <div className="row g-3 mb-3 pt-2 border-top">
                  <div className="col-sm-6">
                    <div className="aqs-section-label mb-1">Reported</div>
                    <div className="fw-semibold small">
                      {formatIssueAge(issue.createdAt)}
                      {issue.createdAt && (
                        <div className="text-aqs-secondary fw-normal" style={{ fontSize: '0.74rem' }}>
                          {new Date(issue.createdAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="aqs-section-label mb-1">Coordinates</div>
                    <div className="aqs-id">{issue.latitude}, {issue.longitude}</div>
                  </div>
                </div>

                {issue.media?.length > 0 && (
                  <div className="mb-3 d-flex gap-2 flex-wrap">
                    {issue.media.map((m, idx) => (
                      <ProtectedPhoto
                        key={m.id}
                        url={m.fileUrl}
                        alt={`Citizen Evidence Photo ${idx + 1}`}
                        label={`Citizen Evidence Photo ${idx + 1}`}
                      />
                    ))}
                  </div>
                )}

                <GoogleReadOnlyIssueMap latitude={issue.latitude} longitude={issue.longitude} height="220px" />
              </Card>

              {issue.resolution && (
                <Card>
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                    <h2 className="h6 fw-bold mb-0">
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
                        <div className="aqs-section-label mb-1">Before Repair Photo</div>
                        <ProtectedPhoto
                          url={issue.resolution.beforeEvidenceUrl}
                          alt="Before Repair Photo"
                          label="Before Repair Photo"
                        />
                      </div>
                    )}
                    <div className={issue.resolution.beforeEvidenceUrl ? 'col-sm-6' : 'col-12'}>
                      <div className="aqs-section-label mb-1">After Repair Photo</div>
                      <ProtectedPhoto
                        url={issue.resolution.evidenceUrl}
                        alt="After Repair Photo"
                        label="After Repair Photo"
                      />
                    </div>
                  </div>
                </Card>
              )}
            </div>

            <div className="col-lg-5 d-flex flex-column gap-4">
              <Card>
                <StatusTimeline events={issue.timeline} />
              </Card>

              {issue.status === 'RESOLVED' && (
                <>
                  <Card>
                    <h2 className="h6 fw-bold mb-3">Submit Feedback</h2>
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
                        <Button type="submit" className="w-100">Submit Feedback</Button>
                      </form>
                    )}
                  </Card>

                  <Card>
                    <h2 className="h6 fw-bold mb-3">Reopen Issue</h2>
                    <form onSubmit={handleReopen}>
                      <Input
                        label="Reason"
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        required
                      />
                      <Button type="submit" variant="outline" className="w-100">
                        Reopen Issue
                      </Button>
                    </form>
                  </Card>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </PageContainer>
  )
}

export default IssueDetailPage
