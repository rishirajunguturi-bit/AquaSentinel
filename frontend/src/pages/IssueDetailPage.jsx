import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'

function ProtectedPhoto({ url }) {
  const [src, setSrc] = useState(null)

  useEffect(() => {
    let active = true
    let objectUrl = null

    async function load() {
      try {
        const res = await axiosClient.get(url, { responseType: 'blob' })
        objectUrl = URL.createObjectURL(res.data)
        if (active) setSrc(objectUrl)
      } catch {
        // Ignore failed image load
      }
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  if (!src) return null
  return <img src={src} alt="Issue evidence" className="img-fluid rounded border" style={{ maxHeight: '220px' }} />
}

function IssueDetailPage() {
  const { id } = useParams()
  const [issue, setIssue] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionMessage, setActionMessage] = useState(null)

  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [reason, setReason] = useState('')

  async function loadIssue() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get(`/api/issues/${id}`)
      setIssue(res.data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load issue')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadIssue()
  }, [id])

  async function handleFeedback(e) {
    e.preventDefault()
    setActionMessage(null)
    try {
      await axiosClient.post(`/api/issues/${id}/feedback`, { rating: Number(rating), comment })
      setActionMessage('Feedback submitted.')
      loadIssue()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit feedback')
    }
  }

  async function handleReopen(e) {
    e.preventDefault()
    setActionMessage(null)
    try {
      await axiosClient.post(`/api/issues/${id}/reopen`, { reason })
      setReason('')
      setActionMessage('Issue reopened.')
      loadIssue()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reopen issue')
    }
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Link to="/reporter" className="text-decoration-none">
          &larr; Back to Dashboard
        </Link>
      </div>

      {loading && <Loader message="Loading issue details..." />}
      {error && <Alert variant="danger">{error}</Alert>}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {!loading && issue && (
        <>
          <Card className="mb-4">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
              <div>
                <h1 className="h4 fw-bold mb-1">
                  Issue #{issue.id} — {issue.category}
                </h1>
                <div className="text-muted small">{issue.address}</div>
              </div>
              <StatusBadge status={issue.status} />
            </div>
            <p className="mb-2">{issue.description}</p>
            <div className="small text-secondary">
              Coordinates: {issue.latitude}, {issue.longitude} | Reopen count: {issue.reopenCount}
            </div>

            {issue.media?.length > 0 && (
              <div className="mt-3 d-flex gap-2 flex-wrap">
                {issue.media.map((m) => (
                  <ProtectedPhoto key={m.id} url={m.fileUrl} />
                ))}
              </div>
            )}
          </Card>

          <Card className="mb-4">
            <h2 className="h5 fw-semibold mb-3">Status Timeline</h2>
            {issue.timeline?.length === 0 ? (
              <p className="text-muted mb-0">No events recorded.</p>
            ) : (
              <ul className="list-group list-group-flush">
                {issue.timeline.map((ev) => (
                  <li key={ev.id} className="list-group-item px-0 d-flex justify-content-between flex-wrap">
                    <div>
                      <StatusBadge status={ev.newStatus} className="me-2" />
                      <span>{ev.note}</span>
                    </div>
                    <span className="small text-muted">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {issue.status === 'RESOLVED' && (
            <div className="row g-4">
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Submit Feedback</h2>
                  {issue.feedback ? (
                    <Alert variant="info" className="mb-0">
                      Rated <strong>{issue.feedback.rating}/5</strong>: {issue.feedback.comment || 'No comment'}
                    </Alert>
                  ) : (
                    <form onSubmit={handleFeedback}>
                      <Input
                        label="Rating (1-5)"
                        as="select"
                        value={rating}
                        onChange={(e) => setRating(e.target.value)}
                      >
                        <option value="5">5 - Excellent</option>
                        <option value="4">4 - Good</option>
                        <option value="3">3 - Okay</option>
                        <option value="2">2 - Poor</option>
                        <option value="1">1 - Very Poor</option>
                      </Input>
                      <Input
                        label="Comment (optional)"
                        type="text"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                      <Button type="submit">Submit Feedback</Button>
                    </form>
                  )}
                </Card>
              </div>
              <div className="col-md-6">
                <Card>
                  <h2 className="h5 fw-semibold mb-3">Reopen Issue</h2>
                  <form onSubmit={handleReopen}>
                    <Input
                      label="Reason"
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                    />
                    <Button type="submit" variant="outline">
                      Reopen Issue
                    </Button>
                  </form>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </PageContainer>
  )
}

export default IssueDetailPage
