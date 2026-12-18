import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import AuthShell from '../components/layout/AuthShell.jsx'
import SmoothLink, { smoothNavigate } from '../components/ui/SmoothLink.jsx'
import Alert from '../components/ui/Alert.jsx'
import { IconEye, IconEyeOff } from '../components/ui/Icons.jsx'

function CoordinatorLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const { saveAuth } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const msg = sessionStorage.getItem('authMessage')
    if (msg) {
      setError(msg)
      sessionStorage.removeItem('authMessage')
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await axiosClient.post('/api/auth/coordinator/login', {
        email,
        password,
        role: 'COORDINATOR'
      })
      saveAuth(res.data)
      if (res.data.profileComplete === false) {
        smoothNavigate(navigate, '/profile?onboarding=1')
      } else {
        smoothNavigate(navigate, '/coordinator')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell backTo="/" backLabel="Back to home">
      <div className="d-flex justify-content-between align-items-baseline gap-2 mb-1">
        <h2 className="aqs-auth-title mb-0">Coordinator Login</h2>
        <SmoothLink to="/login" className="aqs-auth-link small text-nowrap">
          Standard Login
        </SmoothLink>
      </div>
      <p className="aqs-auth-subtitle">
        Primary &amp; Regional Sub-Coordinator access portal.
      </p>

      {error && <Alert variant="danger">{error}</Alert>}

      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="coord-email" className="aqs-auth-label">
            Coordinator Email
          </label>
          <input
            id="coord-email"
            type="email"
            className="aqs-auth-input"
            placeholder="coordinator@domain.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>

        <div className="mb-4">
          <label htmlFor="coord-password" className="aqs-auth-label">
            Password
          </label>
          <div className="aqs-auth-pw-wrap">
            <input
              id="coord-password"
              type={showPassword ? 'text' : 'password'}
              className="aqs-auth-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="aqs-auth-eye-btn"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <IconEyeOff /> : <IconEye />}
            </button>
          </div>
        </div>

        <button type="submit" className="aqs-auth-btn" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In as Coordinator'}
        </button>
      </form>

      <div className="mt-4 pt-3 border-top text-center small" style={{ color: '#5B6E82' }}>
        Coordinator onboarding is invitation-only via Primary Coordinator.
      </div>
    </AuthShell>
  )
}

export default CoordinatorLoginPage
