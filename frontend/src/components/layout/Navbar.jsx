import { Link, useNavigate } from 'react-router-dom'
import SmoothLink from '../ui/SmoothLink.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { IconDrop } from '../ui/Icons.jsx'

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
    <header className="aqs-citizen-navbar">
      <div className="container d-flex align-items-center justify-content-between py-2">
        <Link className="d-flex align-items-center gap-2 text-decoration-none" to="/">
          <span className="aqs-brand-icon">
            <IconDrop size={18} />
          </span>
          <div>
            <div className="fw-bold lh-sm" style={{ color: 'var(--aqs-text)', fontSize: '0.96rem' }}>
              AquaSentinel
            </div>
            <div className="text-aqs-secondary lh-sm" style={{ fontSize: '0.72rem' }}>
              Water Loss Reporting &amp; Response
            </div>
          </div>
        </Link>

        <nav className="d-flex align-items-center gap-2 gap-sm-3">
          {!user ? (
            <>
              <SmoothLink className="nav-link fw-semibold text-aqs-secondary px-2 py-1" to="/login">
                Login
              </SmoothLink>
              <SmoothLink className="nav-link fw-semibold text-aqs-secondary px-2 py-1" to="/register">
                Register
              </SmoothLink>
              <SmoothLink className="btn btn-aqs-primary btn-sm px-3 py-2" to="/coordinator">
                Coordinator Console
              </SmoothLink>
            </>
          ) : (
            <>
              <Link className="nav-link fw-medium px-1" style={{ color: 'var(--aqs-text)' }} to={roleHomePath(user.role)}>
                Dashboard
              </Link>
              <button
                type="button"
                className="btn btn-aqs-outline btn-sm"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export default Navbar
