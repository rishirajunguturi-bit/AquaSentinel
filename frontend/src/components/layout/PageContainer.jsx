import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import axiosClient from '../../api/axiosClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import {
  IconBell,
  IconChart,
  IconCopy,
  IconCpu,
  IconDrop,
  IconFileText,
  IconGrid,
  IconLogOut,
  IconMapPin,
  IconShield,
  IconWrench
} from '../ui/Icons.jsx'

function getInitials(name) {
  if (!name) return 'U'
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function getRoleSubtitle(role, isPrimary, regionLabel) {
  if (role === 'COORDINATOR') {
    return isPrimary
      ? 'Primary Coordinator (Super Admin)'
      : `Sub-Coordinator · ${regionLabel || 'Regional'}`
  }
  if (role === 'TECHNICIAN') return 'Field Technician'
  return 'Citizen Reporter'
}

function getPortalSubtitle(role) {
  if (role === 'COORDINATOR') return 'Water Loss Ops'
  if (role === 'TECHNICIAN') return 'Field Operations'
  return 'Citizen Portal'
}

function PageContainer({
  children,
  className = '',
  title = '',
  subtitle = '',
  headerRight = null,
  fullBleed = false
}) {
  const { user, updateUserProfile, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [avatarSrc, setAvatarSrc] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [profileMeta, setProfileMeta] = useState(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const collapseTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current)
    }
  }, [])

  function handleSidebarEnter() {
    if (collapseTimerRef.current) {
      clearTimeout(collapseTimerRef.current)
      collapseTimerRef.current = null
    }
    setSidebarCollapsed(false)
  }

  function handleMainEnter() {
    if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current)
    collapseTimerRef.current = setTimeout(() => {
      setSidebarCollapsed(true)
    }, 180)
  }

  useEffect(() => {
    if (!user || fullBleed) return
    let active = true
    let objectUrl = null

    async function loadSidebarData() {
      try {
        const [profRes, notifRes] = await Promise.all([
          axiosClient.get('/api/users/me/profile').catch(() => null),
          axiosClient.get('/api/notifications').catch(() => null)
        ])
        if (active && notifRes?.data) {
          setUnreadCount((notifRes.data || []).filter((n) => !n.read).length)
        }
        if (active && profRes?.data) {
          setProfileMeta(profRes.data)
          const p = profRes.data
          const nextComplete =
            typeof p.profileComplete === 'boolean'
              ? p.profileComplete
              : Boolean(p.phone && p.baseAddress)
          if (
            Boolean(p.primaryCoordinator) !== Boolean(user?.primaryCoordinator) ||
            (p.assignedState || null) !== (user?.assignedState || null) ||
            (p.assignedDistrict || null) !== (user?.assignedDistrict || null) ||
            (p.violationCount ?? 0) !== (user?.violationCount ?? 0) ||
            nextComplete !== user?.profileComplete
          ) {
            updateUserProfile({ ...p, profileComplete: nextComplete })
          }
        }
        if (active && profRes?.data?.avatarUrl) {
          const img = await axiosClient.get(profRes.data.avatarUrl, { responseType: 'blob' })
          objectUrl = URL.createObjectURL(img.data)
          if (active) setAvatarSrc(objectUrl)
        } else if (active) {
          setAvatarSrc(null)
        }
      } catch {
        // Ignore sidebar fetch error
      }
    }

    loadSidebarData()

    function handleNotifSync() {
      axiosClient
        .get('/api/notifications')
        .then((res) => {
          if (active && res?.data) {
            setUnreadCount((res.data || []).filter((n) => !n.read).length)
          }
        })
        .catch(() => {})
    }
    window.addEventListener('notifications-updated', handleNotifSync)

    return () => {
      active = false
      window.removeEventListener('notifications-updated', handleNotifSync)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [user?.id, location.pathname, fullBleed])

  const useSidebar =
    !fullBleed &&
    (user?.role === 'COORDINATOR' || user?.role === 'TECHNICIAN' || user?.role === 'REPORTER')

  function handleLogout() {
    const isCoord = user?.role === 'COORDINATOR'
    logout()
    navigate(isCoord ? '/coordinator/login' : '/login')
  }

  if (!useSidebar) {
    return (
      <div className="min-vh-100 d-flex flex-column" style={{ backgroundColor: 'var(--aqs-bg)' }}>
        <Navbar />
        {fullBleed ? (
          <main key={location.pathname} className={`flex-grow-1 aqua-page-enter ${className}`.trim()}>
            {children}
          </main>
        ) : (
          <main className={`container py-4 py-md-5 flex-grow-1 ${className}`.trim()}>
            <div key={location.pathname} className="aqua-page-enter">
              {children}
            </div>
          </main>
        )}
      </div>
    )
  }

  const isPrimaryCoordinator = Boolean(
    profileMeta?.primaryCoordinator ?? user?.primaryCoordinator
  )
  const assignedRegionLabel =
    profileMeta?.assignedDistrict ||
    profileMeta?.assignedState ||
    user?.assignedDistrict ||
    user?.assignedState ||
    ''

  const groupLabel =
    user.role === 'COORDINATOR'
      ? isPrimaryCoordinator
        ? 'SUPER ADMIN CONSOLE'
        : 'REGIONAL COORDINATOR'
      : user.role === 'TECHNICIAN'
        ? 'TECHNICIAN CONSOLE'
        : 'CITIZEN PORTAL'

  const coordinatorNavItems = [
    { to: '/coordinator', label: 'Overview & Issues', icon: <IconGrid /> },
    { to: '/coordinator/duplicates', label: 'Duplicate Detection', icon: <IconCopy /> },
    { to: '/coordinator/dispatch', label: 'Technician Dispatch', icon: <IconWrench /> },
    { to: '/coordinator/analytics', label: 'Analytics & Map', icon: <IconChart /> },
    { to: '/coordinator/automation', label: 'Workflow Automation', icon: <IconCpu /> }
  ]
  if (isPrimaryCoordinator) {
    coordinatorNavItems.push({
      to: '/coordinator/admin',
      label: 'Admin & Access Control',
      icon: <IconShield />
    })
  }

  const navItems =
    user.role === 'COORDINATOR'
      ? coordinatorNavItems
      : user.role === 'TECHNICIAN'
        ? [{ to: '/technician', label: 'Assigned Work Orders', icon: <IconWrench /> }]
        : [
            { to: '/reporter', label: 'Dashboard', icon: <IconGrid /> },
            { to: '/reporter/report', label: 'Report Leakage', icon: <IconMapPin /> },
            { to: '/reporter/reports', label: 'My Reports', icon: <IconFileText /> }
          ]

  const homePath =
    user.role === 'COORDINATOR'
      ? '/coordinator'
      : user.role === 'TECHNICIAN'
        ? '/technician'
        : '/reporter'

  return (
    <div className="aqs-shell">
      <aside
        className={`aqs-sidebar ${sidebarCollapsed ? 'is-collapsed' : ''}`}
        onMouseEnter={handleSidebarEnter}
      >
        <Link to={homePath} className="aqs-sidebar-brand d-flex align-items-center gap-2 text-white text-decoration-none px-2 mb-4">
          <span className="aqs-brand-icon">
            <IconDrop size={18} />
          </span>
          <div className="aqs-sidebar-label">
            <div className="fw-bold lh-sm text-nowrap" style={{ fontSize: '1rem' }}>
              AquaSentinel
            </div>
            <div className="text-nowrap" style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.62)' }}>
              {getPortalSubtitle(user.role)}
            </div>
          </div>
        </Link>

        <div className="aqs-sidebar-group-label">{groupLabel}</div>
        <nav className="nav flex-column gap-1 mb-4">
          {navItems.map((item) => {
            const isActive =
              location.pathname === item.to ||
              (item.to === '/coordinator' && location.pathname.startsWith('/coordinator/issues/')) ||
              (item.to === '/reporter' && location.pathname.startsWith('/reporter/issues/')) ||
              (item.to === '/technician' && location.pathname.startsWith('/technician/work-orders/'))
            return (
              <Link key={item.to} to={item.to} title={item.label} className={`nav-link ${isActive ? 'active' : ''}`}>
                <span className="aqs-sidebar-nav-icon">{item.icon}</span>
                <span className="aqs-sidebar-label">{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="aqs-sidebar-group-label">ACCOUNT</div>
        <nav className="nav flex-column gap-1 mb-3">
          <Link
            to="/notifications"
            title="Notifications Inbox"
            className={`nav-link ${location.pathname === '/notifications' ? 'active' : ''}`}
          >
            <span className="aqs-sidebar-nav-icon position-relative">
              <IconBell />
              {sidebarCollapsed && unreadCount > 0 && <span className="aqs-sidebar-notif-dot" />}
            </span>
            <span className="aqs-sidebar-label">Notifications Inbox</span>
            {unreadCount > 0 && (
              <span className="badge rounded-pill bg-danger ms-auto aqs-sidebar-label">{unreadCount}</span>
            )}
          </Link>
        </nav>

        <div className="mt-auto pt-3">
          <Link
            to="/profile"
            title={`${user.name} — Profile`}
            className="aqs-sidebar-usercard d-flex align-items-center gap-2 text-decoration-none text-white mb-2"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={user.name}
                className="rounded-circle"
                style={{ width: '36px', height: '36px', objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div
                className="rounded-circle d-flex align-items-center justify-content-center fw-bold text-white"
                style={{
                  width: '36px',
                  height: '36px',
                  backgroundColor: 'var(--aqs-primary)',
                  fontSize: '0.8rem',
                  flexShrink: 0
                }}
              >
                {getInitials(user.name)}
              </div>
            )}
            <div className="overflow-hidden aqs-sidebar-label">
              <div className="fw-semibold text-truncate" style={{ fontSize: '0.85rem' }}>
                {user.name}
              </div>
              <div className="text-truncate" style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.62)' }}>
                {getRoleSubtitle(user.role, isPrimaryCoordinator, assignedRegionLabel)}
              </div>
            </div>
          </Link>
          <button type="button" title="Sign Out" className="aqs-signout-btn" onClick={handleLogout}>
            <span className="aqs-sidebar-nav-icon">
              <IconLogOut size={15} />
            </span>
            <span className="aqs-sidebar-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div
        className="flex-grow-1 d-flex flex-column min-w-0"
        onMouseEnter={handleMainEnter}
      >
        {title && (
          <header className="aqs-topbar d-flex justify-content-between align-items-center flex-wrap gap-2">
            <div>
              <h1>{title}</h1>
              {subtitle && <div className="text-aqs-secondary small mt-1">{subtitle}</div>}
            </div>
            {headerRight && <div className="d-flex align-items-center gap-2 flex-wrap">{headerRight}</div>}
          </header>
        )}

        <main className={`p-3 p-md-4 flex-grow-1 ${className}`.trim()}>
          <div key={location.pathname} className="aqua-page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

export default PageContainer
