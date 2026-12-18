import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080'

const axiosClient = axios.create({
  baseURL: apiBaseUrl
})

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    const message = error.response?.data?.message || ''
    const isBannedOrSuspended =
      status === 403 && !url.includes('/api/auth/') && /suspended or banned/i.test(message)
    if ((status === 401 && !url.includes('/api/auth/')) || isBannedOrSuspended) {
      let savedRole = null
      try {
        const rawUser = localStorage.getItem('user')
        savedRole = rawUser ? JSON.parse(rawUser)?.role : null
      } catch {
        savedRole = null
      }
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      sessionStorage.setItem(
        'authMessage',
        isBannedOrSuspended ? message : 'Session expired, please log in again'
      )
      const target = savedRole === 'COORDINATOR' ? '/coordinator/login' : '/login'
      if (window.location.pathname !== target) {
        window.location.href = target
      }
    }
    return Promise.reject(error)
  }
)

export default axiosClient
