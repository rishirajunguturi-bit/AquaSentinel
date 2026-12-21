import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useConfirm } from '../context/ConfirmContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import ProtectedPhoto from '../components/ui/ProtectedPhoto.jsx'
import StatusDropdown from '../components/ui/StatusDropdown.jsx'
import StatusTimeline from '../components/ui/StatusTimeline.jsx'
import { IconCopy } from '../components/ui/Icons.jsx'
import { GoogleReadOnlyIssueMap } from '../components/maps/GoogleMaps.jsx'
import { formatEnum, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

const REGION_STOPWORDS = new Set([
  'india',
  'andhra pradesh',
  'telangana',
  'karnataka',
  'tamil nadu',
  'kerala',
  'maharashtra',
  'district',
  'mandal',
  'near',
  'opposite',
  'opp',
  'beside',
  'behind',
  'road',
  'street',
  'main'
])

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function extractLocalAreaTokens(issue) {
  if (!issue) return []
  const tokens = []
  const addToken = (raw) => {
    const cleaned = raw
      .toLowerCase()
      .replace(/\b(mandal|district|rural|urban|municipal|municipality)\b/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (cleaned.length >= 3 && !/^\d+$/.test(cleaned) && !REGION_STOPWORDS.has(cleaned)) {
      tokens.push(cleaned)
    }
  }

  if (issue.landmark) {
    addToken(issue.landmark)
    for (const part of issue.landmark.split(/[,/]+|\s+/)) {
      addToken(part)
    }
  }
  if (issue.address) {
    for (const seg of issue.address.split(',').slice(0, 3)) {
      addToken(seg)
    }
  }
  return Array.from(new Set(tokens))
}

function filterAndSortTechnicians(technicians, issue) {
  if (!technicians?.length) {
    return { matched: [], allSorted: [], hasLocalFilter: false }
  }
  const tokens = extractLocalAreaTokens(issue)
  const issueLat = Number(issue?.latitude)
  const issueLng = Number(issue?.longitude)
  const hasIssueCoords = Number.isFinite(issueLat) && Number.isFinite(issueLng)

  const scored = technicians.map((t) => {
    const baseAddr = (t.baseAddress || '').toLowerCase()
    const landmarkMatch =
      issue?.landmark && baseAddr.includes(issue.landmark.trim().toLowerCase()) ? 1 : 0
    const tokenHits = tokens.filter((tok) => baseAddr.includes(tok)).length

    const tLat = Number(t.baseLat)
    const tLng = Number(t.baseLng)
    const hasTechCoords =
      t.baseLat !== null &&
      t.baseLat !== undefined &&
      t.baseLng !== null &&
      t.baseLng !== undefined &&
      Number.isFinite(tLat) &&
      Number.isFinite(tLng)
    const distKm = hasIssueCoords && hasTechCoords ? haversineKm(issueLat, issueLng, tLat, tLng) : null
    const nearbyMatch = distKm !== null && distKm <= 5

    return {
      tech: t,
      isLocalMatch: Boolean(landmarkMatch || tokenHits > 0 || nearbyMatch),
      landmarkMatch,
      tokenHits,
      distKm
    }
  })

  const localOnly = scored.filter((item) => item.isLocalMatch)
  const sortScored = (list) =>
    list.slice().sort((a, b) => {
      if (Boolean(a.tech.blocked) !== Boolean(b.tech.blocked)) return a.tech.blocked ? 1 : -1
      const aLoad = a.tech.activeWorkload ?? 0
      const bLoad = b.tech.activeWorkload ?? 0
      if (aLoad !== bLoad) return aLoad - bLoad
      const aDone = a.tech.completedCount ?? 0
      const bDone = b.tech.completedCount ?? 0
      if (bDone !== aDone) return bDone - aDone
      if (b.landmarkMatch !== a.landmarkMatch) return b.landmarkMatch - a.landmarkMatch
      if (b.tokenHits !== a.tokenHits) return b.tokenHits - a.tokenHits
      if (a.distKm !== null && b.distKm !== null) return a.distKm - b.distKm
      if (a.distKm !== null) return -1
      if (b.distKm !== null) return 1
      return (a.tech.name || '').localeCompare(b.tech.name || '')
    })

  return {
    matched: sortScored(localOnly).map((p) => p.tech),
    allSorted: sortScored(scored).map((p) => p.tech),
    hasLocalFilter: localOnly.length > 0
  }
}

function CoordinatorIssueDetailPage() {
  const { id } = useParams()
  const confirm = useConfirm()
  const [issue, setIssue] = useState(null)
  const [technicians, setTechnicians] = useState([])
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const [priority, setPriority] = useState('MEDIUM')
  const [triageNote, setTriageNote] = useState('')
  const [technicianId, setTechnicianId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [updateMessage, setUpdateMessage] = useState('')
  const [moderationNote, setModerationNote] = useState('')
  const [moderating, setModerating] = useState(false)
  const [verifyingRepair, setVerifyingRepair] = useState(false)
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')

  async function loadData() {
    try {
      setLoading(true)
      setError(null)
      const [issueRes, techRes, candRes] = await Promise.all([
        axiosClient.get(`/api/issues/${id}`),
        axiosClient.get('/api/users/technicians'),
        axiosClient.get(`/api/issues/${id}/duplicate-candidates`)
      ])
      setIssue(issueRes.data)
      if (issueRes.data.priority) setPriority(issueRes.data.priority)
      setTechnicians(techRes.data || [])
      setCandidates(candRes.data || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load issue details')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  async function handleSetPriority(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      const isInitialTriage = issue.status === 'OPEN' || issue.status === 'REOPENED'
      if (isInitialTriage) {
        await axiosClient.patch(`/api/issues/${id}/triage`, {
          priority,
          note: triageNote || undefined
        })
        setSuccess(`Issue triaged with priority ${priority}.`)
      } else {
        await axiosClient.patch(`/api/issues/${id}/override-priority`, {
          priority,
          note: triageNote || undefined
        })
        setSuccess(`Supervisor updated priority to ${priority}.`)
      }
      setTriageNote('')
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update priority')
    }
  }

  async function handleMarkDuplicate(targetId) {
    const ok = await confirm({
      title: 'Confirm Duplicate Report',
      message: `Mark ${formatIssueId(id)} as a duplicate of ${formatIssueId(targetId)}?`,
      confirmText: 'Mark Duplicate',
      variant: 'warning'
    })
    if (!ok) return
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.patch(`/api/issues/${id}/triage`, {
        duplicateOf: targetId,
        note: triageNote || undefined
      })
      setTriageNote('')
      setSuccess(`Issue marked as DUPLICATE of #${targetId}.`)
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark duplicate')
    }
  }

  async function handleAssign(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      if (issue?.activeAssignment) {
        await axiosClient.post(`/api/issues/${id}/reassign`, {
          technicianId: Number(technicianId),
          dueAt: new Date(dueAt).toISOString()
        })
        setSuccess('Supervisor reassigned technician successfully.')
      } else {
        await axiosClient.post(`/api/issues/${id}/assignments`, {
          technicianId: Number(technicianId),
          dueAt: new Date(dueAt).toISOString()
        })
        setSuccess('Technician assigned successfully.')
      }
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign technician')
    }
  }

  async function handleSendUpdate(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/issues/${id}/updates`, { message: updateMessage })
      setUpdateMessage('')
      setSuccess('Update sent to reporter.')
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send update')
    }
  }

  async function handleModerateMl(decision) {
    if (decision === 'CONFIRM_FAKE') {
      const ok = await confirm({
        title: 'Confirm Fake Submission',
        message:
          'Confirming fake submission will record a violation strike against this reporter (1st Warning -> Final Warning -> 3rd Strike Permanent Ban). Continue?',
        confirmText: 'Confirm Fake & Issue Strike',
        variant: 'danger'
      })
      if (!ok) return
    }
    setModerating(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.post(`/api/issues/${id}/ml-moderation`, {
        decision,
        note: moderationNote || null
      })
      setModerationNote('')
      setIssue(res.data)
      setSuccess(
        decision === 'CONFIRM_FAKE'
          ? `Confirmed fake submission recorded (Reporter strikes: ${res.data.reporterViolationCount}/3, Account: ${res.data.reporterAccountStatus}).`
          : 'Photo verified as genuine leak submission (0 strikes added).'
      )
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit verification decision')
    } finally {
      setModerating(false)
    }
  }

  async function handleApproveRepair() {
    const ok = await confirm({
      title: 'Approve Repair Work',
      message: `Approve repair for ${formatIssueId(id)}, mark as Resolved, and notify reporter?`,
      confirmText: 'Approve & Resolve'
    })
    if (!ok) return
    setVerifyingRepair(true)
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/issues/${id}/verification/approve`)
      setShowRejectBox(false)
      setRejectionReason('')
      setSuccess('Repair verified and approved. Status is now RESOLVED and reporter has been notified.')
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to approve repair')
    } finally {
      setVerifyingRepair(false)
    }
  }

  async function handleRejectRepair(e) {
    e.preventDefault()
    if (!rejectionReason.trim()) {
      setError('Rejection reason is required.')
      return
    }
    setVerifyingRepair(true)
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/issues/${id}/verification/reject`, {
        reason: rejectionReason.trim()
      })
      setShowRejectBox(false)
      setRejectionReason('')
      setSuccess('Repair rejected (REWORK_REQUIRED). Technician notified with rejection reason.')
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reject repair')
    } finally {
      setVerifyingRepair(false)
    }
  }

  const isConfirmedFake = issue?.mlModerationStatus === 'CONFIRMED_FAKE'
  const isTerminal = issue && (issue.status === 'RESOLVED' || issue.status === 'DUPLICATE')
  const canTriagePriority = issue && !isConfirmedFake && !isTerminal
  const canMarkDuplicate =
    issue &&
    !isConfirmedFake &&
    (issue.status === 'OPEN' || issue.status === 'TRIAGED' || issue.status === 'REOPENED')
  const canAssign =
    issue &&
    !isConfirmedFake &&
    !isTerminal &&
    issue.status !== 'PENDING_VERIFICATION' &&
    (issue.priority || issue.activeAssignment)

  const { matched: localTechnicians, allSorted: allTechnicians, hasLocalFilter } = useMemo(
    () => filterAndSortTechnicians(technicians, issue),
    [technicians, issue]
  )
  const visibleTechnicians = hasLocalFilter ? localTechnicians : allTechnicians

  useEffect(() => {
    if (visibleTechnicians.length === 0) {
      setTechnicianId('')
      return
    }
    const stillValid = visibleTechnicians.some((t) => String(t.id) === String(technicianId))
    if (!stillValid) {
      setTechnicianId(String(visibleTechnicians[0].id))
    }
  }, [visibleTechnicians, technicianId])

  return (
    <PageContainer
      title={issue ? `${formatEnum(issue.category)} — ${issue.address}` : 'Issue Triage Detail'}
      subtitle={issue ? `${formatIssueId(issue.id)} · Reported ${new Date(issue.createdAt).toLocaleString()}` : ''}
    >
      <div className="d-flex align-items-center gap-2 mb-4">
        <Link to="/coordinator" className="btn btn-aqs-outline btn-sm">
          &larr; Back to Queue
        </Link>
        {issue && <StatusBadge status={issue.status} />}
      </div>

      {loading && <Loader message="Loading issue..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {!loading && issue && (
        <div className="row g-4">
          <div className="col-lg-7">
            <Card className="mb-4">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <h2 className="h6 fw-bold mb-0">Incident Report &amp; Citizen Evidence</h2>
                <div className="d-flex gap-2 align-items-center flex-wrap">
                  {issue.severity && (
                    <span className="aqs-pill aqs-pill-neutral">
                      Reporter Severity: {formatEnum(issue.severity)}
                    </span>
                  )}
                  {issue.priority && <StatusBadge status={issue.priority} />}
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

              {issue.mlVerificationStatus && (
                <div
                  className="p-3 rounded border mb-3"
                  style={{
                    backgroundColor:
                      issue.mlVerificationStatus === 'POSITIVE'
                        ? '#F0FDF4'
                        : issue.mlVerificationStatus === 'UNCERTAIN'
                          ? '#FFFBEB'
                          : '#FEF2F2',
                    borderColor:
                      issue.mlVerificationStatus === 'POSITIVE'
                        ? '#BBF7D0'
                        : issue.mlVerificationStatus === 'UNCERTAIN'
                          ? '#FDE68A'
                          : '#FECACA'
                  }}
                >
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="aqs-section-label mb-0">ML Leakage Verification</span>
                      <span
                        className={`aqs-pill ${
                          issue.mlVerificationStatus === 'POSITIVE'
                            ? 'aqs-pill-success'
                            : issue.mlVerificationStatus === 'UNCERTAIN'
                              ? 'aqs-pill-warning'
                              : 'aqs-pill-critical'
                        }`}
                      >
                        {issue.mlVerificationStatus === 'POSITIVE'
                          ? 'Leakage Verified (Positive)'
                          : issue.mlVerificationStatus === 'UNCERTAIN'
                            ? 'Uncertain — Manual Review Required'
                            : 'No Leakage Detected (Negative) — Manual Review'}
                      </span>
                    </div>
                    {typeof issue.mlLeakProbability === 'number' && (
                      <span className="small fw-semibold">
                        Confidence: {Math.round(issue.mlLeakProbability * 100)}%
                      </span>
                    )}
                  </div>

                  <div className="mt-2 pt-2 border-top d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div className="small">
                      <strong>Reporter Strikes:</strong> {issue.reporterViolationCount ?? 0}/3{' '}
                      <StatusBadge status={issue.reporterAccountStatus || 'ACTIVE'} className="ms-1" />
                    </div>
                    {issue.mlModerationStatus && issue.mlModerationStatus !== 'NONE' && (
                      <StatusBadge status={issue.mlModerationStatus} />
                    )}
                  </div>

                  {issue.mlModerationStatus === 'CONFIRMED_FAKE' && (
                    <Alert variant="danger" className="mt-2 mb-0 py-2 small">
                      Verified fake submission recorded against reporter
                      {issue.mlModerationNote ? ` (${issue.mlModerationNote})` : ''}. Triage and dispatch are locked.
                    </Alert>
                  )}

                  {issue.mlModerationStatus !== 'CONFIRMED_FAKE' &&
                    issue.mlModerationStatus !== 'APPROVED_GENUINE' &&
                    (issue.mlVerificationStatus === 'NEGATIVE' ||
                      issue.mlVerificationStatus === 'UNCERTAIN' ||
                      issue.mlManualReviewRequired) && (
                      <div className="mt-3 pt-2 border-top">
                        <div className="small fw-semibold mb-2">
                          Coordinator Verification Required (prevents false bans)
                        </div>
                        <input
                          type="text"
                          className="form-control form-control-sm aqua-input mb-2"
                          placeholder="Verification reason (optional, included in warning if fake)..."
                          value={moderationNote}
                          onChange={(e) => setModerationNote(e.target.value)}
                        />
                        <div className="d-flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="btn-sm"
                            disabled={moderating}
                            onClick={() => handleModerateMl('APPROVE_GENUINE')}
                          >
                            Verify Genuine Leak (0 Strikes)
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            className="btn-sm"
                            disabled={moderating}
                            onClick={() => handleModerateMl('CONFIRM_FAKE')}
                          >
                            Confirm Fake Submission (Issue Strike)
                          </Button>
                        </div>
                      </div>
                    )}
                </div>
              )}

              <div className="mb-3">
                <div className="aqs-section-label mb-1">Citizen Description</div>
                <p className="mb-0">{issue.description}</p>
              </div>

              <div className="row g-3 mb-3 pt-2 border-top">
                <div className="col-sm-4">
                  <div className="aqs-section-label mb-1">Reporter</div>
                  <div className="fw-semibold small">{issue.reporterName || `#${issue.reporterId}`}</div>
                </div>
                <div className="col-sm-4">
                  <div className="aqs-section-label mb-1">Coordinates</div>
                  <div className="aqs-id">{issue.latitude}, {issue.longitude}</div>
                </div>
                <div className="col-sm-4">
                  <div className="aqs-section-label mb-1">Submitted</div>
                  <div className="fw-semibold small">{new Date(issue.createdAt).toLocaleString()}</div>
                </div>
              </div>

              {issue.landmark && (
                <div className="small text-aqs-secondary mb-3">
                  <strong>Landmark:</strong> {issue.landmark}
                </div>
              )}

              {issue.aiWorkflowSummary && (
                <Alert
                  variant={issue.aiEscalated ? 'danger' : 'info'}
                  className="mb-3 py-2 small"
                >
                  <strong>{issue.aiEscalated ? 'Escalation Notice:' : issue.aiAutoAssigned ? 'Automated Dispatch:' : 'Workflow Decision:'}</strong>{' '}
                  {issue.aiWorkflowSummary}
                </Alert>
              )}

              {issue.activeAssignment && (
                <div
                  className="p-3 rounded small mb-3"
                  style={{ backgroundColor: 'var(--aqs-light-blue)' }}
                >
                  <strong>Assigned to:</strong> {issue.activeAssignment.technicianName} |{' '}
                  <strong>Due:</strong> {new Date(issue.activeAssignment.dueAt).toLocaleString()} |{' '}
                  <strong>Work Order Status:</strong>{' '}
                  <StatusBadge status={issue.activeAssignment.status} />
                </div>
              )}

              {issue.resolution && (
                <div className="border rounded p-3 bg-light mb-3">
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                    <h3 className="h6 fw-semibold mb-0">Repair Verification Evidence</h3>
                    <StatusBadge status={issue.status} />
                  </div>
                  <p className="mb-1 small">
                    <strong>Repair Notes:</strong> {issue.resolution.repairNotes}
                  </p>
                  <div className="small text-aqs-secondary mb-3">
                    Submitted: {new Date(issue.resolution.resolvedAt).toLocaleString()}
                    {issue.resolution.verifiedAt &&
                      ` · Reviewed by ${issue.resolution.verifiedByCoordinatorName || 'Coordinator'}: ${new Date(issue.resolution.verifiedAt).toLocaleString()}`}
                  </div>
                  <div className="row g-3 mb-3">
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
                  {issue.resolution.rejectionReason && (
                    <Alert variant="danger" className="py-2 small mb-2">
                      <strong>Rejection Reason:</strong> {issue.resolution.rejectionReason}
                    </Alert>
                  )}
                  {issue.status === 'PENDING_VERIFICATION' && (
                    <div className="pt-2 border-top">
                      <div className="d-flex flex-wrap gap-2">
                        <Button
                          type="button"
                          disabled={verifyingRepair}
                          onClick={handleApproveRepair}
                        >
                          {verifyingRepair ? 'Processing...' : 'Approve Work'}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={verifyingRepair}
                          onClick={() => setShowRejectBox((v) => !v)}
                        >
                          Reject Work
                        </Button>
                      </div>
                      {showRejectBox && (
                        <form onSubmit={handleRejectRepair} className="mt-3 p-2 bg-white rounded border">
                          <label className="form-label small fw-semibold mb-1">
                            Rejection Reason (required — sent to technician)
                          </label>
                          <textarea
                            className="form-control form-control-sm aqua-input mb-2"
                            rows="2"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Describe why rework is required..."
                            required
                          />
                          <div className="d-flex gap-2">
                            <Button type="submit" variant="danger" className="btn-sm" disabled={verifyingRepair}>
                              Confirm Rejection
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="btn-sm"
                              onClick={() => setShowRejectBox(false)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}

              {issue.verificationHistory?.length > 0 && (
                <div className="border rounded p-3 bg-white mb-3">
                  <h3 className="h6 fw-semibold mb-2">Verification &amp; Rejection History</h3>
                  <ul className="list-group list-group-flush small">
                    {issue.verificationHistory.map((h) => (
                      <li key={h.id} className="list-group-item px-0 py-1 d-flex justify-content-between flex-wrap gap-2">
                        <div>
                          <strong>Submission #{h.submissionNumber}</strong> ({h.technicianName}) — {h.repairNotes}
                          {h.rejectionReason && (
                            <div className="text-danger">Rejected: {h.rejectionReason}</div>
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

              <GoogleReadOnlyIssueMap latitude={issue.latitude} longitude={issue.longitude} />
            </Card>

            {(canTriagePriority || canMarkDuplicate || canAssign) && (
              <Card>
                <StatusTimeline events={issue.timeline} />
              </Card>
            )}
          </div>

          <div className="col-lg-5 d-flex flex-column gap-4">
            {canTriagePriority && (
              <Card>
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h2 className="h6 fw-bold mb-0">Triage &amp; Priority</h2>
                  <StatusBadge
                    status={issue.priority || 'OPEN'}
                    label={issue.priority ? formatEnum(issue.priority) : 'Untriaged'}
                  />
                </div>
                {issue.suggestedPriority && (
                  <div
                    className="p-3 rounded mb-3 border"
                    style={{ backgroundColor: 'var(--aqs-light-blue)' }}
                  >
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                      <span className="aqs-section-label mb-0">Auto-Suggested Priority</span>
                      <div className="d-flex align-items-center gap-2">
                        <StatusBadge status={issue.suggestedPriority.priority} />
                        <span className="small text-aqs-secondary">
                          Score {issue.suggestedPriority.score}
                        </span>
                      </div>
                    </div>
                    <div className="small mb-2">{issue.suggestedPriority.summary}</div>
                    {issue.suggestedPriority.factors?.length > 0 && (
                      <div className="d-flex flex-wrap gap-1 mb-2">
                        {issue.suggestedPriority.factors.map((f, idx) => (
                          <span key={idx} className="aqs-pill aqs-pill-neutral">
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      className="btn-sm"
                      onClick={() => setPriority(issue.suggestedPriority.priority)}
                    >
                      Apply Suggestion ({formatEnum(issue.suggestedPriority.priority)})
                    </Button>
                  </div>
                )}

                <form onSubmit={handleSetPriority}>
                  <div className="mb-3">
                    <label htmlFor="triage-priority-select" className="form-label fw-medium">
                      Assign / Override Priority
                    </label>
                    <StatusDropdown
                      id="triage-priority-select"
                      className="w-100"
                      grouped={false}
                      align="right"
                      showReset={false}
                      menuTitle="Select Priority"
                      ariaLabel="Assign or override priority"
                      value={priority}
                      onChange={setPriority}
                      options={[
                        { value: 'LOW', label: 'Low', shortLabel: 'Low', hint: 'Minor drip · 48h SLA target', tone: 'neutral' },
                        { value: 'MEDIUM', label: 'Medium', shortLabel: 'Medium', hint: 'Moderate leak · 24h SLA target', tone: 'primary' },
                        { value: 'HIGH', label: 'High', shortLabel: 'High', hint: 'Significant flow loss · 12h SLA target', tone: 'warning' },
                        { value: 'CRITICAL', label: 'Critical', shortLabel: 'Critical', hint: 'Emergency burst · 4h SLA target', tone: 'critical' }
                      ]}
                    />
                  </div>
                  <Input
                    label="Triage Note (optional)"
                    type="text"
                    placeholder="Reason for priority decision..."
                    value={triageNote}
                    onChange={(e) => setTriageNote(e.target.value)}
                  />
                  <Button type="submit" className="w-100">
                    {issue.status === 'OPEN' || issue.status === 'REOPENED'
                      ? 'Set Priority'
                      : 'Override AI / Set Priority'}
                  </Button>
                </form>
              </Card>
            )}

            {canMarkDuplicate && (
              <Card>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <IconCopy size={16} />
                  <h2 className="h6 fw-bold mb-0">Possible Duplicates Nearby</h2>
                </div>
                {candidates.length === 0 ? (
                  <EmptyState
                    title="No duplicate candidates detected"
                    description="No open, triaged, or reopened issues matched within 30 m GPS or 150 m visual photo similarity."
                  />
                ) : (
                  <ul className="list-group list-group-flush">
                    {candidates.map((c) => (
                      <li
                        key={c.id}
                        className="list-group-item px-0 d-flex justify-content-between align-items-center gap-2 flex-wrap"
                      >
                        <div>
                          <div className="fw-semibold small d-flex align-items-center flex-wrap gap-1">
                            <span>{formatIssueId(c.id)} — {c.distanceMeters} m away</span>
                            {c.visualSimilarityPercent > 0 && (
                              <span className="aqs-pill aqs-pill-primary">
                                {Math.round(c.visualSimilarityPercent)}% visual match
                              </span>
                            )}
                          </div>
                          <div className="small text-aqs-secondary">{c.address}</div>
                          {c.matchReason && (
                            <div className="small text-aqs-secondary">{c.matchReason}</div>
                          )}
                          <StatusBadge status={c.status} className="mt-1" />
                        </div>
                        <Button
                          variant="outline"
                          className="btn-sm"
                          onClick={() => handleMarkDuplicate(c.id)}
                        >
                          Merge as duplicate
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {canAssign && (
              <Card>
                <h2 className="h6 fw-bold mb-3">
                  {issue.activeAssignment ? 'Reassign Technician (Supervisor)' : 'Assign Technician'}
                </h2>
                <form onSubmit={handleAssign}>
                  <div className="mb-3">
                    <label htmlFor="supervisor-tech-select" className="form-label fw-medium">
                      Technician
                    </label>
                    <StatusDropdown
                      id="supervisor-tech-select"
                      className="w-100"
                      grouped={false}
                      align="right"
                      showReset={false}
                      allLabel="Select technician..."
                      menuTitle="Select Technician"
                      ariaLabel="Select field technician"
                      value={String(technicianId || '')}
                      onChange={setTechnicianId}
                      options={visibleTechnicians.map((t) => ({
                        value: String(t.id),
                        label: `${t.name}${t.blocked ? ' [Blocked]' : ''}`,
                        shortLabel: `${t.name} (${t.activeWorkload ?? 0} pending · ${t.completedCount ?? 0} completed)${t.blocked ? ' [Blocked]' : ''}`,
                        hint: `${t.activeWorkload ?? 0} pending · ${t.completedCount ?? 0} completed${t.baseAddress ? ` · ${t.baseAddress}` : ''}`,
                        tone: t.blocked
                          ? 'critical'
                          : (t.activeWorkload ?? 0) === 0
                            ? 'success'
                            : 'primary'
                      }))}
                    />
                  </div>
                  <div className="form-text mt-n2 mb-3">
                    {hasLocalFilter
                      ? 'Showing field technicians registered near this landmark/area.'
                      : 'No technician registered near this landmark/area; showing all technicians.'}
                  </div>
                  <DateTimePickerField
                    id="assign-due-at"
                    label="Due Date & Time"
                    value={dueAt}
                    onChange={setDueAt}
                    presets={[
                      { label: '+4h', offsetMinutes: 240 },
                      { label: '+24h', offsetMinutes: 1440 },
                      { label: '+48h', offsetMinutes: 2880 }
                    ]}
                  />
                  <Button type="submit" className="w-100">
                    {issue.activeAssignment ? 'Reassign Technician' : 'Assign Technician'}
                  </Button>
                </form>
              </Card>
            )}
            {!canTriagePriority && !canMarkDuplicate && !canAssign && (
              <Card>
                <StatusTimeline events={issue.timeline} />
              </Card>
            )}
          </div>
        </div>
      )}
    </PageContainer>
  )
}

export default CoordinatorIssueDetailPage
