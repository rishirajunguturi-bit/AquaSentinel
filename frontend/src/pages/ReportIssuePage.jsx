import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APIProvider } from '@vis.gl/react-google-maps'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'
import DateTimePickerField from '../components/ui/DateTimePickerField.jsx'
import {
  GoogleInteractiveLocationMap,
  PlacesSearchInner,
  reverseGeocodeLocation
} from '../components/maps/GoogleMaps.jsx'
import { useGoogleMapsKey } from '../hooks/useGoogleMapsKey.js'
import { formatIssueAge } from '../utils/formatters.js'

function ReportIssuePage() {
  const [category, setCategory] = useState('PUBLIC_TAP_LEAK')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [landmark, setLandmark] = useState('')
  const [observedAt, setObservedAt] = useState('')
  const [severity, setSeverity] = useState('')
  const [severityError, setSeverityError] = useState(null)
  const [latitude, setLatitude] = useState(12.9716)
  const [longitude, setLongitude] = useState(77.5946)
  const [photo, setPhoto] = useState(null)

  const mapsKey = useGoogleMapsKey()
  const [mapFailed, setMapFailed] = useState(false)

  const [useCurrentLocation, setUseCurrentLocation] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState(null)
  const [accuracy, setAccuracy] = useState(null)
  const [mapZoom, setMapZoom] = useState(13)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    const prevAuthFailure = window.gm_authFailure
    window.gm_authFailure = () => {
      setMapFailed(true)
      if (typeof prevAuthFailure === 'function') prevAuthFailure()
    }
    return () => {
      window.gm_authFailure = prevAuthFailure
    }
  }, [])

  function handleLocationToggle(checked) {
    setUseCurrentLocation(checked)
    setGeoError(null)

    if (!checked) {
      setGeoLoading(false)
      setAccuracy(null)
      setMapZoom(13)
      return
    }

    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser. Please pick manually.')
      return
    }

    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setLatitude(lat)
        setLongitude(lng)
        setAccuracy(Math.round(pos.coords.accuracy))
        setMapZoom(16)

        const resolved = await reverseGeocodeLocation(lat, lng)
        if (resolved?.address) {
          setAddress(resolved.address)
          if (resolved.landmark) {
            setLandmark(resolved.landmark)
          }
        } else {
          setGeoError('Location detected, but address lookup failed. You can enter the address manually.')
        }
        setGeoLoading(false)
      },
      (err) => {
        setGeoLoading(false)
        setAccuracy(null)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. You can still pick the spot manually.')
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Location unavailable. Please pick the spot manually.')
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location request timed out. Please pick the spot manually.')
        } else {
          setGeoError('Failed to detect location. Please pick the spot manually.')
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!severity) {
      setSeverityError('Please select a severity level.')
      return
    }
    setSeverityError(null)
    setLoading(true)
    setError(null)
    try {
      const payload = {
        category,
        description,
        latitude: Number(Number(latitude).toFixed(6)),
        longitude: Number(Number(longitude).toFixed(6)),
        address,
        landmark: landmark.trim() || null,
        observedAt: new Date(observedAt).toISOString(),
        severity
      }
      const res = await axiosClient.post('/api/issues', payload)
      const issueId = res.data.id

      if (photo) {
        const formData = new FormData()
        formData.append('file', photo)
        await axiosClient.post(`/api/issues/${issueId}/media`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        })
      }

      navigate(`/reporter/issues/${issueId}`)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit report')
    } finally {
      setLoading(false)
    }
  }

  const googleReady = !mapFailed && Boolean(mapsKey)

  return (
    <PageContainer
      title="Report Water Leakage"
      subtitle="Search an address in India, use your current location, or pin the leak on Google Maps"
    >
      <div className="row">
        <div className="col-12 col-xl-10">
          <Card>
            <h2 className="h5 fw-bold mb-3">Incident Details &amp; Location</h2>
            {error && <Alert variant="danger">{error}</Alert>}
            <form onSubmit={handleSubmit}>
              <Input
                label="Category"
                as="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="PUBLIC_TAP_LEAK">Public tap leak</option>
                <option value="PIPE_BURST">Pipe burst</option>
                <option value="TANK_OVERFLOW">Tank overflow</option>
                <option value="WATER_WASTAGE">Water wastage</option>
                <option value="OTHER">Other</option>
              </Input>

              <div className="mb-3">
                <label className="form-label fw-medium">Description</label>
                <textarea
                  className="form-control aqua-input"
                  rows="3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              {googleReady ? (
                <APIProvider
                  apiKey={mapsKey}
                  libraries={['places', 'geocoding']}
                  onError={() => setMapFailed(true)}
                >
                  <PlacesSearchInner
                    id="address-search"
                    label="Address (search or autofill with current location)"
                    address={address}
                    onAddressChange={setAddress}
                    onPlaceSelect={(formatted, lat, lng, displayName) => {
                      setAddress(formatted)
                      if (displayName && !landmark) setLandmark(displayName)
                      setLatitude(lat)
                      setLongitude(lng)
                      setAccuracy(null)
                      setMapZoom(16)
                    }}
                  />

                  <Input
                    label="Landmark (optional)"
                    type="text"
                    placeholder="e.g. Near Municipal School"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                  />

                  <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                      <label className="form-label fw-medium mb-0">
                        Location ({Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)})
                      </label>
                      <div className="form-check form-switch mb-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="useCurrentLocation"
                          checked={useCurrentLocation}
                          onChange={(e) => handleLocationToggle(e.target.checked)}
                        />
                        <label className="form-check-label small" htmlFor="useCurrentLocation">
                          Use my current location
                        </label>
                      </div>
                    </div>

                    {geoLoading && <Loader message="Detecting location and filling address..." />}
                    {geoError && <Alert variant="warning" className="py-2 small">{geoError}</Alert>}
                    {accuracy !== null && !geoLoading && (
                      <div className="small text-muted mb-2">
                        Accurate to about {accuracy} m (drag marker or click map to adjust)
                      </div>
                    )}

                    <GoogleInteractiveLocationMap
                      latitude={latitude}
                      longitude={longitude}
                      zoom={mapZoom}
                      accuracy={accuracy}
                      onPositionChange={(lat, lng) => {
                        setLatitude(lat)
                        setLongitude(lng)
                      }}
                    />
                  </div>
                </APIProvider>
              ) : (
                <>
                  <Input
                    label="Address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    required
                  />
                  <Input
                    label="Landmark (optional)"
                    type="text"
                    placeholder="e.g. Near Municipal School"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                  />
                  <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                      <span className="small text-aqs-secondary">
                        Configure Google Maps API key in backend application.properties, or use current location / manual coordinates:
                      </span>
                      <div className="form-check form-switch mb-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="useCurrentLocationFallback"
                          checked={useCurrentLocation}
                          onChange={(e) => handleLocationToggle(e.target.checked)}
                        />
                        <label className="form-check-label small" htmlFor="useCurrentLocationFallback">
                          Use my current location
                        </label>
                      </div>
                    </div>
                    {geoLoading && <Loader message="Detecting location and filling address..." />}
                    {geoError && <Alert variant="warning" className="py-2 small">{geoError}</Alert>}
                  </div>
                  <div className="row">
                    <div className="col-md-6">
                      <Input
                        label="Latitude (-90 to 90)"
                        type="number"
                        step="any"
                        min="-90"
                        max="90"
                        value={latitude}
                        onChange={(e) => setLatitude(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <Input
                        label="Longitude (-180 to 180)"
                        type="number"
                        step="any"
                        min="-180"
                        max="180"
                        value={longitude}
                        onChange={(e) => setLongitude(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="row">
                <div className="col-md-6">
                  <DateTimePickerField
                    id="observed-at"
                    label="Observed At"
                    value={observedAt}
                    onChange={setObservedAt}
                    presets={[
                      { label: 'Now', offsetMinutes: 0 },
                      { label: '-15m', offsetMinutes: -15 },
                      { label: '-1h', offsetMinutes: -60 },
                      { label: '-1d', offsetMinutes: -1440 }
                    ]}
                    helper={
                      <>
                        Issue age since observed: <strong>{formatIssueAge(observedAt)}</strong>
                      </>
                    }
                  />
                </div>
                <div className="col-md-6">
                  <div className="mb-3">
                    <label htmlFor="severity" className="form-label fw-medium">
                      Severity
                    </label>
                    <select
                      id="severity"
                      className={`form-select aqua-input ${severityError ? 'is-invalid' : ''}`}
                      value={severity}
                      onChange={(e) => {
                        setSeverity(e.target.value)
                        if (e.target.value) setSeverityError(null)
                      }}
                      required
                    >
                      <option value="">Select severity...</option>
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                    {severityError && <div className="invalid-feedback">{severityError}</div>}
                  </div>
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-medium">
                  Photo Evidence (JPG/PNG, max 5 MB — automatically verified by AquaSentinel ML)
                </label>
                <input
                  type="file"
                  className="form-control aqua-input"
                  accept="image/jpeg,image/png"
                  onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                />
              </div>

              <div className="d-flex gap-2">
                <Button type="submit" disabled={loading}>
                  {loading ? 'Submitting...' : 'Submit Report'}
                </Button>
                <Button variant="outline" onClick={() => navigate('/reporter')}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </PageContainer>
  )
}

export default ReportIssuePage
