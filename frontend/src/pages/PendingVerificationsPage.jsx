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
import { IconCheckCircle } from '../components/ui/Icons.jsx'
import { formatEnum, formatIssueId } from '../utils/formatters.js'

function ProtectedEvidencePhoto({ url, label }) {
  const [src, setSrc] = useState(null)
  const [loading, setLoading] = useState(Boolean(url))
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!url) {
      setLoading(false)
      return
    }
    let active = true
    let objectUrl = null

    async function load() {
      try {
        setLoading(true)
        setFailed(false)
        const res = await axiosClient.get(url, { responseType: 'blob' })
        objectUrl = URL.createObjectURL(res.data)
        if (active) setSrc(objectUrl)
      } catch {
        if (active) setFailed(true)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  return (
    <div className="border rounded p-2 bg-light h-100 d-flex flex-column">
      <div className="aqs-section-label mb-2">{label}</div>
      {!url ? (
        <div className="text-muted small py-4 text-center">No photo uploaded</div>
      ) : loading ? (
        <div className="text-muted small py-4 text-center">Loading photo...</div>
      ) : failed || !src ? (
        <div className="text-danger small py-4 text-center">Failed to load photo</div>
      ) : (
        <img
          src={src}
          alt={label}
          className="img-fluid rounded border bg-white"
          style={{ maxHeight: '280px', width: '100%', objectFit: 'contain' }}
        />
      )}
    </div>
  )
}

function PendingVerificationsPage() {
  const [statusTab, setStatusTab] = useState('PENDING_VERIFICATION')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [rejectingId, setRejectingId] = useState(null)
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [submittingIssueId, setSubmittingIssueId] = useState(null)

  async function loadVerifications(selectedStatus = statusTab) {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get('/api/coordinator/verifications', {
        params: { status: selectedStatus }
      })
      setItems(res.data || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load repair verifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadVerifications(statusTab)
  }, [statusTab])

  async function handleApprove(issueId) {
    if (!window.confirm(`Approve repair work for ${formatIssueId(issueId)} and notify the reporter?`)) {
      return
    }
    setSubmittingIssueId(issueId)
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/issues/${issueId}/verification/approve`)
      setSuccess(`${formatIssueId(issueId)} verified and marked as RESOLVED. Reporter has been notified.`)
      loadVerifications(statusTab)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to approve repair work')
    } finally {
      setSubmittingIssueId(null)
    }
  }

  async function handleRejectSubmit(e, issueId) {
    e.preventDefault()
    const reason = (rejectionReasons[issueId] || '').trim()
    if (!reason) {
      setError('Please enter a rejection reason before requesting rework.')
      return
    }
    setSubmittingIssueId(issueId)
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/issues/${issueId}/verification/reject`, { reason })
      setRejectingId(null)
      setRejectionReasons((prev) => ({ ...prev, [issueId]: '' }))
      setSuccess(`${formatIssueId(issueId)} rejected and returned to technician (REWORK_REQUIRED).`)
      loadVerifications(statusTab)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reject repair work')
    } finally {
      setSubmittingIssueId(null)
    }
  }

  return (
    <PageContainer
      title="Pending Verifications"
      subtitle="Compare before and after repair photos side by side before marking any report as resolved"
      headerRight={
        <span className="aqs-pill aqs-pill-warning">
          <IconCheckCircle size={14} /> Coordinator Approval Gate
        </span>
      }
    >
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div className="btn-group" role="group" aria-label="Verification status filter">
          {[
            { value: 'PENDING_VERIFICATION', label: 'Pending Review' },
            { value: 'APPROVED', label: 'Approved' },
            { value: 'REJECTED', label: 'Rejected / Rework' },
            { value: 'ALL', label: 'All History' }
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`btn btn-sm ${statusTab === tab.value ? 'btn-aqua' : 'btn-aqs-outline'}`}
              onClick={() => setStatusTab(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <Link to="/coordinator" className="btn btn-aqs-outline btn-sm">
          &larr; Back to Issues Queue
        </Link>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {loading && (
        <Card>
          <Loader message="Loading submitted repair evidence..." />
        </Card>
      )}

      {!loading && items.length === 0 && (
        <Card>
          <EmptyState
            title={
              statusTab === 'PENDING_VERIFICATION'
                ? 'No repairs pending verification'
                : 'No verification records found'
            }
            description={
              statusTab === 'PENDING_VERIFICATION'
                ? 'Technician before/after repair submissions awaiting your review will appear here.'
                : 'No repair verification submissions match this filter.'
            }
          />
        </Card>
      )}

      {!loading && items.length > 0 && (
        <div className="d-flex flex-column gap-4">
          {items.map((item) => {
            const isPending = item.verificationStatus === 'PENDING_VERIFICATION'
            const isBusy = submittingIssueId === item.issueId
            return (
              <Card key={item.submissionId}>
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3 pb-3 border-bottom">
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                      <Link
                        to={`/coordinator/issues/${item.issueId}`}
                        className="aqs-id fs-6 text-decoration-none"
                      >
                        {formatIssueId(item.issueId)}
                      </Link>
                      <span className="fw-bold">— {formatEnum(item.category)}</span>
                      <span className="aqs-pill aqs-pill-neutral">
                        Submission #{item.submissionNumber}
                      </span>
                    </div>
                    <div className="small text-aqs-secondary">
                      <strong>Location:</strong> {item.address}
                      {item.landmark ? ` (Landmark: ${item.landmark})` : ''}
                    </div>
                  </div>
                  <div className="d-flex gap-2 align-items-center flex-wrap">
                    {item.priority && <StatusBadge status={item.priority} />}
                    <StatusBadge
                      status={item.verificationStatus}
                      label={
                        item.verificationStatus === 'PENDING_VERIFICATION'
                          ? 'Pending Verification'
                          : item.verificationStatus === 'APPROVED'
                            ? 'Approved (Resolved)'
                            : 'Rejected (Rework Required)'
                      }
                    />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-4">
                    <div className="aqs-section-label mb-1">Reporter Details</div>
                    <div className="fw-semibold small">{item.reporterName}</div>
                    {item.reporterEmail && (
                      <div className="small text-aqs-secondary">{item.reporterEmail}</div>
                    )}
                    {item.reporterPhone && (
                      <div className="small text-aqs-secondary">{item.reporterPhone}</div>
                    )}
                  </div>
                  <div className="col-md-4">
                    <div className="aqs-section-label mb-1">Assigned Technician</div>
                    <div className="fw-semibold small">{item.technicianName}</div>
                    {item.technicianEmail && (
                      <div className="small text-aqs-secondary">{item.technicianEmail}</div>
                    )}
                    {item.technicianPhone && (
                      <div className="small text-aqs-secondary">{item.technicianPhone}</div>
                    )}
                  </div>
                  <div className="col-md-4">
                    <div className="aqs-section-label mb-1">Evidence Submitted</div>
                    <div className="fw-semibold small">
                      {new Date(item.submittedAt).toLocaleString()}
                    </div>
                    <div className="small text-aqs-secondary">
                      Work Order #{item.workOrderId} · Severity:{' '}
                      {item.severity ? formatEnum(item.severity) : '—'}
                    </div>
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <div className="p-2 px-3 rounded bg-light border h-100">
                      <div className="aqs-section-label mb-1">Issue Description</div>
                      <div className="small">{item.description}</div>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div
                      className="p-2 px-3 rounded border h-100"
                      style={{ backgroundColor: 'var(--aqs-light-blue)' }}
                    >
                      <div className="aqs-section-label mb-1">Technician Repair Notes</div>
                      <div className="small fw-medium">{item.repairNotes}</div>
                    </div>
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <ProtectedEvidencePhoto
                      url={item.beforePhotoUrl}
                      label="Before Repair Photo"
                    />
                  </div>
                  <div className="col-md-6">
                    <ProtectedEvidencePhoto
                      url={item.afterPhotoUrl}
                      label="After Repair Photo"
                    />
                  </div>
                </div>

                {item.verificationStatus === 'REJECTED' && item.rejectionReason && (
                  <Alert variant="danger" className="py-2 small mb-3">
                    <strong>Rejected by {item.coordinatorName || 'Coordinator'}</strong>
                    {item.verifiedAt ? ` on ${new Date(item.verifiedAt).toLocaleString()}` : ''}:{' '}
                    {item.rejectionReason}
                  </Alert>
                )}

                {item.verificationStatus === 'APPROVED' && (
                  <Alert variant="success" className="py-2 small mb-3">
                    <strong>Approved by {item.coordinatorName || 'Coordinator'}</strong>
                    {item.verifiedAt ? ` on ${new Date(item.verifiedAt).toLocaleString()}` : ''}.
                    Reporter notified and feedback enabled.
                  </Alert>
                )}

                {item.history?.length > 1 && (
                  <div className="mb-3 pt-2 border-top">
                    <div className="aqs-section-label mb-2">
                      Previous Verification &amp; Rejection History ({item.history.length} rounds)
                    </div>
                    <ul className="list-group list-group-flush small">
                      {item.history.map((h) => (
                        <li
                          key={h.id}
                          className="list-group-item px-0 py-1 d-flex justify-content-between flex-wrap gap-2"
                        >
                          <div>
                            <strong>#{h.submissionNumber}</strong> — {h.repairNotes}
                            {h.rejectionReason && (
                              <span className="text-danger ms-2">
                                (Rejected: {h.rejectionReason})
                              </span>
                            )}
                          </div>
                          <span className="text-aqs-secondary">
                            {h.verificationStatus} · {new Date(h.submittedAt).toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {isPending && (
                  <div className="pt-3 border-top">
                    <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between">
                      <div className="d-flex gap-2 flex-wrap">
                        <Button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(item.issueId)}
                        >
                          {isBusy ? 'Processing...' : 'Approve Work'}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={isBusy}
                          onClick={() =>
                            setRejectingId(rejectingId === item.issueId ? null : item.issueId)
                          }
                        >
                          Reject Work
                        </Button>
                      </div>
                      <Link
                        to={`/coordinator/issues/${item.issueId}`}
                        className="btn btn-aqs-outline btn-sm"
                      >
                        Open Full Issue Detail
                      </Link>
                    </div>

                    {rejectingId === item.issueId && (
                      <form
                        onSubmit={(e) => handleRejectSubmit(e, item.issueId)}
                        className="mt-3 p-3 rounded border bg-light"
                      >
                        <label className="form-label fw-semibold small mb-1">
                          Rejection Reason (required — sent to technician for rework)
                        </label>
                        <textarea
                          className="form-control aqua-input mb-2"
                          rows="2"
                          placeholder="Explain what is missing or needs rework (e.g. pipe joint still dripping, after photo unclear)..."
                          value={rejectionReasons[item.issueId] || ''}
                          onChange={(e) =>
                            setRejectionReasons((prev) => ({
                              ...prev,
                              [item.issueId]: e.target.value
                            }))
                          }
                          required
                        />
                        <div className="d-flex gap-2">
                          <Button type="submit" variant="danger" className="btn-sm" disabled={isBusy}>
                            Confirm Rejection &amp; Request Rework
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="btn-sm"
                            onClick={() => setRejectingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </PageContainer>
  )
}

export default PendingVerificationsPage
