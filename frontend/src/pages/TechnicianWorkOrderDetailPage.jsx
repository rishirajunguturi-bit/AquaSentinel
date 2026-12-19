import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import { GoogleReadOnlyIssueMap } from '../components/maps/GoogleMaps.jsx'
import { formatEnum, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

const QUICK_NOTES = [
  'Looking forward to work',
  'On my way',
  'Will inspect shortly'
]

const RESOLUTION_PRESETS = [
  'Solved',
  'Replaced damaged valve',
  'Pipe sealed and tested'
]

const NEXT_STEP = {
  ASSIGNED: { status: 'ACCEPTED', label: 'Accept Job' },
  ACCEPTED: { status: 'INSPECTING', label: 'Start Inspection' },
  INSPECTING: { status: 'IN_PROGRESS', label: 'Start Repair (In Progress)' },
  REWORK_REQUIRED: { status: 'IN_PROGRESS', label: 'Start Rework (In Progress)' }
}

function getDefaultDateTimeLocal() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function ProtectedPhoto({ url, alt = 'Photo' }) {
  const [src, setSrc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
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

  if (loading) return <div className="border rounded p-3 bg-light text-muted small">Loading photo...</div>
  if (failed || !src) return <div className="border rounded p-3 bg-light text-danger small">Failed to load photo.</div>
  return <img src={src} alt={alt} className="img-fluid rounded border" style={{ maxHeight: '220px' }} />
}

function TechnicianWorkOrderDetailPage() {
  const { id } = useParams()
  const [wo, setWo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const [statusNote, setStatusNote] = useState(QUICK_NOTES[0])
  const [beforeFile, setBeforeFile] = useState(null)
  const [beforeRepairFile, setBeforeRepairFile] = useState(null)
  const [beforePreviewUrl, setBeforePreviewUrl] = useState(null)
  const [repairNotes, setRepairNotes] = useState('')
  const [resolvedAt, setResolvedAt] = useState(() => getDefaultDateTimeLocal())
  const [evidenceFile, setEvidenceFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [submittingVerification, setSubmittingVerification] = useState(false)

  async function loadWorkOrder() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get(`/api/work-orders/${id}`)
      setWo(res.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load work order')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWorkOrder()
  }, [id])

  useEffect(() => {
    if (!beforeRepairFile) {
      setBeforePreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(beforeRepairFile)
    setBeforePreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [beforeRepairFile])

  useEffect(() => {
    if (!evidenceFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(evidenceFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [evidenceFile])

  const nextStep = wo ? NEXT_STEP[wo.status] : null
  const latestVerification = wo?.verificationHistory?.length
    ? wo.verificationHistory[wo.verificationHistory.length - 1]
    : null
  const latestRejectedAt =
    latestVerification?.verificationStatus === 'REJECTED' && latestVerification?.verifiedAt
      ? new Date(latestVerification.verifiedAt).getTime()
      : null
  const hasBeforePhotoForCycle = Boolean(
    wo?.media?.some((m) => {
      if (m.mediaType !== 'BEFORE_REPAIR') return false
      if (!latestRejectedAt) return true
      return new Date(m.uploadedAt).getTime() > latestRejectedAt
    })
  )
  const hasBeforePhoto = Boolean(wo?.media?.some((m) => m.mediaType === 'BEFORE_REPAIR'))
  const hasBeforeReady = hasBeforePhoto || Boolean(beforeFile)
  const needsBeforePhoto = nextStep?.status === 'IN_PROGRESS' && wo?.status !== 'REWORK_REQUIRED' && !hasBeforeReady
  const isOverdue =
    wo?.dueAt &&
    new Date(wo.dueAt) < new Date() &&
    wo.status !== 'RESOLVED' &&
    wo.status !== 'PENDING_VERIFICATION'

  async function handleNextStatus() {
    const next = NEXT_STEP[wo?.status]
    if (!next || (next.status === 'IN_PROGRESS' && !hasBeforePhoto && !beforeFile)) return
    if (!window.confirm(`Update work order #${id} to ${formatEnum(next.status)}?`)) return
    setError(null)
    setSuccess(null)
    try {
      if (next.status === 'IN_PROGRESS' && !hasBeforePhoto && beforeFile) {
        const formData = new FormData()
        formData.append('file', beforeFile)
        await axiosClient.post(`/api/work-orders/${id}/before-photo`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        })
        setBeforeFile(null)
      }
      await axiosClient.patch(`/api/work-orders/${id}/status`, {
        status: next.status,
        note: statusNote || undefined
      })
      setStatusNote(QUICK_NOTES[0])
      setSuccess(`Status updated to ${formatEnum(next.status)}.`)
      loadWorkOrder()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status')
    }
  }

  async function handleBeforePhotoUpload(e) {
    e.preventDefault()
    if (!beforeFile) return
    setError(null)
    setSuccess(null)
    try {
      const formData = new FormData()
      formData.append('file', beforeFile)
      await axiosClient.post(`/api/work-orders/${id}/before-photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setBeforeFile(null)
      e.target.reset()
      setSuccess('Before photo uploaded. You can now start repair.')
      loadWorkOrder()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload before photo')
    }
  }

  async function handleResolutionSubmit(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (!repairNotes.trim()) {
      setError('Repair description / notes are required.')
      return
    }
    if (!beforeRepairFile && !hasBeforePhotoForCycle) {
      setError('Both Before Repair photo and After Repair photo are required.')
      return
    }
    if (!evidenceFile) {
      setError('Both Before Repair photo and After Repair photo are required.')
      return
    }

    setSubmittingVerification(true)
    try {
      const formData = new FormData()
      formData.append('repairNotes', repairNotes.trim())
      formData.append(
        'resolvedAt',
        resolvedAt ? new Date(resolvedAt).toISOString() : new Date().toISOString()
      )
      if (beforeRepairFile) {
        formData.append('beforeFile', beforeRepairFile)
      }
      formData.append('file', evidenceFile)
      const res = await axiosClient.post(`/api/work-orders/${id}/resolution`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setRepairNotes('')
      setResolvedAt(getDefaultDateTimeLocal())
      setBeforeRepairFile(null)
      setEvidenceFile(null)
      setSuccess(
        res.data?.message ||
          'Repair evidence submitted successfully. Waiting for coordinator verification.'
      )
      loadWorkOrder()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit repair evidence for verification')
    } finally {
      setSubmittingVerification(false)
    }
  }

  return (
    <PageContainer
      title={wo ? `Work Order #${wo.id} — ${formatEnum(wo.issue?.category)}` : 'Work Order Detail'}
      subtitle={wo ? `${formatIssueId(wo.issueId)} · ${wo.issue?.address || ''}` : ''}
    >
      <div className="d-flex align-items-center gap-2 mb-4 flex-wrap">
        <Link to="/technician" className="btn btn-aqs-outline btn-sm">
          &larr; Back to My Jobs
        </Link>
        {wo && <StatusBadge status={wo.status} />}
        {isOverdue && <StatusBadge status="OVERDUE" label="Overdue" />}
      </div>

      {loading && <Loader message="Loading work order..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {!loading && wo && (
        <div className="row g-4">
          <div className="col-lg-7">
            <Card className="mb-4">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <h2 className="h6 fw-bold mb-0">Job Details &amp; Citizen Evidence</h2>
                <div className="d-flex gap-2 align-items-center flex-wrap">
                  {wo.issue?.severity && (
                    <span className="aqs-pill aqs-pill-neutral">
                      Severity: {formatEnum(wo.issue.severity)}
                    </span>
                  )}
                  {wo.issue?.priority && <StatusBadge status={wo.issue.priority} />}
                </div>
              </div>

              <div className="mb-3">
                <div className="aqs-section-label mb-1">Description</div>
                <p className="mb-0">{wo.issue?.description}</p>
              </div>

              <div className="row g-3 mb-3 pt-2 border-top">
                <div className="col-sm-4">
                  <div className="aqs-section-label mb-1">Due Date</div>
                  <div className="fw-semibold small">{wo.dueAt ? new Date(wo.dueAt).toLocaleString() : '—'}</div>
                </div>
                <div className="col-sm-4">
                  <div className="aqs-section-label mb-1">Coordinates</div>
                  <div className="aqs-id">{wo.issue?.latitude}, {wo.issue?.longitude}</div>
                </div>
                <div className="col-sm-4 d-flex align-items-end">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${wo.issue?.latitude},${wo.issue?.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-aqs-outline btn-sm"
                  >
                    Open in Google Maps
                  </a>
                </div>
              </div>

              {wo.media?.length > 0 && (
                <div className="mb-3 d-flex gap-2 flex-wrap">
                  {wo.media.map((m) => (
                    <ProtectedPhoto key={m.id} url={m.fileUrl} alt="Issue photo" />
                  ))}
                </div>
              )}

              {wo.issue && (
                <GoogleReadOnlyIssueMap latitude={wo.issue.latitude} longitude={wo.issue.longitude} />
              )}
            </Card>

            {wo.status === 'PENDING_VERIFICATION' && (
              <Alert variant="warning" className="mb-4">
                <strong>Pending Coordinator Verification:</strong> Repair evidence submitted successfully. Waiting for coordinator verification before the report can be marked resolved.
              </Alert>
            )}

            {wo.status === 'REWORK_REQUIRED' && (
              <Alert variant="danger" className="mb-4">
                <strong>Rework Required by Coordinator:</strong>{' '}
                {wo.resolution?.rejectionReason || latestVerification?.rejectionReason || 'Corrections requested.'}
                <div className="small mt-1">
                  Click <strong>Start Rework (In Progress)</strong> on the right, fix the issue, and upload new Before and After repair photos.
                </div>
              </Alert>
            )}

            {wo.resolution && (
              <Card className="mb-4">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <h2 className="h6 fw-bold mb-0">Latest Submitted Repair Evidence</h2>
                  {wo.resolution.verificationStatus && (
                    <StatusBadge
                      status={
                        wo.resolution.verificationStatus === 'APPROVED'
                          ? 'RESOLVED'
                          : wo.resolution.verificationStatus === 'REJECTED'
                            ? 'REWORK_REQUIRED'
                            : 'PENDING_VERIFICATION'
                      }
                      label={
                        wo.resolution.verificationStatus === 'APPROVED'
                          ? 'Approved by Coordinator'
                          : wo.resolution.verificationStatus === 'REJECTED'
                            ? 'Rejected — Rework Required'
                            : 'Pending Coordinator Verification'
                      }
                    />
                  )}
                </div>
                <p className="mb-1">
                  <strong>Repair Notes:</strong> {wo.resolution.repairNotes}
                </p>
                <div className="small text-aqs-secondary mb-3">
                  Submitted: {new Date(wo.resolution.resolvedAt).toLocaleString()}
                </div>
                <div className="row g-3">
                  {wo.resolution.beforeEvidenceUrl && (
                    <div className="col-sm-6">
                      <div className="aqs-section-label mb-1">Before Repair Photo</div>
                      <ProtectedPhoto url={wo.resolution.beforeEvidenceUrl} alt="Before repair" />
                    </div>
                  )}
                  <div className={wo.resolution.beforeEvidenceUrl ? 'col-sm-6' : 'col-12'}>
                    <div className="aqs-section-label mb-1">After Repair Photo</div>
                    <ProtectedPhoto url={wo.resolution.evidenceUrl} alt="After repair" />
                  </div>
                </div>
              </Card>
            )}

            {wo.verificationHistory?.length > 0 && (
              <Card className="mb-4">
                <h2 className="h6 fw-bold mb-3">Verification &amp; Rejection History</h2>
                <div className="d-flex flex-column gap-3">
                  {wo.verificationHistory.map((h) => (
                    <div key={h.id} className="p-3 rounded border bg-light small">
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                        <strong>Submission #{h.submissionNumber}</strong>
                        <StatusBadge
                          status={
                            h.verificationStatus === 'APPROVED'
                              ? 'RESOLVED'
                              : h.verificationStatus === 'REJECTED'
                                ? 'REWORK_REQUIRED'
                                : 'PENDING_VERIFICATION'
                          }
                        />
                      </div>
                      <div className="mb-1"><strong>Notes:</strong> {h.repairNotes}</div>
                      <div className="text-aqs-secondary">
                        Submitted: {new Date(h.submittedAt).toLocaleString()}
                        {h.verifiedAt && ` · Reviewed: ${new Date(h.verifiedAt).toLocaleString()}`}
                      </div>
                      {h.rejectionReason && (
                        <div className="text-danger mt-1">
                          <strong>Rejection Reason:</strong> {h.rejectionReason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card>
              <h2 className="h6 fw-bold mb-3">Status Timeline</h2>
              {wo.timeline?.length === 0 ? (
                <p className="text-aqs-secondary mb-0">No events recorded.</p>
              ) : (
                <ul className="list-group list-group-flush">
                  {wo.timeline.map((ev) => (
                    <li key={ev.id} className="list-group-item px-0 d-flex justify-content-between flex-wrap">
                      <div>
                        <StatusBadge status={ev.newStatus} className="me-2" />
                        <span>{formatNotificationMessage(ev.note)}</span>
                      </div>
                      <span className="small text-aqs-secondary">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="col-lg-5 d-flex flex-column gap-4">
            {nextStep && (
              <Card>
                <h2 className="h6 fw-bold mb-3">Update Status</h2>
                <div className="d-flex gap-2 flex-wrap mb-3">
                  {QUICK_NOTES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`btn btn-sm ${
                        statusNote === preset ? 'btn-aqua' : 'btn-aqs-outline'
                      }`}
                      onClick={() => setStatusNote(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <Button onClick={handleNextStatus} disabled={needsBeforePhoto} className="w-100">
                  {nextStep.label}
                </Button>
                {needsBeforePhoto && (
                  <div className="form-text text-warning mt-2">
                    Select or upload a Before photo below first before starting repair (In progress).
                  </div>
                )}
                {nextStep.status === 'IN_PROGRESS' && !hasBeforePhoto && beforeFile && (
                  <div className="form-text text-success mt-2">
                    Selected Before photo ({beforeFile.name}) will be uploaded automatically when you click Start Repair.
                  </div>
                )}
              </Card>
            )}

            {(wo.status === 'ACCEPTED' || wo.status === 'INSPECTING') && (
              <Card>
                <h2 className="h6 fw-bold mb-3">Upload Before Photo</h2>
                {hasBeforePhoto && (
                  <div className="alert alert-success py-2 small mb-3">
                    Before photo uploaded — you can proceed to Start Repair.
                  </div>
                )}
                <form onSubmit={handleBeforePhotoUpload}>
                  <div className="mb-3">
                    <input
                      type="file"
                      className="form-control aqua-input"
                      accept="image/jpeg,image/png"
                      onChange={(e) => setBeforeFile(e.target.files?.[0] || null)}
                      required
                    />
                  </div>
                  <Button type="submit" variant="outline" className="w-100">
                    Upload Before Photo
                  </Button>
                </form>
              </Card>
            )}

            {wo.status === 'IN_PROGRESS' && (
              <Card>
                <h2 className="h6 fw-bold mb-3">Submit Repair for Verification</h2>
                <form onSubmit={handleResolutionSubmit}>
                  <div className="mb-3">
                    <label className="form-label fw-medium">Repair Description / Notes</label>
                    <div className="d-flex gap-2 flex-wrap mb-2">
                      {RESOLUTION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`btn btn-sm ${
                            repairNotes === preset ? 'btn-aqua' : 'btn-aqs-outline'
                          }`}
                          onClick={() => setRepairNotes(preset)}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="form-control aqua-input"
                      rows="3"
                      placeholder="Describe the repair work completed..."
                      value={repairNotes}
                      onChange={(e) => setRepairNotes(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      Before Repair Photo (JPG/PNG, max 5 MB){' '}
                      {hasBeforePhotoForCycle && !beforeRepairFile && (
                        <span className="text-success small fw-normal">(Uploaded during inspection)</span>
                      )}
                    </label>
                    <input
                      type="file"
                      className="form-control aqua-input"
                      accept="image/jpeg,image/png"
                      onChange={(e) => setBeforeRepairFile(e.target.files?.[0] || null)}
                      required={!hasBeforePhotoForCycle}
                    />
                    {beforePreviewUrl && (
                      <img
                        src={beforePreviewUrl}
                        alt="Before repair preview"
                        className="img-fluid rounded border mt-2"
                        style={{ maxHeight: '160px' }}
                      />
                    )}
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-medium">After Repair Photo (JPG/PNG, max 5 MB)</label>
                    <input
                      type="file"
                      className="form-control aqua-input"
                      accept="image/jpeg,image/png"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                      required
                    />
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt="After repair preview"
                        className="img-fluid rounded border mt-2"
                        style={{ maxHeight: '160px' }}
                      />
                    )}
                  </div>
                  <DateTimePickerField
                    id="completion-time"
                    label="Completion Time"
                    value={resolvedAt}
                    onChange={setResolvedAt}
                    presets={[
                      { label: 'Now', offsetMinutes: 0 },
                      { label: '-15m', offsetMinutes: -15 },
                      { label: '-30m', offsetMinutes: -30 },
                      { label: '-1h', offsetMinutes: -60 }
                    ]}
                  />
                  <Button type="submit" className="w-100" disabled={submittingVerification}>
                    {submittingVerification ? 'Submitting...' : 'Submit for Verification'}
                  </Button>
                </form>
              </Card>
            )}
          </div>
        </div>
      )}
    </PageContainer>
  )
}

export default TechnicianWorkOrderDetailPage
