import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import { GoogleMultiIssueMap } from '../components/maps/GoogleMaps.jsx'
import { IconChart, IconCopy, IconCpu, IconWrench } from '../components/ui/Icons.jsx'
import { formatEnum, formatIssueId } from '../utils/formatters.js'

export function DuplicateDetectionPage() {
  const [pairs, setPairs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  async function loadPairs() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get('/api/issues', { params: { page: 0, size: 50 } })
      const activeIssues = (res.data?.content || []).filter(
        (i) =>
          ['OPEN', 'TRIAGED', 'REOPENED'].includes(i.status) &&
          i.mlModerationStatus !== 'CONFIRMED_FAKE'
      )

      const candidateResponses = await Promise.all(
        activeIssues.map((issue) =>
          axiosClient
            .get(`/api/issues/${issue.id}/duplicate-candidates`)
            .then((r) => ({ issue, candidates: r.data || [] }))
            .catch(() => ({ issue, candidates: [] }))
        )
      )

      const seen = new Set()
      const collected = []
      for (const { issue, candidates } of candidateResponses) {
        for (const cand of candidates) {
          const minId = Math.min(issue.id, cand.id)
          const maxId = Math.max(issue.id, cand.id)
          const key = `${minId}-${maxId}`
          if (seen.has(key)) continue
          seen.add(key)
          collected.push({ issue, candidate: cand })
        }
      }
      setPairs(collected)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to scan duplicate candidates')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPairs()
  }, [])

  async function handleConfirmDuplicate(duplicateIssueId, targetCanonicalId) {
    if (!window.confirm(`Mark ${formatIssueId(duplicateIssueId)} as duplicate of ${formatIssueId(targetCanonicalId)}?`)) {
      return
    }
    try {
      setError(null)
      setSuccess(null)
      await axiosClient.patch(`/api/issues/${duplicateIssueId}/triage`, {
        duplicateOf: targetCanonicalId,
        note: `Confirmed duplicate within 30m of ${formatIssueId(targetCanonicalId)}`
      })
      setSuccess(`${formatIssueId(duplicateIssueId)} marked as Duplicate of ${formatIssueId(targetCanonicalId)}.`)
      loadPairs()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to confirm duplicate')
    }
  }

  const avgDistance = useMemo(() => {
    if (pairs.length === 0) return '—'
    const total = pairs.reduce((acc, p) => acc + (p.candidate.distanceMeters || 0), 0)
    return `${Math.round(total / pairs.length)} m`
  }, [pairs])

  return (
    <PageContainer
      title="Automated Duplicate Detection"
      subtitle="Compare ONNX image similarity, GPS distance, and category matches across active reports"
      headerRight={
        <span className="aqs-pill aqs-pill-success">
          <IconCopy size={14} /> Visual + 30m/150m GPS
        </span>
      }
    >
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Flagged Pairs</div>
            <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-warning-text)' }}>
              {pairs.length}
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Avg GPS Distance</div>
            <div className="fs-2 fw-bold">{avgDistance}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-2">Detection Rule</div>
            <div className="small text-aqs-secondary">
              Matches active reports within 30 m GPS or up to 150 m when ONNX image embeddings reach 75%+ similarity.
            </div>
          </div>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        {loading && <Loader message="Scanning active reports within 30m..." />}
        {!loading && pairs.length === 0 && (
          <EmptyState
            title="No duplicate pairs detected"
            description="No open, triaged, or reopened issues currently have another matching report within 30 meters."
          />
        )}

        {!loading && pairs.length > 0 && (
          <div className="d-flex flex-column gap-3">
            {pairs.map(({ issue, candidate }) => (
              <div
                key={`${issue.id}-${candidate.id}`}
                className="p-3 rounded"
                style={{ border: '1px solid var(--aqs-warning)', backgroundColor: '#FFFDF7' }}
              >
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span className="aqs-pill aqs-pill-warning">{candidate.distanceMeters} m away</span>
                    {candidate.visualSimilarityPercent > 0 && (
                      <span className="aqs-pill aqs-pill-primary">
                        {Math.round(candidate.visualSimilarityPercent)}% visual match
                      </span>
                    )}
                    <span className="small fw-semibold">{formatEnum(issue.category)}</span>
                    {candidate.matchReason && (
                      <span className="small text-aqs-secondary">· {candidate.matchReason}</span>
                    )}
                  </div>
                  <div className="d-flex gap-2 flex-wrap">
                    <Link to={`/coordinator/issues/${issue.id}`} className="btn btn-aqs-outline btn-sm">
                      View Triage Detail
                    </Link>
                    <Button
                      className="btn-sm"
                      onClick={() => handleConfirmDuplicate(issue.id, candidate.id)}
                    >
                      Confirm Duplicate
                    </Button>
                  </div>
                </div>
                <div className="row g-3">
                  <div className="col-md-6">
                    <div className="p-3 bg-white rounded border">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="aqs-id">{formatIssueId(issue.id)}</span>
                        <StatusBadge status={issue.status} />
                      </div>
                      <div className="small text-aqs-secondary">{issue.address}</div>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="p-3 bg-white rounded border">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="aqs-id">{formatIssueId(candidate.id)}</span>
                        <StatusBadge status={candidate.status} />
                      </div>
                      <div className="small text-aqs-secondary">{candidate.address}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageContainer>
  )
}

export function TechnicianDispatchPage() {
  const [triagedIssues, setTriagedIssues] = useState([])
  const [technicians, setTechnicians] = useState([])
  const [selectedIssueId, setSelectedIssueId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  async function loadDispatchData() {
    try {
      setLoading(true)
      setError(null)
      const [issueRes, techRes] = await Promise.all([
        axiosClient.get('/api/issues', { params: { status: 'TRIAGED', page: 0, size: 50 } }),
        axiosClient.get('/api/users/technicians')
      ])
      const awaiting = (issueRes.data?.content || []).filter((i) => !i.activeAssignment)
      setTriagedIssues(awaiting)
      setTechnicians(techRes.data || [])
      if (awaiting.length > 0) {
        setSelectedIssueId((prev) =>
          awaiting.some((i) => String(i.id) === String(prev)) ? prev : String(awaiting[0].id)
        )
      } else {
        setSelectedIssueId('')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dispatch queue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDispatchData()
  }, [])

  async function handleAssignTech(techId, techName) {
    if (!selectedIssueId) return
    if (!dueAt) {
      setError('Please set a Due Date & Time before assigning a technician.')
      return
    }
    try {
      setError(null)
      setSuccess(null)
      await axiosClient.post(`/api/issues/${selectedIssueId}/assignments`, {
        technicianId: techId,
        dueAt: new Date(dueAt).toISOString()
      })
      setSuccess(`Assigned ${formatIssueId(selectedIssueId)} to ${techName}.`)
      loadDispatchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign technician')
    }
  }

  return (
    <PageContainer
      title="Technician Dispatch & Workload"
      subtitle="Assign triaged water-loss issues to field technicians"
      headerRight={
        <span className="aqs-pill aqs-pill-primary">
          <IconWrench size={14} /> {triagedIssues.length} Awaiting Dispatch
        </span>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card className="mb-4">
        {loading && <Loader message="Loading dispatch queue..." />}
        {!loading && triagedIssues.length === 0 && (
          <EmptyState
            title="No triaged issues awaiting dispatch"
            description="Triage open issues first from Overview & Issues to assign them to technicians."
          />
        )}
        {!loading && triagedIssues.length > 0 && (
          <div className="row g-3 align-items-start">
            <div className="col-md-7">
              <label htmlFor="dispatch-issue" className="form-label fw-medium">
                Select Triaged Issue
              </label>
              <select
                id="dispatch-issue"
                className="form-select aqua-input"
                value={selectedIssueId}
                onChange={(e) => setSelectedIssueId(e.target.value)}
              >
                {triagedIssues.map((issue) => (
                  <option key={issue.id} value={issue.id}>
                    {formatIssueId(issue.id)} — {formatEnum(issue.category)} — {issue.landmark || issue.address}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-5">
              <DateTimePickerField
                id="dispatch-due-at"
                label="Due Date & Time"
                value={dueAt}
                onChange={setDueAt}
                className="mb-0"
                presets={[
                  { label: '+4h', offsetMinutes: 240 },
                  { label: '+24h', offsetMinutes: 1440 },
                  { label: '+48h', offsetMinutes: 2880 }
                ]}
              />
            </div>
          </div>
        )}
      </Card>

      <div className="row g-3">
        {technicians.map((tech) => (
          <div key={tech.id} className="col-md-6 col-xl-4">
            <Card bodyClassName="p-3">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="fw-bold">{tech.name}</div>
                <div className="d-flex align-items-center gap-1">
                  <span className="aqs-pill aqs-pill-neutral">
                    {tech.activeWorkload ?? 0} active
                  </span>
                  {tech.blocked ? (
                    <span className="aqs-pill aqs-pill-critical">Blocked</span>
                  ) : (
                    <span className="aqs-pill aqs-pill-success">Available</span>
                  )}
                </div>
              </div>
              {selectedIssueId ? (
                <Button
                  className="w-100"
                  disabled={tech.blocked}
                  onClick={() => handleAssignTech(tech.id, tech.name)}
                >
                  Assign to {formatIssueId(selectedIssueId)}
                </Button>
              ) : (
                <button type="button" className="btn btn-aqs-outline w-100" disabled>
                  No Issue Selected
                </button>
              )}
            </Card>
          </div>
        ))}
      </div>
    </PageContainer>
  )
}

export function AnalyticsMapPage() {
  const [summary, setSummary] = useState(null)
  const [issues, setIssues] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const [perfRes, issuesRes] = await Promise.all([
          axiosClient.get('/api/reports/service-performance'),
          axiosClient.get('/api/issues', { params: { page: 0, size: 100 } })
        ])
        setSummary(perfRes.data)
        setIssues(issuesRes.data?.content || [])
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load analytics')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  async function handleExportCsv() {
    try {
      const res = await axiosClient.get('/api/reports/export', { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = 'aquasentinel-issues.csv'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError('Failed to export CSV report')
    }
  }

  const countsByStatus = summary?.countsByStatus || {}
  const totalIssues = summary?.totalIssues || 0
  const statusEntries = Object.entries(countsByStatus)
  const mappableCount = issues.filter(
    (i) => i.latitude !== null && i.latitude !== undefined && i.longitude !== null && i.longitude !== undefined
  ).length

  return (
    <PageContainer
      title="Analytics & Live Issue Map"
      subtitle="Service performance metrics and geographic distribution of reported leaks"
      headerRight={
        <Button variant="outline" onClick={handleExportCsv}>
          Export CSV Report
        </Button>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      {loading && <Loader message="Loading analytics and issue map..." />}

      {!loading && (
        <div className="row g-4">
          <div className="col-lg-5">
            <Card className="h-100">
              <div className="d-flex align-items-center gap-2 fw-bold mb-3">
                <IconChart size={16} /> Status Breakdown
              </div>
              {statusEntries.length === 0 ? (
                <p className="text-aqs-secondary small mb-0">No status records yet.</p>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {statusEntries.map(([statusKey, count]) => {
                    const pct = totalIssues > 0 ? Math.round((Number(count) / totalIssues) * 100) : 0
                    return (
                      <div key={statusKey}>
                        <div className="d-flex justify-content-between small mb-1">
                          <span className="fw-medium">{formatEnum(statusKey)}</span>
                          <span className="text-aqs-secondary">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="progress" style={{ height: '7px', backgroundColor: '#E2E8F0' }}>
                          <div
                            className="progress-bar"
                            style={{ width: `${pct}%`, backgroundColor: 'var(--aqs-primary)' }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>
          <div className="col-lg-7">
            <Card className="h-100">
              <div className="fw-bold mb-3">Reported Issues Map ({mappableCount} pins)</div>
              <GoogleMultiIssueMap issues={issues} height="340px" />
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  )
}

export function WorkflowAutomationPage() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    async function loadStats() {
      try {
        setLoading(true)
        const res = await axiosClient.get('/api/coordinator/automation-status')
        if (active) setStats(res.data)
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load automation overview')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadStats()
    return () => {
      active = false
    }
  }, [])

  return (
    <PageContainer
      title="Intelligent Workflow Automation"
      subtitle="Live ML verification, severity classification, workload-aware dispatch & escalation"
      headerRight={
        <span className="aqs-pill aqs-pill-success">
          <IconCpu size={14} /> ML + Rule Engine Active
        </span>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      {loading && <Loader message="Loading live automation metrics..." />}

      {!loading && stats && (
        <div className="row g-3 mb-4">
          <div className="col-6 col-md-3">
            <div className="aqs-kpi-card">
              <div className="aqs-section-label mb-1">ML Verified Leaks</div>
              <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-success-text)' }}>
                {stats.verifiedByMl ?? 0}
              </div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="aqs-kpi-card">
              <div className="aqs-section-label mb-1">Auto-Dispatched</div>
              <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-primary)' }}>
                {stats.autoAssigned ?? 0}
              </div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="aqs-kpi-card">
              <div className="aqs-section-label mb-1">Escalated</div>
              <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-critical)' }}>
                {stats.escalated ?? 0}
              </div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="aqs-kpi-card">
              <div className="aqs-section-label mb-1">Pending ML Review</div>
              <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-warning-text)' }}>
                {stats.pendingMlReview ?? 0}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="row g-3">
        <div className="col-md-6">
          <Card className="h-100">
            <div className="aqs-section-label mb-2" style={{ color: 'var(--aqs-primary)' }}>
              1. ONNX Leakage Verification &amp; Fake Prevention
            </div>
            <h2 className="h6 fw-bold mb-2">
              Local ONNX Verification ({stats?.modelVersion || 'aquasentinel-mobilenetv3-binary-v2'})
            </h2>
            <p className="small text-aqs-secondary mb-3">
              Every uploaded report photo is analyzed immediately. Positive leaks trigger automation; uncertain or negative photos are held for Coordinator verification (with 3-strike ban tracking).
            </p>
            <Link to="/coordinator" className="btn btn-aqs-outline btn-sm">
              Review Flagged Reports
            </Link>
          </Card>
        </div>

        <div className="col-md-6">
          <Card className="h-100">
            <div className="aqs-section-label mb-2" style={{ color: 'var(--aqs-primary)' }}>
              2. Duplicate Detection
            </div>
            <h2 className="h6 fw-bold mb-2">30m GPS + 150m Visual Similarity</h2>
            <p className="small text-aqs-secondary mb-3">
              Automatically compares active same-category issues by GPS distance and MobileNetV3 embeddings, alerting regional supervisors when matches occur.
            </p>
            <Link to="/coordinator/duplicates" className="btn btn-aqs-outline btn-sm">
              Open Duplicate Detection
            </Link>
          </Card>
        </div>

        <div className="col-md-6">
          <Card className="h-100">
            <div className="aqs-section-label mb-2" style={{ color: 'var(--aqs-primary)' }}>
              3. Smart Severity &amp; Auto-Dispatch
            </div>
            <h2 className="h6 fw-bold mb-2">
              Location, Availability &amp; Workload Scoring ({stats?.availableTechnicians ?? 0}/{stats?.totalRegionalTechnicians ?? 0} Available)
            </h2>
            <p className="small text-aqs-secondary mb-3">
              Computes Low/Medium/High/Critical priority and automatically assigns the highest-scoring active technician nearby based on distance, active workload, and urgency SLA.
            </p>
            <Link to="/coordinator/dispatch" className="btn btn-aqs-outline btn-sm">
              View Technician Workload
            </Link>
          </Card>
        </div>

        <div className="col-md-6">
          <Card className="h-100">
            <div className="aqs-section-label mb-2" style={{ color: 'var(--aqs-primary)' }}>
              4. Escalation &amp; Supervisor Override
            </div>
            <h2 className="h6 fw-bold mb-2">Supervisor Oversight</h2>
            <p className="small text-aqs-secondary mb-3">
              When no technician is eligible or available within capacity, incidents escalate automatically to the regional Coordinator &amp; Primary Admin with override and reassignment controls.
            </p>
            <Link to="/coordinator" className="btn btn-aqs-outline btn-sm">
              Manage Active Queue
            </Link>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}
