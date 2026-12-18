import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

function isTokenValid(token) {
  if (!token) return false
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return false
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (!payload.exp) return true
    return payload.exp * 1000 > Date.now()
  } catch {
    return false
  }
}

function ProtectedRoute({
  allowedRoles,
  requirePrimaryCoordinator = false,
  requireProfileComplete = false,
  children
}) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const token = localStorage.getItem('token')

  if (!user || !isTokenValid(token)) {
    if (user || token) {
      logout()
      sessionStorage.setItem('authMessage', 'Session expired, please log in again')
    }
    return <Navigate to="/login" replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          <strong>403 Forbidden:</strong> You do not have permission to view this page.
        </div>
      </div>
    )
  }

  if (requirePrimaryCoordinator && !user.primaryCoordinator) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          <strong>403 Forbidden:</strong> Only the Primary Coordinator (Super Admin) can access this console.
        </div>
      </div>
    )
  }

  if (requireProfileComplete && user.profileComplete === false && location.pathname !== '/profile') {
    return <Navigate to="/profile?onboarding=1" replace />
  }

  return children
}

export default ProtectedRoute
