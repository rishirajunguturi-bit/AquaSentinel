import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useConfirm } from '../context/ConfirmContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import StatusDropdown from '../components/ui/StatusDropdown.jsx'
import { GoogleMultiIssueMap } from '../components/maps/GoogleMaps.jsx'
import { IconChart, IconCopy, IconWrench } from '../components/ui/Icons.jsx'
import { formatEnum, formatIssueId } from '../utils/formatters.js'

export function DuplicateDetectionPage() {
  const confirm = useConfirm()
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

      const candidateResponses = []
      const BATCH_SIZE = 4
      for (let i = 0; i < activeIssues.length; i += BATCH_SIZE) {
        const chunk = activeIssues.slice(i, i + BATCH_SIZE)
        const chunkResults = await Promise.all(
          chunk.map((issue) =>
            axiosClient
              .get(`/api/issues/${issue.id}/duplicate-candidates`)
              .then((r) => ({ issue, candidates: r.data || [] }))
              .catch(() => ({ issue, candidates: [] }))
          )
        )
        candidateResponses.push(...chunkResults)
      }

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
    const ok = await confirm({
      title: 'Confirm Duplicate Report',
      message: `Mark ${formatIssueId(duplicateIssueId)} as duplicate of ${formatIssueId(targetCanonicalId)}?`,
      confirmText: 'Confirm Duplicate',
      variant: 'warning'
    })
    if (!ok) return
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
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('FEWEST_PENDING')
  const [expandedTechIds, setExpandedTechIds] = useState({})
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

  const stats = useMemo(() => {
    const availableTechs = technicians.filter((t) => !t.blocked)
    const minPending =
      availableTechs.length > 0
        ? Math.min(...availableTechs.map((t) => t.activeWorkload ?? 0))
        : null
    const totalPending = technicians.reduce((sum, t) => sum + (t.activeWorkload ?? 0), 0)
    const totalCompleted = technicians.reduce((sum, t) => sum + (t.completedCount ?? 0), 0)
    return {
      totalTechs: technicians.length,
      availableCount: availableTechs.length,
      minPending,
      totalPending,
      totalCompleted
    }
  }, [technicians])

  const filteredTechnicians = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = technicians.filter((t) => {
      if (!q) return true
      const taskText = (t.pendingTasks || [])
        .map((task) => `${formatIssueId(task.issueId)} ${task.category || ''} ${task.landmark || ''} ${task.address || ''}`)
        .join(' ')
        .toLowerCase()
      return (
        (t.name || '').toLowerCase().includes(q) ||
        (t.baseAddress || '').toLowerCase().includes(q) ||
        taskText.includes(q)
      )
    })

    return list.slice().sort((a, b) => {
      if (sortBy === 'MOST_PENDING') {
        return (b.activeWorkload ?? 0) - (a.activeWorkload ?? 0)
      }
      if (sortBy === 'MOST_COMPLETED') {
        const diff = (b.completedCount ?? 0) - (a.completedCount ?? 0)
        return diff !== 0 ? diff : (a.activeWorkload ?? 0) - (b.activeWorkload ?? 0)
      }
      if (sortBy === 'NAME_ASC') {
        return (a.name || '').localeCompare(b.name || '')
      }
      // Default: FEWEST_PENDING (unblocked first, fewest pending, most completed)
      if (Boolean(a.blocked) !== Boolean(b.blocked)) return a.blocked ? 1 : -1
      const pendingDiff = (a.activeWorkload ?? 0) - (b.activeWorkload ?? 0)
      if (pendingDiff !== 0) return pendingDiff
      const doneDiff = (b.completedCount ?? 0) - (a.completedCount ?? 0)
      if (doneDiff !== 0) return doneDiff
      return (a.name || '').localeCompare(b.name || '')
    })
  }, [technicians, searchQuery, sortBy])

  function toggleExpanded(techId) {
    setExpandedTechIds((prev) => ({ ...prev, [techId]: !prev[techId] }))
  }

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
      subtitle="Fair workload dispatch prioritizes area technicians with the fewest pending tasks"
      headerRight={
        <span className="aqs-pill aqs-pill-primary">
          <IconWrench size={14} /> {triagedIssues.length} Awaiting Dispatch
        </span>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-kpi-label">Technicians</div>
            <div className="aqs-kpi-value">{stats.totalTechs}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-kpi-label">Available Now</div>
            <div className="aqs-kpi-value text-success">{stats.availableCount}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-kpi-label">Total Pending Tasks</div>
            <div className="aqs-kpi-value text-warning">{stats.totalPending}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-kpi-label">Completed Repairs</div>
            <div className="aqs-kpi-value" style={{ color: '#0875A5' }}>{stats.totalCompleted}</div>
          </div>
        </div>
      </div>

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
              <StatusDropdown
                id="dispatch-issue"
                className="w-100"
                grouped={false}
                align="left"
                showReset={false}
                menuTitle="Select Triaged Issue"
                ariaLabel="Select triaged issue to assign"
                value={selectedIssueId}
                onChange={setSelectedIssueId}
                options={triagedIssues.map((issue) => ({
                  value: String(issue.id),
                  label: `${formatIssueId(issue.id)} — ${formatEnum(issue.category)}`,
                  shortLabel: `${formatIssueId(issue.id)} — ${formatEnum(issue.category)} — ${issue.landmark || issue.address || ''}`,
                  hint: issue.landmark || issue.address || 'Triaged report awaiting dispatch',
                  tone:
                    issue.priority === 'CRITICAL'
                      ? 'critical'
                      : issue.priority === 'HIGH'
                        ? 'warning'
                        : 'primary'
                }))}
              />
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

      <Card className="mb-4" bodyClassName="p-3">
        <div className="row g-2 align-items-center">
          <div className="col-md-7">
            <input
              type="search"
              className="form-control aqua-input"
              placeholder="Search technician by name, area, or pending issue ID (e.g. AQS-0001)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="col-md-5">
            <StatusDropdown
              className="w-100"
              grouped={false}
              align="right"
              showReset={false}
              menuTitle="Sort Technicians"
              ariaLabel="Sort technicians by workload or completed tasks"
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: 'FEWEST_PENDING', label: 'Fewest Pending Tasks First', shortLabel: 'Sort: Fewest Pending Tasks First', hint: 'Recommended fair dispatch order', tone: 'success' },
                { value: 'MOST_PENDING', label: 'Most Pending Tasks First', shortLabel: 'Sort: Most Pending Tasks First', hint: 'Inspect highest open workload first', tone: 'warning' },
                { value: 'MOST_COMPLETED', label: 'Most Completed Repairs First', shortLabel: 'Sort: Most Completed Repairs First', hint: 'Rank by resolved work orders', tone: 'primary' },
                { value: 'NAME_ASC', label: 'Name (A-Z)', shortLabel: 'Sort: Name (A-Z)', hint: 'Alphabetical technician directory', tone: 'neutral' }
              ]}
            />
          </div>
        </div>
      </Card>

      <div className="row g-3">
        {filteredTechnicians.map((tech) => {
          const pendingTasks = tech.pendingTasks || []
          const isExpanded = Boolean(expandedTechIds[tech.id])
          const visibleTasks = isExpanded ? pendingTasks : pendingTasks.slice(0, 3)
          const pendingCount = tech.activeWorkload ?? pendingTasks.length
          const completedCount = tech.completedCount ?? 0
          const isNextRecommended =
            !tech.blocked && stats.minPending !== null && pendingCount === stats.minPending

          return (
            <div key={tech.id} className="col-lg-6">
              <Card bodyClassName="p-3 d-flex flex-column h-100">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span className="fw-bold" style={{ fontSize: '1.02rem', color: '#092D40' }}>
                        {tech.name}
                      </span>
                      {isNextRecommended && (
                        <span className="aqs-pill aqs-pill-primary">Next in Area Queue</span>
                      )}
                    </div>
                    <div className="small text-muted mt-1">
                      {tech.baseAddress || 'Service area not set'}
                      {tech.phone ? ` · ${tech.phone}` : ''}
                    </div>
                  </div>
                  <div className="d-flex align-items-center gap-1 flex-wrap justify-content-end">
                    {tech.blocked ? (
                      <span className="aqs-pill aqs-pill-critical">Blocked</span>
                    ) : (
                      <span className="aqs-pill aqs-pill-success">Available</span>
                    )}
                  </div>
                </div>

                <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                  <span className={`aqs-pill ${pendingCount === 0 ? 'aqs-pill-success' : 'aqs-pill-warning'}`}>
                    {pendingCount} Pending {pendingCount === 1 ? 'Task' : 'Tasks'}
                  </span>
                  <span className="aqs-pill aqs-pill-neutral">
                    {completedCount} Completed
                  </span>
                </div>

                <div
                  className="rounded-3 p-2 mb-3 flex-grow-1"
                  style={{ backgroundColor: '#F4F8FB', border: '1px solid #E2ECF3' }}
                >
                  <div className="d-flex justify-content-between align-items-center px-1 mb-2">
                    <span className="small fw-semibold text-uppercase" style={{ color: '#4B6478', letterSpacing: '0.03em' }}>
                      Pending Tasks ({pendingTasks.length})
                    </span>
                    {pendingTasks.length > 3 && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none"
                        onClick={() => toggleExpanded(tech.id)}
                      >
                        {isExpanded ? 'Show fewer' : `View all ${pendingTasks.length}`}
                      </button>
                    )}
                  </div>

                  {pendingTasks.length === 0 ? (
                    <div className="small text-muted px-1 py-2">
                      No pending tasks — ready for immediate dispatch.
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      {visibleTasks.map((task) => (
                        <div
                          key={task.workOrderId}
                          className="bg-white rounded-2 p-2"
                          style={{ border: '1px solid #E6EEF5' }}
                        >
                          <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              {task.issueId ? (
                                <Link
                                  to={`/coordinator/issues/${task.issueId}`}
                                  className="fw-semibold text-decoration-none"
                                  style={{ color: '#0875A5' }}
                                >
                                  {formatIssueId(task.issueId)}
                                </Link>
                              ) : (
                                <span className="fw-semibold">WO #{task.workOrderId}</span>
                              )}
                              <span className="small fw-medium" style={{ color: '#092D40' }}>
                                {formatEnum(task.category) || 'Water Issue'}
                              </span>
                            </div>
                            <div className="d-flex align-items-center gap-1 flex-wrap">
                              {task.priority && <StatusBadge status={task.priority} />}
                              {task.status && <StatusBadge status={task.status} />}
                            </div>
                          </div>
                          <div className="d-flex justify-content-between align-items-center gap-2 mt-1 small text-muted flex-wrap">
                            <span className="text-truncate" style={{ maxWidth: '65%' }}>
                              {task.landmark || task.address || 'Location unavailable'}
                            </span>
                            <span>
                              {task.dueAt ? `Due ${new Date(task.dueAt).toLocaleString()}` : 'No due date'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedIssueId ? (
                  <Button
                    className="w-100 mt-auto"
                    disabled={tech.blocked}
                    onClick={() => handleAssignTech(tech.id, tech.name)}
                  >
                    Assign to {formatIssueId(selectedIssueId)}
                  </Button>
                ) : (
                  <button type="button" className="btn btn-aqs-outline w-100 mt-auto" disabled>
                    No Issue Selected
                  </button>
                )}
              </Card>
            </div>
          )
        })}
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
