import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import { IconAlertTriangle, IconCheckCircle, IconCopy, IconShield } from '../components/ui/Icons.jsx'
import { formatEnum, formatIssueId } from '../utils/formatters.js'

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Telangana',
  'Karnataka',
  'Tamil Nadu',
  'Kerala',
  'Maharashtra',
  'Delhi',
  'Gujarat',
  'Rajasthan',
  'West Bengal',
  'Uttar Pradesh'
]

function AdminManagementPage() {
  const [activeTab, setActiveTab] = useState('users')
  const [users, setUsers] = useState([])
  const [invitations, setInvitations] = useState([])
  const [flaggedIssues, setFlaggedIssues] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Filters for Users & Strikes tab
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Sub-coordinator invite state
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteState, setInviteState] = useState('Andhra Pradesh')
  const [inviteDistrict, setInviteDistrict] = useState('')
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('')

  // Direct sub-coordinator create state
  const [subName, setSubName] = useState('')
  const [subEmail, setSubEmail] = useState('')
  const [subPassword, setSubPassword] = useState('')
  const [subState, setSubState] = useState('Andhra Pradesh')
  const [subDistrict, setSubDistrict] = useState('')
  const [subPhone, setSubPhone] = useState('')

  // Region edit + Warning history drawers
  const [editingRegionUser, setEditingRegionUser] = useState(null)
  const [editRegionState, setEditRegionState] = useState('')
  const [editRegionDistrict, setEditRegionDistrict] = useState('')
  const [selectedWarningsUser, setSelectedWarningsUser] = useState(null)

  async function loadAll() {
    try {
      setLoading(true)
      setError(null)
      const [usersRes, invitesRes, issuesRes] = await Promise.all([
        axiosClient.get('/api/admin/users'),
        axiosClient.get('/api/admin/sub-coordinators/invitations'),
        axiosClient.get('/api/issues', { params: { page: 0, size: 100 } })
      ])
      setUsers(usersRes.data || [])
      setInvitations(invitesRes.data || [])
      const allIssues = issuesRes.data?.content || []
      setFlaggedIssues(
        allIssues.filter(
          (i) =>
            i.mlModerationStatus === 'PENDING_VERIFICATION' ||
            i.mlModerationStatus === 'CONFIRMED_FAKE' ||
            i.mlManualReviewRequired
        )
      )
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin console data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const subCoordinators = useMemo(
    () => users.filter((u) => u.role === 'COORDINATOR' && !u.primaryCoordinator),
    [users]
  )

  const managedMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return users.filter((u) => {
      if (u.role === 'COORDINATOR') return false
      if (roleFilter && u.role !== roleFilter) return false
      if (statusFilter && u.accountStatus !== statusFilter) return false
      if (q) {
        const hay = `${u.name} ${u.email} ${u.baseAddress || ''} ${u.phone || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [users, roleFilter, statusFilter, searchQuery])

  const kpis = useMemo(() => {
    const reportersAndTechs = users.filter((u) => u.role !== 'COORDINATOR').length
    const flaggedOrBanned = users.filter(
      (u) => u.accountStatus === 'BANNED' || u.accountStatus === 'SUSPENDED' || (u.violationCount || 0) > 0
    ).length
    return {
      totalUsers: users.length,
      subCoordinators: subCoordinators.length,
      reportersAndTechs,
      flaggedOrBanned
    }
  }, [users, subCoordinators])

  async function handleGenerateInvite(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setGeneratedInviteUrl('')
    try {
      const res = await axiosClient.post('/api/admin/sub-coordinators/invite', {
        email: inviteEmail,
        name: inviteName || null,
        assignedState: inviteState || null,
        assignedDistrict: inviteDistrict || null,
        expiresHours: 48
      })
      const fullUrl = `${window.location.origin}${res.data.invitePath}`
      setGeneratedInviteUrl(fullUrl)
      setInviteEmail('')
      setInviteName('')
      setInviteDistrict('')
      setSuccess(`Single-use Sub-Coordinator invite created for ${res.data.email}.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create coordinator invitation')
    }
  }

  async function handleDirectAddSubCoordinator(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post('/api/admin/sub-coordinators', {
        name: subName,
        email: subEmail,
        password: subPassword,
        assignedState: subState || null,
        assignedDistrict: subDistrict || null,
        phone: subPhone || null
      })
      setSubName('')
      setSubEmail('')
      setSubPassword('')
      setSubDistrict('')
      setSubPhone('')
      setSuccess('Sub-Coordinator account added and assigned to region.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add Sub-Coordinator')
    }
  }

  async function handleSaveRegion(e) {
    e.preventDefault()
    if (!editingRegionUser) return
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.patch(`/api/admin/sub-coordinators/${editingRegionUser.id}/region`, {
        assignedState: editRegionState || null,
        assignedDistrict: editRegionDistrict || null
      })
      setEditingRegionUser(null)
      setSuccess('Assigned region updated.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update region')
    }
  }

  async function handleStatusChange(user, nextStatus) {
    const label = nextStatus === 'BANNED' ? 'permanently ban' : nextStatus === 'SUSPENDED' ? 'suspend' : 'reactivate'
    let reason = ''
    if (nextStatus !== 'ACTIVE') {
      reason = window.prompt(`Enter reason to ${label} ${user.name}:`, '')
      if (reason === null) return
    }
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.patch(`/api/admin/users/${user.id}/status`, {
        accountStatus: nextStatus,
        reason: reason || null
      })
      setSuccess(`${user.name} updated to ${formatEnum(nextStatus)}.`)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update account status')
    }
  }

  async function handleDeleteUser(user) {
    if (!window.confirm(`Remove user ${user.name} (${user.email}) permanently?`)) return
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.delete(`/api/admin/users/${user.id}`)
      setSuccess(`Removed ${user.name}.`)
      if (selectedWarningsUser?.id === user.id) setSelectedWarningsUser(null)
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove user')
    }
  }

  async function handleRevokeInvite(inviteId) {
    setError(null)
    setSuccess(null)
    try {
      await axiosClient.post(`/api/admin/sub-coordinators/invitations/${inviteId}/revoke`)
      setSuccess('Invitation revoked.')
      loadAll()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke invitation')
    }
  }

  function copyLink() {
    if (!generatedInviteUrl) return
    navigator.clipboard?.writeText(generatedInviteUrl)
    setSuccess('Single-use invitation URL copied to clipboard.')
  }

  return (
    <PageContainer
      title="Super Admin & Access Governance"
      subtitle="Primary Coordinator control over Sub-Coordinators, users, and ML fake-report enforcement"
      headerRight={
        <span className="aqs-pill aqs-pill-success">
          <IconShield size={14} /> Primary Coordinator (Super Admin)
        </span>
      }
    >
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-1">Total Accounts</div>
            <div className="fs-2 fw-bold">{kpis.totalUsers}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-1">Sub-Coordinators</div>
            <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-primary)' }}>
              {kpis.subCoordinators}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-1">Reporters &amp; Techs</div>
            <div className="fs-2 fw-bold">{kpis.reportersAndTechs}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="aqs-kpi-card">
            <div className="aqs-section-label mb-1">Warned / Banned</div>
            <div className="fs-2 fw-bold" style={{ color: 'var(--aqs-critical)' }}>
              {kpis.flaggedOrBanned}
            </div>
          </div>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="d-flex flex-wrap gap-2 mb-4">
        <Button
          variant={activeTab === 'users' ? 'primary' : 'outline'}
          className="btn-sm"
          onClick={() => setActiveTab('users')}
        >
          Users &amp; Strike Moderation ({managedMembers.length})
        </Button>
        <Button
          variant={activeTab === 'subcoords' ? 'primary' : 'outline'}
          className="btn-sm"
          onClick={() => setActiveTab('subcoords')}
        >
          Sub-Coordinators &amp; Invitations ({subCoordinators.length})
        </Button>
        <Button
          variant={activeTab === 'mlqueue' ? 'primary' : 'outline'}
          className="btn-sm"
          onClick={() => setActiveTab('mlqueue')}
        >
          Suspicious ML Verification Queue ({flaggedIssues.length})
        </Button>
      </div>

      {loading && <Loader message="Loading Super Admin governance data..." />}

      {!loading && activeTab === 'users' && (
        <div className="row g-4">
          <div className={selectedWarningsUser ? 'col-lg-8' : 'col-12'}>
            <Card bodyClassName="p-0">
              <div className="p-4 pb-3">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <h2 className="h6 fw-bold mb-0">Reporters &amp; Field Technicians</h2>
                  <div className="d-flex gap-2 flex-wrap">
                    <input
                      type="text"
                      className="form-control form-control-sm aqua-input"
                      style={{ width: '190px' }}
                      placeholder="Search name, email, area..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <select
                      className="form-select form-select-sm aqua-input"
                      style={{ width: '130px' }}
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                    >
                      <option value="">All Roles</option>
                      <option value="REPORTER">Reporters</option>
                      <option value="TECHNICIAN">Technicians</option>
                    </select>
                    <select
                      className="form-select form-select-sm aqua-input"
                      style={{ width: '130px' }}
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="">All Statuses</option>
                      <option value="ACTIVE">Active</option>
                      <option value="SUSPENDED">Suspended</option>
                      <option value="BANNED">Banned</option>
                    </select>
                  </div>
                </div>
              </div>

              {managedMembers.length === 0 ? (
                <div className="p-4 pt-0">
                  <EmptyState title="No matching users" description="Adjust filters or create a new user." />
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle aqs-table mb-0">
                    <thead>
                      <tr>
                        <th className="ps-4">User</th>
                        <th>Role</th>
                        <th>Strikes</th>
                        <th>Status</th>
                        <th className="pe-4 text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managedMembers.map((u) => (
                        <tr key={u.id}>
                          <td className="ps-4">
                            <div className="fw-semibold">{u.name}</div>
                            <div className="small text-aqs-secondary">{u.email}</div>
                            {u.baseAddress && (
                              <div className="small text-aqs-secondary">{u.baseAddress}</div>
                            )}
                          </td>
                          <td>
                            <StatusBadge status={u.role} />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                              onClick={() => setSelectedWarningsUser(u)}
                            >
                              {u.violationCount}/3 {u.warnings?.length > 0 ? 'View history' : ''}
                            </button>
                          </td>
                          <td>
                            <StatusBadge status={u.accountStatus} />
                          </td>
                          <td className="pe-4 text-end text-nowrap">
                            <div className="d-inline-flex justify-content-end align-items-center gap-1 flex-nowrap">
                              {u.accountStatus !== 'ACTIVE' ? (
                                <Button
                                  variant="outline"
                                  className="btn-sm px-2 py-1"
                                  onClick={() => handleStatusChange(u, 'ACTIVE')}
                                >
                                  Activate
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    variant="outline"
                                    className="btn-sm px-2 py-1"
                                    onClick={() => handleStatusChange(u, 'SUSPENDED')}
                                  >
                                    Suspend
                                  </Button>
                                  <Button
                                    variant="danger"
                                    className="btn-sm px-2 py-1"
                                    onClick={() => handleStatusChange(u, 'BANNED')}
                                  >
                                    Ban
                                  </Button>
                                </>
                              )}
                              <Button
                                variant="outline"
                                className="btn-sm px-2 py-1 text-danger"
                                onClick={() => handleDeleteUser(u)}
                              >
                                Remove
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          {selectedWarningsUser && (
            <div className="col-lg-4">
              <Card>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <h2 className="h6 fw-bold mb-0">
                    Warning History — {selectedWarningsUser.name}
                  </h2>
                  <button
                    type="button"
                    className="btn-close btn-sm"
                    onClick={() => setSelectedWarningsUser(null)}
                  />
                </div>
                <div className="small text-aqs-secondary mb-3">
                  Total Violations: <strong>{selectedWarningsUser.violationCount}/3</strong>
                </div>
                {(!selectedWarningsUser.warnings || selectedWarningsUser.warnings.length === 0) ? (
                  <EmptyState
                    title="Clean record"
                    description="No fake-image violations recorded for this account."
                  />
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {selectedWarningsUser.warnings.map((w) => (
                      <div key={w.id} className="p-2 rounded border bg-light small">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <StatusBadge status={w.warningLevel} />
                          <span className="text-aqs-secondary">Strike #{w.strikeNumber}</span>
                        </div>
                        <div>
                          Issue <Link to={`/coordinator/issues/${w.issueId}`}>{formatIssueId(w.issueId)}</Link>
                          {typeof w.mlLeakProbability === 'number' &&
                            ` · ML ${w.mlVerificationStatus} (${Math.round(w.mlLeakProbability * 100)}%)`}
                        </div>
                        {w.reason && <div className="text-aqs-secondary mt-1">{w.reason}</div>}
                        <div className="text-aqs-secondary" style={{ fontSize: '0.72rem' }}>
                          {new Date(w.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {!loading && activeTab === 'subcoords' && (
        <div className="row g-4">
          <div className="col-lg-5 d-flex flex-column gap-4">
            <Card>
              <h2 className="h6 fw-bold mb-2">Invite Sub-Coordinator (Single-Use Link)</h2>
              <p className="small text-aqs-secondary mb-3">
                Coordinator registration is invitation-only. Only the Primary Coordinator can issue a single-use link scoped to a State or District.
              </p>
              <form onSubmit={handleGenerateInvite}>
                <Input
                  label="Invitee Email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
                <Input
                  label="Invitee Name (optional)"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                />
                <Input
                  label="Assigned State"
                  as="select"
                  value={inviteState}
                  onChange={(e) => setInviteState(e.target.value)}
                >
                  <option value="">-- Select State --</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Input>
                <Input
                  label="Assigned District / City Zone"
                  placeholder="e.g. Guntur, Vijayawada, Poranki"
                  value={inviteDistrict}
                  onChange={(e) => setInviteDistrict(e.target.value)}
                  required
                />
                <Button type="submit" className="w-100">
                  Generate Single-Use Invite Link
                </Button>
              </form>

              {generatedInviteUrl && (
                <div className="mt-3 p-3 rounded border" style={{ backgroundColor: 'var(--aqs-light-blue)' }}>
                  <div className="small fw-semibold mb-1">Single-Use Registration Link:</div>
                  <div className="input-group input-group-sm">
                    <input type="text" className="form-control" readOnly value={generatedInviteUrl} />
                    <Button type="button" className="btn-sm" onClick={copyLink}>
                      <IconCopy size={14} /> Copy
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <h2 className="h6 fw-bold mb-3">Direct Add Sub-Coordinator</h2>
              <form onSubmit={handleDirectAddSubCoordinator}>
                <Input label="Full Name" value={subName} onChange={(e) => setSubName(e.target.value)} required />
                <Input
                  label="Email"
                  type="email"
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  required
                />
                <Input
                  label="Initial Password (min 6 chars)"
                  type="password"
                  minLength={6}
                  value={subPassword}
                  onChange={(e) => setSubPassword(e.target.value)}
                  required
                />
                <Input
                  label="Assigned State"
                  as="select"
                  value={subState}
                  onChange={(e) => setSubState(e.target.value)}
                >
                  <option value="">-- Select State --</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Input>
                <Input
                  label="Assigned District / Region"
                  placeholder="e.g. Guntur or Poranki, Kanuru"
                  value={subDistrict}
                  onChange={(e) => setSubDistrict(e.target.value)}
                  required
                />
                <Input label="Phone (optional)" value={subPhone} onChange={(e) => setSubPhone(e.target.value)} />
                <Button type="submit" variant="outline" className="w-100">
                  Add Regional Sub-Coordinator
                </Button>
              </form>
            </Card>
          </div>

          <div className="col-lg-7 d-flex flex-column gap-4">
            {editingRegionUser && (
              <Card>
                <h2 className="h6 fw-bold mb-2">Reassign Region — {editingRegionUser.name}</h2>
                <form onSubmit={handleSaveRegion} className="row g-2 align-items-end">
                  <div className="col-md-5">
                    <Input
                      label="State"
                      value={editRegionState}
                      onChange={(e) => setEditRegionState(e.target.value)}
                    />
                  </div>
                  <div className="col-md-5">
                    <Input
                      label="District / Region"
                      value={editRegionDistrict}
                      onChange={(e) => setEditRegionDistrict(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-2 d-flex gap-1 mb-3">
                    <Button type="submit" className="btn-sm">
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="btn-sm"
                      onClick={() => setEditingRegionUser(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            <Card bodyClassName="p-0">
              <div className="p-4 pb-2">
                <h2 className="h6 fw-bold mb-1">Active Regional Sub-Coordinators</h2>
                <div className="small text-aqs-secondary">
                  Sub-Coordinators can only view and manage incidents inside their assigned district/state.
                </div>
              </div>
              {subCoordinators.length === 0 ? (
                <div className="p-4 pt-2">
                  <EmptyState
                    title="No Sub-Coordinators yet"
                    description="Invite or add a Sub-Coordinator to delegate regional water-loss triage."
                  />
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle aqs-table mb-0">
                    <thead>
                      <tr>
                        <th className="ps-4">Sub-Coordinator</th>
                        <th>Assigned Region</th>
                        <th>Status</th>
                        <th className="pe-4 text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subCoordinators.map((sc) => (
                        <tr key={sc.id}>
                          <td className="ps-4">
                            <div className="fw-semibold">{sc.name}</div>
                            <div className="small text-aqs-secondary">{sc.email}</div>
                          </td>
                          <td>
                            <span className="aqs-pill aqs-pill-primary">
                              {[sc.assignedDistrict, sc.assignedState].filter(Boolean).join(', ') || 'Unassigned'}
                            </span>
                          </td>
                          <td>
                            <StatusBadge status={sc.accountStatus} />
                          </td>
                          <td className="pe-4 text-end text-nowrap">
                            <div className="d-inline-flex justify-content-end align-items-center gap-1 flex-nowrap">
                              <Button
                                variant="outline"
                                className="btn-sm px-2 py-1"
                                onClick={() => {
                                  setEditingRegionUser(sc)
                                  setEditRegionState(sc.assignedState || '')
                                  setEditRegionDistrict(sc.assignedDistrict || '')
                                }}
                              >
                                Reassign
                              </Button>
                              {sc.accountStatus !== 'ACTIVE' ? (
                                <Button
                                  variant="outline"
                                  className="btn-sm px-2 py-1"
                                  onClick={() => handleStatusChange(sc, 'ACTIVE')}
                                >
                                  Activate
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  className="btn-sm px-2 py-1"
                                  onClick={() => handleStatusChange(sc, 'SUSPENDED')}
                                >
                                  Suspend
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                className="btn-sm px-2 py-1 text-danger"
                                onClick={() => handleDeleteUser(sc)}
                              >
                                Remove
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card bodyClassName="p-0">
              <div className="p-4 pb-2">
                <h2 className="h6 fw-bold mb-1">Single-Use Coordinator Invitations</h2>
              </div>
              {invitations.length === 0 ? (
                <div className="p-4 pt-2">
                  <EmptyState title="No invitations sent" description="Create an invitation on the left." />
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle aqs-table mb-0">
                    <thead>
                      <tr>
                        <th className="ps-4">Invitee</th>
                        <th>Region</th>
                        <th>Status</th>
                        <th className="pe-4 text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invitations.map((inv) => (
                        <tr key={inv.id}>
                          <td className="ps-4">
                            <div className="fw-semibold">{inv.email}</div>
                            <div className="small text-aqs-secondary">
                              Expires: {new Date(inv.expiresAt).toLocaleString()}
                            </div>
                          </td>
                          <td className="small">
                            {[inv.assignedDistrict, inv.assignedState].filter(Boolean).join(', ')}
                          </td>
                          <td>
                            <StatusBadge status={inv.status} />
                          </td>
                          <td className="pe-4 text-end">
                            {inv.status === 'PENDING' && (
                              <Button
                                variant="outline"
                                className="btn-sm text-danger"
                                onClick={() => handleRevokeInvite(inv.id)}
                              >
                                Revoke
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {!loading && activeTab === 'mlqueue' && (
        <Card bodyClassName="p-0">
          <div className="p-4 pb-3">
            <h2 className="h6 fw-bold mb-1">Suspicious ML Reports Requiring Coordinator Verification</h2>
            <div className="small text-aqs-secondary">
              Violations are never counted automatically against reporters — verify each flagged photo to confirm genuine leaks or issue Strike 1 / Final Warning / 3rd-Strike Ban.
            </div>
          </div>
          {flaggedIssues.length === 0 ? (
            <div className="p-4 pt-0">
              <EmptyState
                title="No pending ML reviews"
                description="All suspicious photo submissions have been verified."
              />
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle aqs-table mb-0">
                <thead>
                  <tr>
                    <th className="ps-4">Issue</th>
                    <th>Reporter &amp; Strikes</th>
                    <th>ML Check</th>
                    <th>Moderation</th>
                    <th className="pe-4 text-end">Verify</th>
                  </tr>
                </thead>
                <tbody>
                  {flaggedIssues.map((issue) => (
                    <tr key={issue.id}>
                      <td className="ps-4">
                        <div className="fw-semibold">{formatIssueId(issue.id)}</div>
                        <div className="small text-aqs-secondary">{issue.address}</div>
                      </td>
                      <td>
                        <div className="small fw-semibold">{issue.reporterName}</div>
                        <span className="small text-aqs-secondary">
                          Strikes: {issue.reporterViolationCount ?? 0}/3
                        </span>
                      </td>
                      <td>
                        <span
                          className={`aqs-pill ${
                            issue.mlVerificationStatus === 'NEGATIVE' ? 'aqs-pill-critical' : 'aqs-pill-warning'
                          }`}
                        >
                          {issue.mlVerificationStatus}
                          {typeof issue.mlLeakProbability === 'number'
                            ? ` (${Math.round(issue.mlLeakProbability * 100)}%)`
                            : ''}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={issue.mlModerationStatus || 'PENDING_VERIFICATION'} />
                      </td>
                      <td className="pe-4 text-end">
                        <Link
                          to={`/coordinator/issues/${issue.id}`}
                          className="btn btn-aqs-outline btn-sm"
                        >
                          Inspect &amp; Verify
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </PageContainer>
  )
}

export default AdminManagementPage
