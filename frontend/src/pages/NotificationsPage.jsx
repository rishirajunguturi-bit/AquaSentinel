import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import {
  formatThreadStepMessage,
  groupNotificationsByIssue
} from '../utils/notificationGroups.js'

function NotificationsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [filter, setFilter] = useState('all')
  const [expandedGroups, setExpandedGroups] = useState({})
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

  async function markBlockRead(block) {
    const unread = (block?.items || []).filter((n) => !n.read)
    if (unread.length === 0) return
    try {
      setError(null)
      await Promise.all(unread.map((n) => axiosClient.patch(`/api/notifications/${n.id}/read`)))
      window.dispatchEvent(new Event('notifications-updated'))
      loadNotifications()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark notifications as read')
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

  const groupedBlocks = useMemo(
    () => groupNotificationsByIssue(visible, user?.role),
    [visible, user?.role]
  )

  function toggleGroup(key) {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }))
  }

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
                    All ({groupedBlocks.length} {groupedBlocks.length === 1 ? 'thread' : 'threads'})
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

            {!loading && !error && groupedBlocks.length === 0 && (
              <EmptyState
                title={filter === 'unread' ? 'No unread notifications' : 'Inbox is empty'}
                description="All updates for an issue appear combined into one mail thread per issue."
              />
            )}

            {!loading && !error && groupedBlocks.length > 0 && (
              <div className="d-flex flex-column gap-2">
                {groupedBlocks.map((group) => {
                  const isExpanded = Boolean(expandedGroups[group.key])
                  const latestItem = group.items[group.items.length - 1]
                  return (
                    <div
                      key={group.key}
                      className="rounded border overflow-hidden"
                      style={{
                        borderColor: group.unreadCount > 0 ? 'var(--aqs-primary)' : 'var(--aqs-border)',
                        backgroundColor: group.unreadCount > 0 ? '#F8FBFD' : '#FFFFFF'
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => toggleGroup(group.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleGroup(group.key)
                          }
                        }}
                        className="p-3 d-flex justify-content-between align-items-center flex-wrap gap-2"
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                      >
                        <div className="d-flex align-items-center gap-2 flex-wrap min-w-0">
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{
                              color: '#0875A5',
                              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                              transition: 'transform 0.18s ease',
                              flexShrink: 0
                            }}
                          >
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                          <span className="aqs-id fs-6">{group.title}</span>
                          <span className="aqs-pill aqs-pill-neutral">
                            {group.items.length} {group.items.length === 1 ? 'update' : 'updates'}
                          </span>
                          {group.unreadCount > 0 && (
                            <span className="badge rounded-pill bg-danger">
                              {group.unreadCount} unread
                            </span>
                          )}
                          {!isExpanded && latestItem && (
                            <span className="small text-aqs-secondary text-truncate" style={{ maxWidth: '340px' }}>
                              Latest: {formatThreadStepMessage(latestItem.message)}
                            </span>
                          )}
                        </div>

                        <div
                          className="d-flex align-items-center gap-2 flex-wrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="small text-aqs-secondary me-1">
                            {new Date(group.latestAt).toLocaleString()}
                          </span>
                          {group.unreadCount > 0 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-aqs-outline py-1"
                              onClick={() => markBlockRead(group)}
                            >
                              Mark read
                            </button>
                          )}
                          {group.linkTo && (
                            <Link
                              to={group.linkTo}
                              className="btn btn-sm btn-aqs-outline py-1"
                            >
                              Open
                            </Link>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div
                          className="px-3 pb-3 pt-2 border-top"
                          style={{ backgroundColor: '#FFFFFF' }}
                        >
                          <div
                            className="ps-3 border-start ms-2 d-flex flex-column gap-1"
                            style={{ borderColor: '#CBD5E1' }}
                          >
                            {group.items.map((n) => (
                              <div
                                key={n.id}
                                className="d-flex justify-content-between align-items-baseline gap-3 flex-wrap py-1"
                              >
                                <div
                                  className={`small ${n.read ? 'text-aqs-secondary' : 'fw-semibold'}`}
                                  style={{ color: n.read ? undefined : '#092D40' }}
                                >
                                  <span className="me-2" style={{ color: '#0875A5', fontWeight: 700 }}>
                                    &rarr;
                                  </span>
                                  <span>{formatThreadStepMessage(n.message)}</span>
                                </div>
                                <span
                                  className="text-aqs-secondary text-nowrap"
                                  style={{ fontSize: '0.74rem' }}
                                >
                                  {new Date(n.createdAt).toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default NotificationsPage
