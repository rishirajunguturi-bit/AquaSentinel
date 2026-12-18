import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APIProvider, Map, Marker, useMap } from '@vis.gl/react-google-maps'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

function MapController({ center, zoom, accuracy }) {
  const map = useMap()
  const circleRef = useRef(null)

  useEffect(() => {
    if (!map || !center) return
    map.panTo(center)
    if (zoom) {
      map.setZoom(zoom)
    }
  }, [map, center, zoom])

  useEffect(() => {
    if (!map || !window.google?.maps) return

    if (circleRef.current) {
      circleRef.current.setMap(null)
      circleRef.current = null
    }

    if (accuracy && center) {
      circleRef.current = new window.google.maps.Circle({
        map,
        center,
        radius: accuracy,
        strokeColor: '#0d9488',
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
        fillColor: '#0d9488',
        fillOpacity: 0.15,
        clickable: false
      })
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null)
        circleRef.current = null
      }
    }
  }, [map, center, accuracy])

  return null
}

function ReportIssuePage() {
  const [category, setCategory] = useState('PUBLIC_TAP_LEAK')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [observedAt, setObservedAt] = useState('')
  const [severity, setSeverity] = useState('')
  const [latitude, setLatitude] = useState(12.9716)
  const [longitude, setLongitude] = useState(77.5946)
  const [photo, setPhoto] = useState(null)
  const [mapFailed, setMapFailed] = useState(!GOOGLE_MAPS_API_KEY)

  const [useCurrentLocation, setUseCurrentLocation] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState(null)
  const [accuracy, setAccuracy] = useState(null)
  const [mapZoom, setMapZoom] = useState(13)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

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
      (pos) => {
        setLatitude(pos.coords.latitude)
        setLongitude(pos.coords.longitude)
        setAccuracy(Math.round(pos.coords.accuracy))
        setMapZoom(16)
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
          setGeoError('Could not detect location. Please pick the spot manually.')
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const payload = {
        category,
        description,
        latitude: Number(Number(latitude).toFixed(6)),
        longitude: Number(Number(longitude).toFixed(6)),
        address,
        observedAt: new Date(observedAt).toISOString(),
        severity: severity || null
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

  const currentCenter = { lat: Number(latitude), lng: Number(longitude) }

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <Card>
            <h1 className="h4 fw-bold mb-3">Report a Water-Loss Issue</h1>
            {error && <Alert variant="danger">{error}</Alert>}
            <form onSubmit={handleSubmit}>
              <Input
                label="Category"
                as="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="PUBLIC_TAP_LEAK">Public Tap Leak</option>
                <option value="PIPE_BURST">Pipe Burst</option>
                <option value="TANK_OVERFLOW">Tank Overflow</option>
                <option value="WATER_WASTAGE">Water Wastage</option>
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

              <Input
                label="Address / Landmark"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />

              <div className="row">
                <div className="col-md-6">
                  <Input
                    label="Observed At"
                    type="datetime-local"
                    value={observedAt}
                    onChange={(e) => setObservedAt(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <Input
                    label="Severity (optional)"
                    type="text"
                    placeholder="e.g. Moderate"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                  />
                </div>
              </div>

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

                {geoLoading && <Loader message="Detecting your location..." />}
                {geoError && <Alert variant="warning" className="py-2 small">{geoError}</Alert>}
                {accuracy !== null && !geoLoading && (
                  <div className="small text-muted mb-2">
                    Accurate to about {accuracy} m (drag marker or click map to adjust)
                  </div>
                )}

                {!mapFailed && GOOGLE_MAPS_API_KEY ? (
                  <div style={{ height: '280px', borderRadius: '0.5rem', overflow: 'hidden' }}>
                    <APIProvider
                      apiKey={GOOGLE_MAPS_API_KEY}
                      onError={() => setMapFailed(true)}
                    >
                      <Map
                        defaultCenter={currentCenter}
                        defaultZoom={mapZoom}
                        onClick={(ev) => {
                          if (ev.detail?.latLng) {
                            setLatitude(ev.detail.latLng.lat)
                            setLongitude(ev.detail.latLng.lng)
                          }
                        }}
                      >
                        <MapController center={currentCenter} zoom={mapZoom} accuracy={accuracy} />
                        <Marker
                          position={currentCenter}
                          draggable
                          onDragEnd={(ev) => {
                            if (ev.latLng) {
                              setLatitude(ev.latLng.lat())
                              setLongitude(ev.latLng.lng())
                            }
                          }}
                        />
                      </Map>
                    </APIProvider>
                  </div>
                ) : (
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
                )}
              </div>

              <div className="mb-4">
                <label className="form-label fw-medium">Photo (optional, JPG/PNG, max 5 MB)</label>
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
