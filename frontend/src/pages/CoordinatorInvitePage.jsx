import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import AuthShell from '../components/layout/AuthShell.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'
import { IconEye, IconEyeOff } from '../components/ui/Icons.jsx'

function CoordinatorInvitePage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [inviteInfo, setInviteInfo] = useState(null)
  const [checking, setChecking] = useState(true)
  const [tokenError, setTokenError] = useState(null)

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  const { saveAuth } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    async function verifyToken() {
      if (!token) {
        if (active) {
          setTokenError('No invitation token was provided in this URL.')
          setChecking(false)
        }
        return
      }
      try {
        setChecking(true)
        setTokenError(null)
        const res = await axiosClient.get('/api/auth/coordinator-invite/validate', {
          params: { token }
        })
        if (active) {
          setInviteInfo(res.data)
          if (res.data.prefilledName) setName(res.data.prefilledName)
        }
      } catch (err) {
        if (active) {
          setTokenError(
            err.response?.data?.message || 'This single-use coordinator invitation is invalid, used, or expired.'
          )
        }
      } finally {
        if (active) setChecking(false)
      }
    }
    verifyToken()
    return () => {
      active = false
    }
  }, [token])

  async function handleAccept(e) {
    e.preventDefault()
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await axiosClient.post('/api/auth/coordinator-invite/accept', {
        token,
        name,
        password,
        phone: phone || null
      })
      saveAuth(res.data)
      if (!res.data.profileComplete) {
        navigate('/profile?onboarding=1')
      } else {
        navigate('/coordinator')
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to complete coordinator registration')
    } finally {
      setSubmitting(false)
    }
  }

  const regionText = [inviteInfo?.assignedDistrict, inviteInfo?.assignedState].filter(Boolean).join(', ')

  return (
    <AuthShell backTo="/login" backLabel="Back to Sign In">
      <div className="d-flex justify-content-between align-items-center mb-1">
        <h2 className="aqs-auth-title mb-0">Coordinator Invitation</h2>
        <span className="aqs-pill aqs-pill-primary">Single-Use</span>
      </div>
      <p className="aqs-auth-subtitle">
        Activate your regional Sub-Coordinator credentials.
      </p>

      {checking && <Loader message="Verifying single-use invitation link..." />}

      {!checking && tokenError && (
        <>
          <Alert variant="danger">{tokenError}</Alert>
          <div className="text-center mt-3">
            <Link to="/login" className="aqs-auth-link small">
              Return to Sign In
            </Link>
          </div>
        </>
      )}

      {!checking && !tokenError && inviteInfo && (
        <>
          <div
            className="p-3 rounded border mb-3 small"
            style={{ backgroundColor: '#F4F8FB', borderColor: '#CBD5E1' }}
          >
            <div>
              <strong>Invited Email:</strong> {inviteInfo.email}
            </div>
            <div>
              <strong>Assigned Region:</strong> {regionText || 'Regional Scope'}
            </div>
            <div className="text-aqs-secondary">
              Expires: {new Date(inviteInfo.expiresAt).toLocaleString()}
            </div>
          </div>

          {submitError && <Alert variant="danger">{submitError}</Alert>}

          <form onSubmit={handleAccept}>
            <div className="mb-3">
              <label htmlFor="invite-name" className="aqs-auth-label">
                Full Name
              </label>
              <input
                id="invite-name"
                type="text"
                className="aqs-auth-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="mb-3">
              <label htmlFor="invite-password" className="aqs-auth-label">
                Password (min 6 chars)
              </label>
              <div className="aqs-auth-pw-wrap">
                <input
                  id="invite-password"
                  type={showPassword ? 'text' : 'password'}
                  className="aqs-auth-input"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
              <label htmlFor="invite-phone" className="aqs-auth-label">
                Phone (optional)
              </label>
              <input
                id="invite-phone"
                type="text"
                className="aqs-auth-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <button type="submit" className="aqs-auth-btn" disabled={submitting}>
              {submitting ? 'Activating Account...' : 'Accept Invite & Enter Console'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  )
}

export default CoordinatorInvitePage
