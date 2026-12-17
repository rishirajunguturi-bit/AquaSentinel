import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchHealth } from '../api/healthApi.js'

function HomePage() {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let isMounted = true

    async function loadHealth() {
      try {
        setLoading(true)
        setError(null)
        const data = await fetchHealth()
        if (isMounted) {
          setHealth(data)
        }
      } catch (err) {
        if (isMounted) {
          const message =
            err.response?.data?.database === 'DOWN'
              ? 'Backend is reachable, but database is DOWN.'
              : err.message || 'Failed to connect to backend.'
          setError(message)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadHealth()
    return () => {
      isMounted = false
    }
  }, [])

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-8 col-lg-6">
          <div className="card shadow-sm">
            <div className="card-body p-4">
              <h1 className="h3 mb-2">AquaSentinel</h1>
              <p className="text-muted mb-4">
                Water Loss Reporting and Response — System Health
              </p>

              {loading && (
                <div className="alert alert-info mb-0" role="status">
                  Checking backend and MySQL connection...
                </div>
              )}

              {!loading && error && (
                <div className="alert alert-danger mb-0" role="alert">
                  <strong>Error:</strong> {error}
                </div>
              )}

              {!loading && !error && health && (
                <div className="alert alert-success mb-0" role="status">
                  <div>
                    <strong>Status:</strong> {health.status}
                  </div>
                  <div>
                    <strong>Database:</strong> {health.database}
                  </div>
                </div>
              )}

              <div className="mt-4 d-flex gap-2">
                <Link to="/login" className="btn btn-primary">
                  Login
                </Link>
                <Link to="/register" className="btn btn-outline-primary">
                  Register (Reporter)
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default HomePage
