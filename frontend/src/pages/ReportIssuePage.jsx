import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APIProvider, Map, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import axiosClient from '../api/axiosClient.js'
import PageContainer from '../components/layout/PageContainer.jsx'
import Card from '../components/ui/Card.jsx'
import Input from '../components/ui/Input.jsx'
import Button from '../components/ui/Button.jsx'
import Alert from '../components/ui/Alert.jsx'
import Loader from '../components/ui/Loader.jsx'

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

function PlacesAddressInput({ address, onAddressChange, onPlaceSelect }) {
  const places = useMapsLibrary('places')
  const [suggestions, setSuggestions] = useState([])
  const [placesUnavailable, setPlacesUnavailable] = useState(false)

  async function handleInputChange(value) {
    onAddressChange(value)
    if (!places?.AutocompleteSuggestion || value.trim().length < 2) {
      setSuggestions([])
      return
    }
    try {
      const { suggestions: results } =
        await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: value,
          includedRegionCodes: ['in']
        })
      setSuggestions(results || [])
      setPlacesUnavailable(false)
    } catch {
      setSuggestions([])
      setPlacesUnavailable(true)
    }
  }

  async function handleSelect(suggestion) {
    setSuggestions([])
    try {
      const place = suggestion.placePrediction.toPlace()
      await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] })
      const formatted = place.formattedAddress || place.displayName || address
      if (place.location) {
        onPlaceSelect(formatted, place.location.lat(), place.location.lng())
      } else {
        onAddressChange(formatted)
      }
    } catch {
      setPlacesUnavailable(true)
    }
  }

  return (
    <div className="mb-3 position-relative">
      <label htmlFor="address-search" className="form-label fw-medium">
        Address (search or type manually)
      </label>
      <input
        id="address-search"
        type="text"
        className="form-control aqua-input"
        placeholder="Search area or street (e.g. Kanuru)..."
        value={address}
        onChange={(e) => handleInputChange(e.target.value)}
        autoComplete="off"
        required
      />
      {placesUnavailable && (
        <div className="form-text text-warning">
          Address suggestions unavailable; please type the address manually.
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="list-group position-absolute w-100 shadow-sm" style={{ zIndex: 1050 }}>
          {suggestions.map((s, idx) => (
            <button
              key={s.placePrediction?.placeId || idx}
              type="button"
              className="list-group-item list-group-item-action small text-start"
              onClick={() => handleSelect(s)}
            >
              {s.placePrediction?.text?.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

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
  const [landmark, setLandmark] = useState('')
  const [observedAt, setObservedAt] = useState('')
  const [severity, setSeverity] = useState('')
  const [severityError, setSeverityError] = useState(null)
  const [latitude, setLatitude] = useState(12.9716)
  const [longitude, setLongitude] = useState(77.5946)
  const [photo, setPhoto] = useState(null)
  const [mapFailed, setMapFailed] = useState(!GOOGLE_MAPS_API_KEY)
  const [placesError, setPlacesError] = useState(null)

  const [useCurrentLocation, setUseCurrentLocation] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState(null)
  const [accuracy, setAccuracy] = useState(null)
  const [mapZoom, setMapZoom] = useState(13)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  async function reverseGeocode(lat, lng) {
    if (!window.google?.maps?.importLibrary) return
    try {
      const { Geocoder } = await window.google.maps.importLibrary('geocoding')
      const geocoder = new Geocoder()
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === 'OK' && results?.length > 0) {
          setAddress(results[0].formatted_address)
          const comp = results[0].address_components?.find((c) =>
            c.types?.some((t) =>
              t === 'point_of_interest' || t === 'sublocality_level_1' || t === 'sublocality' || t === 'neighborhood'
            )
          )
          if (comp) {
            setLandmark(comp.long_name)
          }
        }
      })
    } catch {
      // Ignore reverse geocode failure; manual entry still works
    }
  }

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
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setLatitude(lat)
        setLongitude(lng)
        setAccuracy(Math.round(pos.coords.accuracy))
        setMapZoom(16)
        setGeoLoading(false)
        reverseGeocode(lat, lng)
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

  const currentCenter = { lat: Number(latitude), lng: Number(longitude) }

  return (
    <PageContainer>
      <div className="row justify-content-center">
        <div className="col-lg-8">
          <Card>
            <h1 className="h4 fw-bold mb-3">Report a Water-Loss Issue</h1>
            {error && <Alert variant="danger">{error}</Alert>}
            {placesError && <Alert variant="warning" className="py-2 small">{placesError}</Alert>}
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

              {!mapFailed && GOOGLE_MAPS_API_KEY ? (
                <APIProvider
                  apiKey={GOOGLE_MAPS_API_KEY}
                  libraries={['places', 'geocoding']}
                  onError={() => setMapFailed(true)}
                >
                  <PlacesAddressInput
                    address={address}
                    onAddressChange={setAddress}
                    onPlaceSelect={(formatted, lat, lng) => {
                      setAddress(formatted)
                      setLatitude(lat)
                      setLongitude(lng)
                      setMapZoom(16)
                    }}
                    onPlacesError={setPlacesError}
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

                    {geoLoading && <Loader message="Detecting your location..." />}
                    {geoError && <Alert variant="warning" className="py-2 small">{geoError}</Alert>}
                    {accuracy !== null && !geoLoading && (
                      <div className="small text-muted mb-2">
                        Accurate to about {accuracy} m (drag marker or click map to adjust)
                      </div>
                    )}

                    <div style={{ height: '280px', borderRadius: '0.5rem', overflow: 'hidden' }}>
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
                    </div>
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
                  <Input
                    label="Observed At"
                    type="datetime-local"
                    value={observedAt}
                    onChange={(e) => setObservedAt(e.target.value)}
                    required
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
                      <option value="LOW">Low — minor drip</option>
                      <option value="MEDIUM">Medium — steady leak</option>
                      <option value="HIGH">High — heavy flow or road flooding</option>
                    </select>
                    <div className="form-text">
                      Low: minor drip | Medium: steady leak | High: heavy flow or road flooding
                    </div>
                    {severityError && <div className="invalid-feedback">{severityError}</div>}
                  </div>
                </div>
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
