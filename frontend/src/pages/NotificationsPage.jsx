import { useEffect, useState } from 'react'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { formatNotificationMessage } from '../utils/formatters.js'

function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function loadNotifications() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get('/api/notifications')
      setNotifications(res.data || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadNotifications()
  }, [])

  async function markRead(id) {
    await axiosClient.patch(`/api/notifications/${id}/read`)
    loadNotifications()
  }

  const unreadCount = notifications.filter((n) => !n.read).length
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <Card>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div className="d-flex align-items-center gap-2">
                <h1 className="h4 fw-bold mb-0">Notifications Inbox</h1>
                {unreadCount > 0 && (
                  <span className="badge bg-danger">{unreadCount} unread</span>
                )}
              </div>
              <div className="btn-group btn-group-sm">
                <button
                  type="button"
                  className={`btn ${filter === 'all' ? 'btn-aqua' : 'btn-outline-secondary'}`}
                  onClick={() => setFilter('all')}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  className={`btn ${filter === 'unread' ? 'btn-aqua' : 'btn-outline-secondary'}`}
                  onClick={() => setFilter('unread')}
                >
                  Unread ({unreadCount})
                </button>
              </div>
            </div>

            {loading && <Loader message="Loading inbox..." />}
            {error && <Alert variant="danger">{error}</Alert>}

            {!loading && !error && visible.length === 0 && (
              <EmptyState
                title={filter === 'unread' ? 'No unread notifications' : 'Inbox is empty'}
                description="Updates about your issues and assignments will appear here."
              />
            )}

            {!loading && !error && visible.length > 0 && (
              <div className="list-group list-group-flush">
                {visible.map((n) => (
                  <div
                    key={n.id}
                    className={`list-group-item px-0 d-flex justify-content-between align-items-start gap-3 ${
                      n.read ? '' : 'bg-light rounded px-2'
                    }`}
                  >
                    <div>
                      <div className={n.read ? 'text-muted' : 'fw-semibold'}>
                        {formatNotificationMessage(n.message)}
                      </div>
                      <div className="small text-muted">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary text-nowrap"
                        onClick={() => markRead(n.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default NotificationsPage
