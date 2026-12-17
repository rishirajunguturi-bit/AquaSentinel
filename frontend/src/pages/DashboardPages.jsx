import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

function DashboardShell({ title, description }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="container py-5">
      <div className="card shadow-sm">
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h2 className="h4 mb-0">{title}</h2>
            <button className="btn btn-outline-secondary btn-sm" onClick={handleLogout}>
              Logout
            </button>
          </div>
          <p className="text-muted mb-2">{description}</p>
          <div className="small text-secondary">
            Signed in as <strong>{user?.name}</strong> ({user?.email}) — Role:{' '}
            <span className="badge bg-primary">{user?.role}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ReporterDashboard() {
  return (
    <DashboardShell
      title="Reporter Dashboard"
      description="Submit, track, give feedback, and reopen your own water-loss issues."
    />
  )
}

export function CoordinatorDashboard() {
  return (
    <DashboardShell
      title="Coordinator Dashboard"
      description="Review, prioritise, merge duplicates, assign technicians, and view analytics."
    />
  )
}

export function TechnicianDashboard() {
  return (
    <DashboardShell
      title="Technician Dashboard"
      description="View and update your assigned work orders and submit repair resolutions."
    />
  )
}
