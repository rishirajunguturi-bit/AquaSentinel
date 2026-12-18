import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { APIProvider, Map, Marker } from '@vis.gl/react-google-maps'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import { formatEnum, formatIssueId, formatNotificationMessage } from '../utils/formatters.js'

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

function ProtectedPhoto({ url }) {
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

  if (loading) {
    return (
      <div className="border rounded p-3 bg-light text-muted small">
        Loading photo...
      </div>
    )
  }
  if (failed || !src) {
    return (
      <div className="border rounded p-3 bg-light text-danger small">
        Failed to load photo.
      </div>
    )
  }
  return <img src={src} alt="Issue evidence" className="img-fluid rounded border" style={{ maxHeight: '220px' }} />
}

function CoordinatorIssueDetailPage() {
  const { id } = useParams()
  const [issue, setIssue] = useState(null)
  const [technicians, setTechnicians] = useState([])
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [mapFailed, setMapFailed] = useState(!GOOGLE_MAPS_API_KEY)

  const [priority, setPriority] = useState('MEDIUM')
  const [triageNote, setTriageNote] = useState('')
  const [technicianId, setTechnicianId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [updateMessage, setUpdateMessage] = useState('')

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
      if (techRes.data?.length > 0 && !technicianId) {
        setTechnicianId(String(techRes.data[0].id))
      }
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
      await axiosClient.patch(`/api/issues/${id}/triage`, {
        priority,
        note: triageNote || undefined
      })
      setTriageNote('')
      setSuccess(`Issue triaged with priority ${priority}.`)
      loadData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to triage issue')
    }
  }

  async function handleMarkDuplicate(targetId) {
    if (!window.confirm(`Mark Issue #${id} as a duplicate of Issue #${targetId}?`)) {
      return
    }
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
      await axiosClient.post(`/api/issues/${id}/assignments`, {
        technicianId: Number(technicianId),
        dueAt: new Date(dueAt).toISOString()
      })
      setSuccess('Technician assigned successfully.')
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

  const canTriagePriority = issue && (issue.status === 'OPEN' || issue.status === 'REOPENED')
  const canMarkDuplicate =
    issue && (issue.status === 'OPEN' || issue.status === 'TRIAGED' || issue.status === 'REOPENED')
  const canAssign = issue && issue.status === 'TRIAGED' && issue.priority && !issue.activeAssignment

  return (
    <PageContainer>
      <div className="mb-3">
        <Link to="/coordinator" className="text-decoration-none">
          &larr; Back to board
        </Link>
      </div>

      {loading && <Loader message="Loading issue..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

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
                {issue.severity && (
                  <span className="badge bg-secondary">
                    Reporter&apos;s severity: {formatEnum(issue.severity)}
                  </span>
                )}
                {issue.priority && (
                  <span className="badge bg-warning text-dark">{formatEnum(issue.priority)}</span>
                )}
                <StatusBadge status={issue.status} />
              </div>
            </div>
            <div className="mb-2">
              <div className="fw-semibold small text-muted">Description:</div>
              <p className="mb-0">{issue.description}</p>
            </div>
            <div className="small text-secondary mb-3">
              Reporter: <strong>{issue.reporterName || `#${issue.reporterId}`}</strong> | Coordinates:{' '}
              {issue.latitude}, {issue.longitude} | Created:{' '}
              {new Date(issue.createdAt).toLocaleString()}
            </div>

            {issue.activeAssignment && (
              <div className="alert alert-info py-2 small mb-3">
                <strong>Assigned to:</strong> {issue.activeAssignment.technicianName} |{' '}
                <strong>Due:</strong> {new Date(issue.activeAssignment.dueAt).toLocaleString()} |{' '}
                <strong>Work Order Status:</strong>{' '}
                <StatusBadge status={issue.activeAssignment.status} />
              </div>
            )}

            {issue.media?.length > 0 && (
              <div className="mb-3 d-flex gap-2 flex-wrap">
                {issue.media.map((m) => (
                  <ProtectedPhoto key={m.id} url={m.fileUrl} />
                ))}
              </div>
            )}

            {issue.resolution && (
              <div className="border rounded p-3 bg-light mb-3">
                <h3 className="h6 fw-semibold mb-1">Repair Resolution</h3>
                <p className="mb-1 small">
                  <strong>Repair Notes:</strong> {issue.resolution.repairNotes}
                </p>
                <div className="small text-muted mb-2">
                  Completed: {new Date(issue.resolution.resolvedAt).toLocaleString()}
                </div>
                <ProtectedPhoto url={issue.resolution.evidenceUrl} />
              </div>
            )}

            {!mapFailed && GOOGLE_MAPS_API_KEY ? (
              <div style={{ height: '240px', borderRadius: '0.5rem', overflow: 'hidden' }}>
                <APIProvider apiKey={GOOGLE_MAPS_API_KEY} onError={() => setMapFailed(true)}>
                  <Map
                    defaultCenter={{ lat: Number(issue.latitude), lng: Number(issue.longitude) }}
                    defaultZoom={15}
                  >
                    <Marker position={{ lat: Number(issue.latitude), lng: Number(issue.longitude) }} />
                  </Map>
                </APIProvider>
              </div>
            ) : (
              <div className="small text-muted">
                Map pin: {issue.latitude}, {issue.longitude}
              </div>
            )}
          </Card>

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

          <div className="row g-4">
            {canTriagePriority && (
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Set Priority (Triage)</h2>
                  <form onSubmit={handleSetPriority}>
                    <Input
                      label="Priority"
                      as="select"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                    </Input>
                    <Input
                      label="Note (optional)"
                      type="text"
                      value={triageNote}
                      onChange={(e) => setTriageNote(e.target.value)}
                    />
                    <Button type="submit">Set Priority</Button>
                  </form>
                </Card>
              </div>
            )}

            {canMarkDuplicate && (
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Possible duplicates nearby</h2>
                  {candidates.length === 0 ? (
                    <EmptyState
                      title="No similar issues within 30 m"
                      description="No open or triaged issues with the same category were found nearby."
                    />
                  ) : (
                    <ul className="list-group list-group-flush">
                      {candidates.map((c) => (
                        <li
                          key={c.id}
                          className="list-group-item px-0 d-flex justify-content-between align-items-center gap-2 flex-wrap"
                        >
                          <div>
                            <div className="fw-semibold small">
                              #{c.id} — {c.distanceMeters} m away
                            </div>
                            <div className="small text-muted">{c.address}</div>
                            <StatusBadge status={c.status} className="mt-1" />
                          </div>
                          <Button
                            variant="outline"
                            className="btn-sm"
                            onClick={() => handleMarkDuplicate(c.id)}
                          >
                            Mark as duplicate of this
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            {canAssign && (
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Assign Technician</h2>
                  <form onSubmit={handleAssign}>
                    <Input
                      label="Technician"
                      as="select"
                      value={technicianId}
                      onChange={(e) => setTechnicianId(e.target.value)}
                      required
                    >
                      {technicians
                        .slice()
                        .sort((a, b) => {
                          const addr = (issue?.address || '').toLowerCase()
                          const aMatch = a.baseAddress && addr.includes(a.baseAddress.toLowerCase()) ? 1 : 0
                          const bMatch = b.baseAddress && addr.includes(b.baseAddress.toLowerCase()) ? 1 : 0
                          return bMatch - aMatch
                        })
                        .map((t) => {
                          const addr = (issue?.address || '').toLowerCase()
                          const isMatch = t.baseAddress && addr.includes(t.baseAddress.toLowerCase())
                          return (
                            <option key={t.id} value={t.id}>
                              {t.name}
                              {t.baseAddress ? ` — ${t.baseAddress}` : ''}
                              {isMatch ? ' (Area match)' : ''}
                              {t.blocked ? ' [Blocked]' : ''}
                            </option>
                          )
                        })}
                    </Input>
                    <Input
                      label="Due Date & Time"
                      type="datetime-local"
                      value={dueAt}
                      onChange={(e) => setDueAt(e.target.value)}
                      required
                    />
                    <Button type="submit">Assign Technician</Button>
                  </form>
                </Card>
              </div>
            )}
          </div>
        </>
      )}
    </PageContainer>
  )
}

export default CoordinatorIssueDetailPage
