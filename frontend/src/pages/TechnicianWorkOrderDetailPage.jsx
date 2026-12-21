import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useConfirm } from '../context/ConfirmContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import PhotoEvidenceField from '../components/ui/PhotoEvidenceField.jsx'
import ProtectedPhoto from '../components/ui/ProtectedPhoto.jsx'
import StatusTimeline from '../components/ui/StatusTimeline.jsx'
import { IconMapPin } from '../components/ui/Icons.jsx'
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

function TechnicianWorkOrderDetailPage() {
  const { id } = useParams()
  const confirm = useConfirm()
  const [wo, setWo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const [statusNote, setStatusNote] = useState(QUICK_NOTES[0])
  const [beforeFile, setBeforeFile] = useState(null)
  const [beforeRepairFile, setBeforeRepairFile] = useState(null)
  const [repairNotes, setRepairNotes] = useState('')
  const [resolvedAt, setResolvedAt] = useState(() => getDefaultDateTimeLocal())
  const [evidenceFile, setEvidenceFile] = useState(null)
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
    const ok = await confirm({
      title: 'Update Work Order Status',
      message: `Update work order #${id} to ${formatEnum(next.status)}?`,
      confirmText: next.label
    })
    if (!ok) return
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
    if (!beforeFile) {
      setError('Please choose or take a Before photo first.')
      return
    }
    setError(null)
    setSuccess(null)
    try {
      const formData = new FormData()
      formData.append('file', beforeFile)
      await axiosClient.post(`/api/work-orders/${id}/before-photo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setBeforeFile(null)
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
        <>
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

          <div className="row g-4">
            <div className="col-lg-7 d-flex flex-column gap-4">
              <Card>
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
                  <div className="col-sm-4 d-flex align-items-end justify-content-sm-end">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${wo.issue?.latitude},${wo.issue?.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="aqs-maps-cta"
                    >
                      <span className="aqs-maps-cta-pin" aria-hidden="true">
                        <IconMapPin size={14} />
                      </span>
                      <span>Navigate in Maps</span>
                      <span className="aqs-maps-cta-arrow" aria-hidden="true">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="7" y1="17" x2="17" y2="7" />
                          <polyline points="7 7 17 7 17 17" />
                        </svg>
                      </span>
                    </a>
                  </div>
                </div>

                {wo.media?.length > 0 && (
                  <div className="mb-3 d-flex gap-2 flex-wrap">
                    {wo.media.map((m, idx) => (
                      <ProtectedPhoto
                        key={m.id}
                        url={m.fileUrl}
                        alt={`Citizen Evidence Photo ${idx + 1}`}
                        label={`Citizen Evidence Photo ${idx + 1}`}
                      />
                    ))}
                  </div>
                )}

                {wo.issue && (
                  <GoogleReadOnlyIssueMap latitude={wo.issue.latitude} longitude={wo.issue.longitude} />
                )}
              </Card>

              {wo.resolution && (
                <Card>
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
                        <ProtectedPhoto
                          url={wo.resolution.beforeEvidenceUrl}
                          alt="Before Repair Photo"
                          label="Before Repair Photo"
                        />
                      </div>
                    )}
                    <div className={wo.resolution.beforeEvidenceUrl ? 'col-sm-6' : 'col-12'}>
                      <div className="aqs-section-label mb-1">After Repair Photo</div>
                      <ProtectedPhoto
                        url={wo.resolution.evidenceUrl}
                        alt="After Repair Photo"
                        label="After Repair Photo"
                      />
                    </div>
                  </div>
                </Card>
              )}

              {wo.verificationHistory?.length > 0 && (
                <Card>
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
                    <PhotoEvidenceField
                      label="Before Repair Photo (JPG/PNG, max 5 MB)"
                      value={beforeFile}
                      onChange={setBeforeFile}
                      className="mb-3"
                    />
                    <Button type="submit" variant="outline" className="w-100" disabled={!beforeFile}>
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
                    <PhotoEvidenceField
                      label={
                        <>
                          Before Repair Photo (JPG/PNG, max 5 MB){' '}
                          {hasBeforePhotoForCycle && !beforeRepairFile && (
                            <span className="text-success small fw-normal">(Uploaded during inspection)</span>
                          )}
                        </>
                      }
                      value={beforeRepairFile}
                      onChange={setBeforeRepairFile}
                      className="mb-3"
                    />
                    <PhotoEvidenceField
                      label="After Repair Photo (JPG/PNG, max 5 MB)"
                      value={evidenceFile}
                      onChange={setEvidenceFile}
                      className="mb-3"
                    />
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

              <Card>
                <StatusTimeline events={wo.timeline} />
              </Card>
            </div>
          </div>
        </>
      )}
    </PageContainer>
  )
}

export default TechnicianWorkOrderDetailPage
