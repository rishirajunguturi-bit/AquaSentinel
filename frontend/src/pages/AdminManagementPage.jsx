import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useConfirm } from '../context/ConfirmContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import StatusDropdown from '../components/ui/StatusDropdown.jsx'
import { IconAlertTriangle, IconCheckCircle, IconShield } from '../components/ui/Icons.jsx'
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
  const confirm = useConfirm()
  const [activeTab, setActiveTab] = useState('users')
  const [users, setUsers] = useState([])
  const [flaggedIssues, setFlaggedIssues] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Filters for Users & Strikes tab
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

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
      const [usersRes, issuesRes] = await Promise.all([
        axiosClient.get('/api/admin/users'),
        axiosClient.get('/api/issues', { params: { page: 0, size: 100 } })
      ])
      setUsers(usersRes.data || [])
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
      reason = await confirm({
        title: nextStatus === 'BANNED' ? 'Ban User Account' : 'Suspend User Account',
        message: `Provide an optional reason to ${label} ${user.name}:`,
        showInput: true,
        inputLabel: 'Moderation Reason',
        inputPlaceholder: 'Enter reason...',
        confirmText: nextStatus === 'BANNED' ? 'Ban User' : 'Suspend User',
        variant: 'danger'
      })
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
    const ok = await confirm({
      title: 'Remove User Permanently',
      message: `Remove user ${user.name} (${user.email}) permanently? This cannot be undone.`,
      confirmText: 'Remove User',
      variant: 'danger'
    })
    if (!ok) return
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
          Sub-Coordinators ({subCoordinators.length})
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
                    <StatusDropdown
                      allLabel="All Roles"
                      menuTitle="Filter by Role"
                      grouped={false}
                      ariaLabel="Filter users by role"
                      value={roleFilter}
                      onChange={setRoleFilter}
                      options={[
                        { value: '', label: 'All Roles', shortLabel: 'All Roles', hint: 'Show reporters & field technicians', tone: 'all' },
                        { value: 'REPORTER', label: 'Reporters', shortLabel: 'Reporter', hint: 'Citizens submitting leak reports', tone: 'primary' },
                        { value: 'TECHNICIAN', label: 'Technicians', shortLabel: 'Technician', hint: 'Field staff resolving repairs', tone: 'success' }
                      ]}
                    />
                    <StatusDropdown
                      allLabel="All Statuses"
                      grouped={false}
                      ariaLabel="Filter users by account status"
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={[
                        { value: '', label: 'All Statuses', shortLabel: 'All Statuses', hint: 'Show every user account', tone: 'all' },
                        { value: 'ACTIVE', label: 'Active', shortLabel: 'Active', hint: 'Account in good standing', tone: 'success' },
                        { value: 'SUSPENDED', label: 'Suspended', shortLabel: 'Suspended', hint: 'Temporarily restricted access', tone: 'warning' },
                        { value: 'BANNED', label: 'Banned', shortLabel: 'Banned', hint: 'Permanently blocked account', tone: 'critical' }
                      ]}
                    />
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
                <div className="mb-3">
                  <label htmlFor="sub-assigned-state" className="form-label fw-medium">
                    Assigned State
                  </label>
                  <StatusDropdown
                    id="sub-assigned-state"
                    className="w-100"
                    grouped={false}
                    align="left"
                    allLabel="-- Select State --"
                    menuTitle="Select Assigned State"
                    ariaLabel="Select assigned state"
                    value={subState}
                    onChange={setSubState}
                    options={[
                      { value: '', label: '-- Select State --', shortLabel: '-- Select State --', hint: 'Optional state restriction', tone: 'all' },
                      ...INDIAN_STATES.map((st) => ({
                        value: st,
                        label: st,
                        shortLabel: st,
                        hint: 'Scope sub-coordinator to this state',
                        tone: 'primary'
                      }))
                    ]}
                  />
                </div>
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
                    description="Add a Sub-Coordinator on the left to delegate regional water-loss triage."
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
