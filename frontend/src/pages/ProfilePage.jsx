import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import axiosClient from '../api/axiosClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import { smoothNavigate } from '../components/ui/SmoothLink.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Loader from '../components/ui/Loader.jsx'
import Alert from '../components/ui/Alert.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import { GooglePlacesAddressField } from '../components/maps/GoogleMaps.jsx'

function roleHomePath(role) {
  if (role === 'COORDINATOR') return '/coordinator'
  if (role === 'TECHNICIAN') return '/technician'
  return '/reporter'
}

function ProfilePage() {
  const { user, saveAuth } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isOnboarding = searchParams.get('onboarding') === '1'
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [baseAddress, setBaseAddress] = useState('')
  const [baseLat, setBaseLat] = useState(null)
  const [baseLng, setBaseLng] = useState(null)
  const [avatarUrl, setAvatarUrl] = useState(null)
  const [avatarSrc, setAvatarSrc] = useState(null)
  const [profileMeta, setProfileMeta] = useState(null)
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
      setBaseLat(res.data.baseLat ?? null)
      setBaseLng(res.data.baseLng ?? null)
      setAvatarUrl(res.data.avatarUrl || null)
      setProfileMeta(res.data)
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
    if (!phone.trim() || !baseAddress.trim()) {
      setError('Phone number and Address / Area are mandatory before using AquaSentinel.')
      return
    }
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await axiosClient.put('/api/users/me/profile', {
        name: name.trim(),
        phone: phone.trim(),
        baseAddress: baseAddress.trim(),
        baseLat,
        baseLng
      })
      const savedComplete =
        typeof res.data.profileComplete === 'boolean'
          ? res.data.profileComplete
          : Boolean(res.data.phone && res.data.baseAddress)
      const token = localStorage.getItem('token')
      const shouldReturnToDashboard = isOnboarding || user?.profileComplete === false
      if (token) {
        flushSync(() => {
          saveAuth({
            token,
            id: res.data.id,
            name: res.data.name,
            email: res.data.email,
            role: res.data.role,
            primaryCoordinator: res.data.primaryCoordinator,
            assignedState: res.data.assignedState,
            assignedDistrict: res.data.assignedDistrict,
            accountStatus: res.data.accountStatus,
            violationCount: res.data.violationCount,
            profileComplete: savedComplete
          })
          setProfileMeta({ ...res.data, profileComplete: savedComplete })
        })
      } else {
        setProfileMeta({ ...res.data, profileComplete: savedComplete })
      }
      if (shouldReturnToDashboard && savedComplete) {
        smoothNavigate(navigate, roleHomePath(res.data.role))
      } else {
        setSuccess('Profile updated.')
      }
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
        <div className="col-12 col-lg-9 col-xl-8">
          <Card>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
              <h1 className="h4 fw-bold mb-0">My Profile</h1>
              <div className="d-flex gap-2 align-items-center flex-wrap">
                {user?.role === 'COORDINATOR' && (
                  <span className="aqs-pill aqs-pill-primary">
                    {profileMeta?.primaryCoordinator ?? user?.primaryCoordinator
                      ? 'Primary Coordinator (Super Admin)'
                      : `Sub-Coordinator · ${
                          profileMeta?.assignedDistrict ||
                          profileMeta?.assignedState ||
                          user?.assignedDistrict ||
                          user?.assignedState ||
                          'Regional'
                        }`}
                  </span>
                )}
                {user?.role && <StatusBadge status={user.role} />}
                {profileMeta?.accountStatus && <StatusBadge status={profileMeta.accountStatus} />}
              </div>
            </div>

            {loading && <Loader message="Loading profile..." />}
            {!loading && (isOnboarding || profileMeta?.profileComplete === false) && (
              <Alert variant="warning">
                <strong>Complete your profile to continue:</strong> Please fill in your{' '}
                <strong>Phone</strong> and <strong>Address / Area</strong> below before reporting, accepting, or coordinating issues.
              </Alert>
            )}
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
                      className="rounded-circle text-white d-flex align-items-center justify-content-center fw-bold fs-4"
                      style={{ width: '72px', height: '72px', backgroundColor: '#2563EB' }}
                    >
                      {(name || user?.name || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <label htmlFor="avatar-upload" className="btn btn-sm btn-aqs-outline mb-1">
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
                  <GooglePlacesAddressField
                    id="profile-base-address"
                    label="Address / Area"
                    placeholder="Search area or address in India (e.g. Poranki)..."
                    address={baseAddress}
                    onAddressChange={(val) => {
                      setBaseAddress(val)
                      setBaseLat(null)
                      setBaseLng(null)
                    }}
                    onPlaceSelect={(formatted, lat, lng) => {
                      setBaseAddress(formatted)
                      setBaseLat(Number(Number(lat).toFixed(6)))
                      setBaseLng(Number(Number(lng).toFixed(6)))
                    }}
                    required
                  />
                  <Button type="submit" disabled={saving}>
                    {saving
                      ? 'Saving...'
                      : isOnboarding || profileMeta?.profileComplete === false
                        ? 'Save Profile & Continue to Dashboard'
                        : 'Save Profile'}
                  </Button>
                </form>

                {user?.role === 'REPORTER' && profileMeta && (
                  <div className="mt-4 pt-3 border-top">
                    <h2 className="h6 fw-bold mb-2">
                      Account Standing &amp; Warning History ({profileMeta.violationCount ?? 0}/3 strikes)
                    </h2>
                    {(!profileMeta.warnings || profileMeta.warnings.length === 0) ? (
                      <div className="small text-aqs-secondary">No fake-report violations recorded.</div>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {profileMeta.warnings.map((w) => (
                          <div key={w.id} className="p-2 rounded border bg-light small">
                            <StatusBadge status={w.warningLevel} className="me-2" />
                            <span>Strike #{w.strikeNumber} · Issue #{w.issueId}</span>
                            {w.reason && <div className="text-aqs-secondary mt-1">{w.reason}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default ProfilePage
