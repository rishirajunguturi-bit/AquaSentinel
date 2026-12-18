import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'

function roleHomePath(role) {
  if (role === 'COORDINATOR') return '/coordinator'
  if (role === 'TECHNICIAN') return '/technician'
  return '/reporter'
}

function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('REPORTER')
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
      const res = await axiosClient.post('/api/auth/login', { email, password, role })
      saveAuth(res.data)
      navigate(roleHomePath(res.data.role))
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-md-6 col-lg-5">
          <Card>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h4 mb-0">Login</h2>
              <Link to="/coordinator/login" className="small text-decoration-none">
                Coordinator Login
              </Link>
            </div>
            {error && <Alert variant="danger">{error}</Alert>}
            <form onSubmit={handleSubmit}>
              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Input
                label="Role"
                as="select"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="REPORTER">Reporter</option>
                <option value="TECHNICIAN">Technician</option>
              </Input>
              <Button type="submit" className="w-100" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
            <div className="mt-3 text-center">
              <Link to="/register">Need an account? Register</Link>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default LoginPage
