import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import AuthShell from '../components/layout/AuthShell.jsx'
import SmoothLink, { smoothNavigate } from '../components/ui/SmoothLink.jsx'
import Alert from '../components/ui/Alert.jsx'
import RoleDropdown from '../components/ui/RoleDropdown.jsx'
import { IconEye, IconEyeOff } from '../components/ui/Icons.jsx'

function roleHomePath(role) {
  if (role === 'TECHNICIAN') return '/technician'
  return '/reporter'
}

function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState('REPORTER')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const { saveAuth } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await axiosClient.post('/api/auth/register', {
        name,
        email,
        password,
        role
      })
      saveAuth({
        ...res.data,
        profileComplete: res.data.profileComplete === true
      })
      if (res.data.profileComplete !== true) {
        smoothNavigate(navigate, '/profile?onboarding=1')
      } else {
        smoothNavigate(navigate, roleHomePath(res.data.role))
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <h2 className="aqs-auth-title">Create your account</h2>
      <p className="aqs-auth-subtitle">
        Join AquaSentinel to report leaks or respond as a field technician.
      </p>

      {error && <Alert variant="danger">{error}</Alert>}

      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="register-name" className="aqs-auth-label">
            Full Name
          </label>
          <input
            id="register-name"
            type="text"
            className="aqs-auth-input"
            placeholder="Enter your full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        </div>

        <div className="mb-3">
          <label htmlFor="register-email" className="aqs-auth-label">
            Email Address
          </label>
          <input
            id="register-email"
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
          <label htmlFor="register-password" className="aqs-auth-label">
            Password (min 6 characters)
          </label>
          <div className="aqs-auth-pw-wrap">
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              className="aqs-auth-input"
              placeholder="Create a strong password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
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
          <RoleDropdown id="register-role" label="Role" value={role} onChange={setRole} />
        </div>

        <button type="submit" className="aqs-auth-btn" disabled={loading}>
          {loading ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <div className="mt-4 pt-3 border-top text-center small" style={{ color: '#5B6E82' }}>
        <div>
          Already have an account?{' '}
          <SmoothLink to="/login" className="aqs-auth-link">
            Sign in
          </SmoothLink>
        </div>
        <div className="mt-1" style={{ fontSize: '0.76rem' }}>
          Coordinator onboarding is by invitation only via Primary Coordinator.
        </div>
      </div>
    </AuthShell>
  )
}

export default RegisterPage
