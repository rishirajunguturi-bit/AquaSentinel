import { useEffect, useState } from 'react'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'

function ProfilePage() {
  const { user, saveAuth } = useAuth()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [baseAddress, setBaseAddress] = useState('')
  const [avatarUrl, setAvatarUrl] = useState(null)
  const [avatarSrc, setAvatarSrc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  async function loadProfile() {
    try {
      setLoading(true)
      setError(null)
      const res = await axiosClient.get('/api/users/me/profile')
      setName(res.data.name || '')
      setPhone(res.data.phone || '')
      setBaseAddress(res.data.baseAddress || '')
      setAvatarUrl(res.data.avatarUrl || null)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProfile()
  }, [])

  useEffect(() => {
    if (!avatarUrl) {
      setAvatarSrc(null)
      return
    }
    let active = true
    let objectUrl = null
    async function loadAvatar() {
      try {
        const res = await axiosClient.get(avatarUrl, { responseType: 'blob' })
        objectUrl = URL.createObjectURL(res.data)
        if (active) setAvatarSrc(objectUrl)
      } catch {
        if (active) setAvatarSrc(null)
      }
    }
    loadAvatar()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [avatarUrl])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.put('/api/users/me/profile', {
        name,
        phone: phone || null,
        baseAddress: baseAddress || null
      })
      const token = localStorage.getItem('token')
      if (token) {
        saveAuth({
          token,
          id: res.data.id,
          name: res.data.name,
          email: res.data.email,
          role: res.data.role
        })
      }
      setSuccess('Profile updated.')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setSuccess(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await axiosClient.post('/api/users/me/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setAvatarUrl(res.data.avatarUrl)
      setSuccess('Profile picture updated.')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload profile picture')
    }
  }

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-lg-7">
          <Card>
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h1 className="h4 fw-bold mb-0">My Profile</h1>
              {user?.role && <StatusBadge status={user.role} />}
            </div>

            {loading && <Loader message="Loading profile..." />}
            {error && <Alert variant="danger">{error}</Alert>}
            {success && <Alert variant="success">{success}</Alert>}

            {!loading && (
              <>
                <div className="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt="Profile"
                      className="rounded-circle border"
                      style={{ width: '72px', height: '72px', objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold fs-4"
                      style={{ width: '72px', height: '72px' }}
                    >
                      {(name || user?.name || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <label htmlFor="avatar-upload" className="btn btn-sm btn-aqua-outline mb-1">
                      Upload Profile Picture
                    </label>
                    <input
                      id="avatar-upload"
                      type="file"
                      className="d-none"
                      accept="image/jpeg,image/png"
                      onChange={handleAvatarChange}
                    />
                    <div className="small text-muted">JPG or PNG, max 5 MB</div>
                  </div>
                </div>

                <form onSubmit={handleSave}>
                  <Input
                    label="Full Name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <Input
                    label="Phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                  <Input
                    label="Address / Area"
                    type="text"
                    value={baseAddress}
                    onChange={(e) => setBaseAddress(e.target.value)}
                    required
                  />
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Profile'}
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default ProfilePage
