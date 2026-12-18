import { useState } from 'react'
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

function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('REPORTER')
  const [accessCode, setAccessCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const { saveAuth } = useAuth()
  const navigate = useNavigate()

  const needsAccessCode = role === 'TECHNICIAN'

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const payload = { name, email, password, role }
      if (needsAccessCode) {
        payload.accessCode = accessCode
      }
      const res = await axiosClient.post('/api/auth/register', payload)
      saveAuth(res.data)
      navigate(roleHomePath(res.data.role))
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-md-6 col-lg-5">
          <Card>
            <h2 className="h4 mb-3">Sign Up</h2>
            {error && <Alert variant="danger">{error}</Alert>}
            <form onSubmit={handleSubmit}>
              <Input
                label="Name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password (min 6 chars)"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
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
              {needsAccessCode && (
                <Input
                  label="Staff Access Code"
                  type="password"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  required
                />
              )}
              <Button type="submit" className="w-100" disabled={loading}>
                {loading ? 'Creating account...' : 'Register'}
              </Button>
            </form>
            <div className="mt-3 text-center">
              <Link to="/login">Already have an account? Login</Link>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default RegisterPage
