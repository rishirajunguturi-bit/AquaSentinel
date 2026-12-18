import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'

function roleHomePath(role) {
  if (role === 'COORDINATOR') return '/coordinator'
  if (role === 'TECHNICIAN') return '/technician'
  return '/reporter'
}

function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <nav className="navbar navbar-expand-md navbar-dark aqua-navbar shadow-sm">
      <div className="container">
        <Link className="navbar-brand fw-semibold" to="/">
          AquaSentinel
        </Link>
        <div className="d-flex align-items-center gap-3 ms-auto">
          {!user ? (
            <>
              <Link className="nav-link text-white-50" to="/login">
                Login
              </Link>
              <Link className="nav-link text-white-50" to="/register">
                Register
              </Link>
              <Link className="btn btn-sm btn-outline-light" to="/coordinator/login">
                Coordinator
              </Link>
            </>
          ) : (
            <>
              <Link className="nav-link text-white" to={roleHomePath(user.role)}>
                Dashboard
              </Link>
              {user.role === 'REPORTER' && (
                <Link className="nav-link text-white-50" to="/reporter/reports">
                  My Reports
                </Link>
              )}
              <Link className="nav-link text-white-50" to="/notifications">
                Inbox
              </Link>
              <StatusBadge status={user.role} />
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

export default Navbar
