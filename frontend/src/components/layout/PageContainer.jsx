import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import axiosClient from '../../api/axiosClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'

function PageContainer({ children, className = '' }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [avatarSrc, setAvatarSrc] = useState(null)
  const timerRef = useRef(null)

  useEffect(() => {
    if (!user) return
    let active = true
    let objectUrl = null
    async function loadAvatar() {
      try {
        const prof = await axiosClient.get('/api/users/me/profile')
        if (prof.data?.avatarUrl) {
          const img = await axiosClient.get(prof.data.avatarUrl, { responseType: 'blob' })
          objectUrl = URL.createObjectURL(img.data)
          if (active) setAvatarSrc(objectUrl)
        }
      } catch {
        // Ignore avatar load error
      }
    }
    loadAvatar()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [user?.id, location.pathname])

  const useSidebar =
    user?.role === 'COORDINATOR' ||
    user?.role === 'TECHNICIAN' ||
    user?.role === 'REPORTER'

  function scheduleSidebar(open) {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setSidebarOpen(open)
    }, 180)
  }

  function handleLogout() {
    logout()
    navigate(user?.role === 'COORDINATOR' ? '/coordinator/login' : '/login')
  }

  if (!useSidebar) {
    return (
      <div className="min-vh-100 d-flex flex-column">
        <Navbar />
        <main className={`container py-4 py-md-5 flex-grow-1 ${className}`.trim()}>
          <div key={location.pathname} className="aqua-page-enter">
            {children}
          </div>
        </main>
      </div>
    )
  }

  const navItems =
    user.role === 'COORDINATOR'
      ? [
          { to: '/coordinator', label: 'Triage Board' },
          { to: '/notifications', label: 'Inbox' }
        ]
      : user.role === 'TECHNICIAN'
        ? [
            { to: '/technician', label: 'My Jobs' },
            { to: '/notifications', label: 'Inbox' }
          ]
        : [
            { to: '/reporter', label: 'Dashboard' },
            { to: '/reporter/report', label: 'Report a Leak' },
            { to: '/reporter/reports', label: 'My Reports' },
            { to: '/notifications', label: 'Inbox' }
          ]

  const homePath =
    user.role === 'COORDINATOR'
      ? '/coordinator'
      : user.role === 'TECHNICIAN'
        ? '/technician'
        : '/reporter'

  return (
    <div className="min-vh-100 d-flex flex-column flex-md-row">
      <aside
        className={`aqua-sidebar p-3 d-flex flex-column justify-content-between ${
          sidebarOpen ? '' : 'is-collapsed'
        }`}
        onMouseEnter={() => scheduleSidebar(true)}
      >
        {sidebarOpen ? (
          <>
            <div>
              <div className="d-flex justify-content-between align-items-start mb-4 px-2">
                <Link to={homePath} className="text-white text-decoration-none">
                  <div className="fw-bold fs-5">AquaSentinel</div>
                  <div className="small text-white-50">Municipal Operations</div>
                </Link>
                <button
                  type="button"
                  className="btn btn-sm text-white-50 border-0"
                  aria-label="Collapse sidebar"
                  onClick={() => setSidebarOpen(false)}
                >
                  &laquo;
                </button>
              </div>

              <nav className="nav flex-column gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-link ${location.pathname === item.to ? 'active' : ''}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="mt-4 pt-3 border-top border-secondary">
              <Link
                to="/profile"
                className={`text-decoration-none text-white d-flex align-items-center gap-2 p-2 rounded mb-2 ${
                  location.pathname === '/profile' ? 'bg-primary bg-opacity-50' : ''
                }`}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={user.name}
                    className="rounded-circle border border-light"
                    style={{ width: '36px', height: '36px', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div
                    className="rounded-circle bg-info text-dark d-flex align-items-center justify-content-center fw-bold"
                    style={{ width: '36px', height: '36px', flexShrink: 0 }}
                  >
                    {(user.name || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="overflow-hidden">
                  <div className="small fw-semibold text-truncate">{user.name}</div>
                  <div className="small text-white-50 text-truncate" style={{ fontSize: '0.72rem' }}>
                    {user.email}
                  </div>
                  <span className="badge bg-info text-dark mt-1" style={{ fontSize: '0.68rem' }}>
                    Edit profile &rarr;
                  </span>
                </div>
              </Link>
              <div className="d-flex justify-content-between align-items-center">
                <StatusBadge status={user.role} />
                <button
                  type="button"
                  className="btn btn-sm btn-outline-light"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="d-flex justify-content-center">
            <button
              type="button"
              className="btn btn-sm text-white border-0"
              aria-label="Expand sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              &#9776;
            </button>
          </div>
        )}
      </aside>

      <main
        className={`flex-grow-1 p-3 p-md-4 ${className}`.trim()}
        onMouseEnter={() => scheduleSidebar(false)}
      >
        <div key={location.pathname} className="container-fluid aqua-page-enter">
          {children}
        </div>
      </main>
    </div>
  )
}

export default PageContainer
