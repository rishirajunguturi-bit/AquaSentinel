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
    try {
      setError(null)
      await axiosClient.patch(`/api/notifications/${id}/read`)
      window.dispatchEvent(new Event('notifications-updated'))
      loadNotifications()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark notification as read')
    }
  }

  async function markAllRead() {
    const unread = notifications.filter((n) => !n.read)
    if (unread.length === 0) return
    try {
      setError(null)
      try {
        await axiosClient.patch('/api/notifications/read-all')
      } catch (err) {
        const status = err.response?.status
        if (status === 404 || status === 405) {
          await Promise.all(unread.map((n) => axiosClient.patch(`/api/notifications/${n.id}/read`)))
        } else {
          throw err
        }
      }
      window.dispatchEvent(new Event('notifications-updated'))
      loadNotifications()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark all notifications as read')
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-12 col-lg-10 col-xl-9">
          <Card>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
              <div className="d-flex align-items-center gap-2">
                <h1 className="h4 fw-bold mb-0">Notifications Inbox</h1>
                {unreadCount > 0 && (
                  <span className="badge rounded-pill bg-danger">{unreadCount} unread</span>
                )}
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-aqs-outline"
                    onClick={markAllRead}
                  >
                    Mark all as read
                  </button>
                )}
                <div className="btn-group btn-group-sm">
                  <button
                    type="button"
                    className={`btn ${filter === 'all' ? 'btn-aqua' : 'btn-aqs-outline'}`}
                    onClick={() => setFilter('all')}
                  >
                    All ({notifications.length})
                  </button>
                  <button
                    type="button"
                    className={`btn ${filter === 'unread' ? 'btn-aqua' : 'btn-aqs-outline'}`}
                    onClick={() => setFilter('unread')}
                  >
                    Unread ({unreadCount})
                  </button>
                </div>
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
              <div className="d-flex flex-column gap-2">
                {visible.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded border d-flex justify-content-between align-items-center gap-3 flex-wrap"
                    style={{ backgroundColor: n.read ? '#FFFFFF' : '#F8FAFC' }}
                  >
                    <div>
                      <div className={n.read ? 'text-aqs-secondary' : 'fw-semibold'}>
                        {formatNotificationMessage(n.message)}
                      </div>
                      <div className="small text-aqs-secondary mt-1">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        className="btn btn-sm btn-aqs-outline text-nowrap"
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
