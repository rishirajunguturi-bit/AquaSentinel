import { createContext, useContext, useState } from 'react'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user')
    return saved ? JSON.parse(saved) : null
  })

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

  function updateUserProfile(profileData) {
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
  }

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, saveAuth, updateUserProfile, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
