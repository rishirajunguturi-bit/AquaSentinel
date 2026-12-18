import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchHealth } from '../api/healthApi.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'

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
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <Card>
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
              <div>
                <h1 className="h3 fw-bold mb-1">AquaSentinel</h1>
                <p className="text-muted mb-0">
                  Community Water Loss Reporting &amp; Municipal Response
                </p>
              </div>
              {health && <StatusBadge status={health.status} />}
            </div>

            {loading && <Loader message="Checking backend and MySQL connection..." />}

            {!loading && error && (
              <Alert variant="danger" className="mb-0">
                <strong>Error:</strong> {error}
              </Alert>
            )}

            {!loading && !error && health && (
              <Alert variant="success" className="mb-0">
                <div className="d-flex flex-wrap gap-3">
                  <span>
                    <strong>API Status:</strong> <StatusBadge status={health.status} />
                  </span>
                  <span>
                    <strong>Database:</strong> <StatusBadge status={health.database} />
                  </span>
                </div>
              </Alert>
            )}

            <div className="mt-4 d-flex gap-2 flex-wrap">
              <Link to="/login" className="btn btn-aqua">
                Login
              </Link>
              <Link to="/register" className="btn btn-aqua-outline">
                Register
              </Link>
              <Link to="/coordinator/login" className="btn btn-outline-secondary">
                Coordinator Login
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default HomePage
