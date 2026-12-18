import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { APIProvider, Map, Marker } from '@vis.gl/react-google-maps'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { formatEnum, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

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
  INSPECTING: { status: 'IN_PROGRESS', label: 'Start Repair (In Progress)' }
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
  const [mapFailed, setMapFailed] = useState(!GOOGLE_MAPS_API_KEY)

  const [statusNote, setStatusNote] = useState(QUICK_NOTES[0])
  const [beforeFile, setBeforeFile] = useState(null)
  const [repairNotes, setRepairNotes] = useState('')
  const [resolvedAt, setResolvedAt] = useState('')
  const [evidenceFile, setEvidenceFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)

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
    if (!evidenceFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(evidenceFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [evidenceFile])

  async function handleNextStatus() {
    const next = NEXT_STEP[wo?.status]
    if (!next) return
    if (!window.confirm(`Update work order #${id} to ${next.status}?`)) return
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.patch(`/api/work-orders/${id}/status`, {
        status: next.status,
        note: statusNote || undefined
      })
      setStatusNote('')
      setSuccess(`Status updated to ${next.status}.`)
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
      setSuccess('Before photo uploaded.')
      loadWorkOrder()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload before photo')
    }
  }

  async function handleResolutionSubmit(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      const formData = new FormData()
      formData.append('repairNotes', repairNotes)
      formData.append('resolvedAt', new Date(resolvedAt).toISOString())
      if (evidenceFile) {
        formData.append('file', evidenceFile)
      }
      await axiosClient.post(`/api/work-orders/${id}/resolution`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setRepairNotes('')
      setResolvedAt('')
      setEvidenceFile(null)
      setSuccess('Repair resolution submitted.')
      loadWorkOrder()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit resolution')
    }
  }

  const nextStep = wo ? NEXT_STEP[wo.status] : null
  const isOverdue = wo?.dueAt && new Date(wo.dueAt) < new Date() && wo.status !== 'RESOLVED'

  return (
    <PageContainer>
      <div className="mb-3">
        <Link to="/technician" className="text-decoration-none">
          &larr; Back to My Jobs
        </Link>
      </div>

      {loading && <Loader message="Loading work order..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {!loading && wo && (
        <>
          <Card className="mb-4">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
              <div>
                <h1 className="h4 fw-bold mb-1">
                  Work Order {wo.id} — {formatIssueId(wo.issue?.id)} ({formatEnum(wo.issue?.category)})
                </h1>
                <div className="text-muted small">{wo.issue?.address}</div>
              </div>
              <div className="d-flex gap-2 align-items-center flex-wrap">
                {isOverdue && <span className="badge bg-danger">Overdue</span>}
                {wo.issue?.severity && (
                  <span className="badge bg-secondary">
                    Reporter&apos;s severity: {formatEnum(wo.issue.severity)}
                  </span>
                )}
                {wo.issue?.priority && (
                  <span className="badge bg-warning text-dark">{formatEnum(wo.issue.priority)}</span>
                )}
                <StatusBadge status={wo.status} />
              </div>
            </div>

            <div className="mb-2">
              <div className="fw-semibold small text-muted">Description:</div>
              <p className="mb-0">{wo.issue?.description}</p>
            </div>

            <div className="small text-secondary mb-3">
              Due: {wo.dueAt ? new Date(wo.dueAt).toLocaleString() : '—'} | Coordinates:{' '}
              {wo.issue?.latitude}, {wo.issue?.longitude}{' '}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${wo.issue?.latitude},${wo.issue?.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="ms-2"
              >
                Open in Google Maps
              </a>
            </div>

            {wo.media?.length > 0 && (
              <div className="mb-3 d-flex gap-2 flex-wrap">
                {wo.media.map((m) => (
                  <ProtectedPhoto key={m.id} url={m.fileUrl} alt="Issue photo" />
                ))}
              </div>
            )}

            {!mapFailed && GOOGLE_MAPS_API_KEY && wo.issue ? (
              <div style={{ height: '240px', borderRadius: '0.5rem', overflow: 'hidden' }}>
                <APIProvider apiKey={GOOGLE_MAPS_API_KEY} onError={() => setMapFailed(true)}>
                  <Map
                    defaultCenter={{ lat: Number(wo.issue.latitude), lng: Number(wo.issue.longitude) }}
                    defaultZoom={15}
                  >
                    <Marker position={{ lat: Number(wo.issue.latitude), lng: Number(wo.issue.longitude) }} />
                  </Map>
                </APIProvider>
              </div>
            ) : (
              <div className="small text-muted">
                Map pin: {wo.issue?.latitude}, {wo.issue?.longitude}
              </div>
            )}
          </Card>

          {nextStep && (
            <Card className="mb-4">
              <h2 className="h5 fw-semibold mb-3">Update Status</h2>
              <div className="d-flex gap-2 flex-wrap mb-3">
                {QUICK_NOTES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-sm ${
                      statusNote === preset ? 'btn-aqua' : 'btn-outline-secondary'
                    }`}
                    onClick={() => setStatusNote(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <Button onClick={handleNextStatus}>{nextStep.label}</Button>
            </Card>
          )}

          {(wo.status === 'ACCEPTED' || wo.status === 'INSPECTING') && (
            <Card className="mb-4">
              <h2 className="h5 fw-semibold mb-3">Upload Before Photo</h2>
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
                <Button type="submit" variant="outline">
                  Upload Before Photo
                </Button>
              </form>
            </Card>
          )}

          {wo.status === 'IN_PROGRESS' && (
            <Card className="mb-4">
              <h2 className="h5 fw-semibold mb-3">Submit Repair</h2>
              <form onSubmit={handleResolutionSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-medium">Repair Notes</label>
                  <div className="d-flex gap-2 flex-wrap mb-2">
                    {RESOLUTION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`btn btn-sm ${
                          repairNotes === preset ? 'btn-aqua' : 'btn-outline-secondary'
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
                    value={repairNotes}
                    onChange={(e) => setRepairNotes(e.target.value)}
                    required
                  />
                </div>
                <Input
                  label="Completion Time"
                  type="datetime-local"
                  value={resolvedAt}
                  onChange={(e) => setResolvedAt(e.target.value)}
                  required
                />
                <div className="mb-3">
                  <label className="form-label fw-medium">Evidence Photo (JPG/PNG, max 5 MB)</label>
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
                      alt="Evidence preview"
                      className="img-fluid rounded border mt-2"
                      style={{ maxHeight: '180px' }}
                    />
                  )}
                </div>
                <Button type="submit">Submit Repair Resolution</Button>
              </form>
            </Card>
          )}

          {wo.resolution && (
            <Card className="mb-4">
              <h2 className="h5 fw-semibold mb-3">Resolution Proof</h2>
              <p className="mb-1">
                <strong>Repair Notes:</strong> {wo.resolution.repairNotes}
              </p>
              <div className="small text-muted mb-3">
                Completed: {new Date(wo.resolution.resolvedAt).toLocaleString()}
              </div>
              <ProtectedPhoto url={wo.resolution.evidenceUrl} alt="Resolution evidence" />
            </Card>
          )}

          <Card>
            <h2 className="h5 fw-semibold mb-3">Status Timeline</h2>
            {wo.timeline?.length === 0 ? (
              <p className="text-muted mb-0">No events recorded.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {wo.timeline.map((ev) => (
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
        </>
      )}
    </PageContainer>
  )
}

export default TechnicianWorkOrderDetailPage
