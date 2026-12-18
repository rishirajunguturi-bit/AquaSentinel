import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import AuthShell from '../components/layout/AuthShell.jsx'
import SmoothLink, { smoothNavigate } from '../components/ui/SmoothLink.jsx'
import Alert from '../components/ui/Alert.jsx'
import RoleDropdown from '../components/ui/RoleDropdown.jsx'
import { IconEye, IconEyeOff, IconShield } from '../components/ui/Icons.jsx'

function roleHomePath(role) {
  if (role === 'COORDINATOR') return '/coordinator'
  if (role === 'TECHNICIAN') return '/technician'
  return '/reporter'
}

function LoginPage() {
  const [mode, setMode] = useState('signin') // 'signin' | 'forgot-request' | 'forgot-reset'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState('REPORTER')

  const [resetEmail, setResetEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const { saveAuth } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const msg = sessionStorage.getItem('authMessage')
    if (msg) {
      setError(msg)
      sessionStorage.removeItem('authMessage')
    }
  }, [])

  async function handleSignIn(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.post('/api/auth/login', { email, password, role })
      saveAuth(res.data)
      if (res.data.profileComplete === false) {
        smoothNavigate(navigate, '/profile?onboarding=1')
      } else {
        smoothNavigate(navigate, roleHomePath(res.data.role))
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password')
    } finally {
      setLoading(false)
    }
  }

  async function handleForgotRequest(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.post('/api/auth/forgot-password', { email: resetEmail })
      setSuccess(
        res.data?.message ||
          'If an active account exists for that email, a single-use password reset token has been generated.'
      )
      setMode('forgot-reset')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to initiate password reset')
    } finally {
      setLoading(false)
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.post('/api/auth/reset-password', {
        token: resetToken,
        newPassword
      })
      setSuccess(res.data?.message || 'Password updated successfully. You can now sign in.')
      setResetToken('')
      setNewPassword('')
      setEmail(resetEmail)
      setPassword('')
      setMode('signin')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell className="aqs-login-page">
      {mode === 'signin' && (
        <>
          <div className="d-flex justify-content-between align-items-center flex-nowrap gap-2 mb-1">
            <h2 className="aqs-auth-title mb-0">Welcome back</h2>
            <SmoothLink to="/coordinator/login" className="aqs-coord-portal-btn ms-auto">
              <IconShield size={14} />
              <span>Coordinator Portal</span>
              <span className="aqs-coord-portal-arrow" aria-hidden="true">
                &rarr;
              </span>
            </SmoothLink>
          </div>
          <p className="aqs-auth-subtitle">
            Sign in with your account credentials to continue.
          </p>

          {error && <Alert variant="danger">{error}</Alert>}
          {success && <Alert variant="success">{success}</Alert>}

          <form onSubmit={handleSignIn}>
            <div className="mb-3">
              <label htmlFor="login-email" className="aqs-auth-label">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                className="aqs-auth-input"
                placeholder="name@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="mb-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label htmlFor="login-password" className="aqs-auth-label mb-0">
                  Password
                </label>
                <button
                  type="button"
                  className="aqs-auth-link small"
                  onClick={() => {
                    setError(null)
                    setSuccess(null)
                    setResetEmail(email)
                    setMode('forgot-request')
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <div className="aqs-auth-pw-wrap">
                <input
                  id="login-password"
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

            <div className="mb-4">
              <RoleDropdown id="login-role" label="Role" value={role} onChange={setRole} />
            </div>

            <button type="submit" className="aqs-auth-btn" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-4 pt-3 border-top text-center small" style={{ color: '#5B6E82' }}>
            <div>
              New to AquaSentinel?{' '}
              <SmoothLink to="/register" className="aqs-auth-link">
                Create an account
              </SmoothLink>
            </div>
            <div className="mt-1" style={{ fontSize: '0.76rem' }}>
              Coordinator access is by invitation only.
            </div>
          </div>
        </>
      )}

      {mode === 'forgot-request' && (
        <>
          <h2 className="aqs-auth-title">Reset password</h2>
          <p className="aqs-auth-subtitle">
            Enter your registered email to issue a single-use recovery token.
          </p>

          {error && <Alert variant="danger">{error}</Alert>}
          {success && <Alert variant="success">{success}</Alert>}

          <form onSubmit={handleForgotRequest}>
            <div className="mb-4">
              <label htmlFor="reset-email" className="aqs-auth-label">
                Registered Email
              </label>
              <input
                id="reset-email"
                type="email"
                className="aqs-auth-input"
                placeholder="name@domain.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="aqs-auth-btn" disabled={loading}>
              {loading ? 'Generating Token...' : 'Request Reset Token'}
            </button>
          </form>

          <div className="d-flex justify-content-between align-items-center mt-4 pt-3 border-top small">
            <button
              type="button"
              className="aqs-auth-link"
              onClick={() => {
                setError(null)
                setSuccess(null)
                setMode('signin')
              }}
            >
              Back to Sign In
            </button>
            <button
              type="button"
              className="aqs-auth-link"
              onClick={() => {
                setError(null)
                setMode('forgot-reset')
              }}
            >
              Already have a token?
            </button>
          </div>
        </>
      )}

      {mode === 'forgot-reset' && (
        <>
          <h2 className="aqs-auth-title">Set new password</h2>
          <p className="aqs-auth-subtitle">
            Paste your single-use reset token and choose a new password.
          </p>

          {error && <Alert variant="danger">{error}</Alert>}
          {success && <Alert variant="success">{success}</Alert>}

          <form onSubmit={handleResetPassword}>
            <div className="mb-3">
              <label htmlFor="reset-token" className="aqs-auth-label">
                Reset Token
              </label>
              <input
                id="reset-token"
                type="text"
                className="aqs-auth-input"
                placeholder="Paste single-use reset token"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                required
              />
            </div>

            <div className="mb-4">
              <label htmlFor="reset-new-password" className="aqs-auth-label">
                New Password (min 6 chars)
              </label>
              <div className="aqs-auth-pw-wrap">
                <input
                  id="reset-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  className="aqs-auth-input"
                  placeholder="Enter new password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="aqs-auth-eye-btn"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? <IconEyeOff /> : <IconEye />}
                </button>
              </div>
            </div>

            <button type="submit" className="aqs-auth-btn" disabled={loading}>
              {loading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>

          <div className="mt-4 pt-3 border-top text-center small">
            <button
              type="button"
              className="aqs-auth-link"
              onClick={() => {
                setError(null)
                setSuccess(null)
                setMode('signin')
              }}
            >
              Return to Sign In
            </button>
          </div>
        </>
      )}
    </AuthShell>
  )
}

export default LoginPage
