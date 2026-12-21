import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import axiosClient from '../api/axiosClient.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user')
    return saved ? JSON.parse(saved) : null
  })
  const [avatarSrc, setAvatarSrc] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const loadedAvatarUrlRef = useRef(null)
  const inFlightAvatarUrlRef = useRef(null)
  const activeObjectUrlRef = useRef(null)
  const lastNotifFetchMsRef = useRef(0)

  const clearAvatar = useCallback(() => {
    loadedAvatarUrlRef.current = null
    inFlightAvatarUrlRef.current = null
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }
    setAvatarSrc(null)
  }, [])

  const syncAvatarUrl = useCallback(
    async (nextAvatarUrl, force = false) => {
      if (!nextAvatarUrl) {
        clearAvatar()
        return
      }
      if (!force && loadedAvatarUrlRef.current === nextAvatarUrl && activeObjectUrlRef.current) {
        return
      }
      if (!force && inFlightAvatarUrlRef.current === nextAvatarUrl) {
        return
      }

      inFlightAvatarUrlRef.current = nextAvatarUrl
      try {
        const res = await axiosClient.get(nextAvatarUrl, { responseType: 'blob' })
        const nextObjectUrl = URL.createObjectURL(res.data)

        // Pre-decode offscreen before swapping so the avatar never flashes blank.
        await new Promise((resolve, reject) => {
          const preloader = new Image()
          preloader.onload = resolve
          preloader.onerror = reject
          preloader.src = nextObjectUrl
        })

        const previousUrl = activeObjectUrlRef.current
        activeObjectUrlRef.current = nextObjectUrl
        loadedAvatarUrlRef.current = nextAvatarUrl
        inFlightAvatarUrlRef.current = null
        setAvatarSrc(nextObjectUrl)
        if (previousUrl && previousUrl !== nextObjectUrl) {
          URL.revokeObjectURL(previousUrl)
        }
      } catch {
        inFlightAvatarUrlRef.current = null
        if (!activeObjectUrlRef.current) {
          setAvatarSrc(null)
        }
      }
    },
    [clearAvatar]
  )

  function saveAuth(authData) {
    localStorage.setItem('token', authData.token)
    const userInfo = {
      id: authData.id,
      name: authData.name,
      email: authData.email,
      role: authData.role,
      primaryCoordinator: Boolean(authData.primaryCoordinator),
      assignedState: authData.assignedState || null,
      assignedDistrict: authData.assignedDistrict || null,
      accountStatus: authData.accountStatus || 'ACTIVE',
      violationCount: authData.violationCount ?? 0,
      profileComplete:
        typeof authData.profileComplete === 'boolean' ? authData.profileComplete : undefined
    }
    localStorage.setItem('user', JSON.stringify(userInfo))
    setUser(userInfo)
  }

  const updateUserProfile = useCallback((profileData) => {
    setUser((prev) => {
      if (!prev) return prev
      const next = {
        ...prev,
        name: profileData.name ?? prev.name,
        primaryCoordinator: Boolean(profileData.primaryCoordinator),
        assignedState: profileData.assignedState || null,
        assignedDistrict: profileData.assignedDistrict || null,
        accountStatus: profileData.accountStatus || prev.accountStatus || 'ACTIVE',
        violationCount: profileData.violationCount ?? prev.violationCount ?? 0,
        profileComplete:
          typeof profileData.profileComplete === 'boolean'
            ? profileData.profileComplete
            : Boolean(profileData.phone && profileData.baseAddress)
      }
      localStorage.setItem('user', JSON.stringify(next))
      return next
    })
  }, [])

  const refreshNotifications = useCallback(async (force = false) => {
    if (!localStorage.getItem('token')) return
    const now = Date.now()
    if (!force && now - lastNotifFetchMsRef.current < 10000) return
    lastNotifFetchMsRef.current = now
    try {
      const notifRes = await axiosClient.get('/api/notifications')
      if (notifRes?.data) {
        setUnreadCount((notifRes.data || []).filter((n) => !n.read).length)
      }
    } catch {
      lastNotifFetchMsRef.current = 0
    }
  }, [])

  const refreshSessionProfile = useCallback(async () => {
    if (!localStorage.getItem('token')) return
    try {
      const profRes = await axiosClient.get('/api/users/me/profile')
      if (profRes?.data) {
        const p = profRes.data
        updateUserProfile({
          ...p,
          profileComplete:
            typeof p.profileComplete === 'boolean'
              ? p.profileComplete
              : Boolean(p.phone && p.baseAddress)
        })
        await syncAvatarUrl(p.avatarUrl || null)
      }
    } catch {
      // Ignore profile sync error
    }
  }, [syncAvatarUrl, updateUserProfile])

  useEffect(() => {
    if (!user?.id) {
      clearAvatar()
      setUnreadCount(0)
      setSidebarCollapsed(false)
      return
    }

    refreshSessionProfile()
    refreshNotifications(true)

    function handleNotifSync() {
      refreshNotifications(true)
    }
    window.addEventListener('notifications-updated', handleNotifSync)
    return () => {
      window.removeEventListener('notifications-updated', handleNotifSync)
    }
  }, [user?.id, clearAvatar, refreshNotifications, refreshSessionProfile])

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current)
        activeObjectUrlRef.current = null
      }
    }
  }, [])

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    clearAvatar()
    setUnreadCount(0)
    setSidebarCollapsed(false)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        avatarSrc,
        unreadCount,
        sidebarCollapsed,
        setSidebarCollapsed,
        syncAvatarUrl,
        clearAvatar,
        refreshNotifications,
        refreshSessionProfile,
        saveAuth,
        updateUserProfile,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
