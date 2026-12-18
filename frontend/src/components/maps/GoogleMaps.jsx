import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { APIProvider, InfoWindow, Map, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import axiosClient from '../../api/axiosClient.js'
import { useGoogleMapsKey } from '../../hooks/useGoogleMapsKey.js'
import { formatEnum, formatIssueId } from '../../utils/formatters.js'

export async function reverseGeocodeLocation(lat, lng) {
  if (window.google?.maps?.importLibrary) {
    try {
      const { Geocoder } = await window.google.maps.importLibrary('geocoding')
      const geocoder = new Geocoder()
      const response = await geocoder.geocode({ location: { lat, lng } })
      const results = response?.results || []
      if (results.length > 0) {
        const comp = results[0].address_components?.find((c) =>
          c.types?.some(
            (t) =>
              t === 'point_of_interest' ||
              t === 'sublocality_level_1' ||
              t === 'sublocality' ||
              t === 'neighborhood'
          )
        )
        return {
          address: results[0].formatted_address || '',
          landmark: comp?.long_name || ''
        }
      }
    } catch {
      // Fall back to backend reverse adapter below
    }
  }

  try {
    const res = await axiosClient.get('/api/geo/reverse', { params: { lat, lng } })
    return {
      address: res.data?.address || '',
      landmark: res.data?.landmark || ''
    }
  } catch {
    return null
  }
}

function PlacesSearchInner({
  id = 'address-search',
  label = 'Address (search or type manually)',
  placeholder = 'Search area or street in India (e.g. Kanuru)...',
  address,
  onAddressChange,
  onPlaceSelect,
  required = true
}) {
  const places = useMapsLibrary('places')
  const [suggestions, setSuggestions] = useState([])
  const [placesUnavailable, setPlacesUnavailable] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const shouldSearchRef = useRef(false)

  useEffect(() => {
    if (!shouldSearchRef.current) return
    const trimmed = (address || '').trim()
    if (!places?.AutocompleteSuggestion || trimmed.length < 2) {
      setSuggestions([])
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { suggestions: results } =
          await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            includedRegionCodes: ['in']
          })
        if (!cancelled) {
          setSuggestions(results || [])
          setPlacesUnavailable(false)
          setShowDropdown(true)
        }
      } catch {
        if (!cancelled) {
          setSuggestions([])
          setPlacesUnavailable(true)
        }
      }
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [address, places])

  async function handleSelect(suggestion) {
    shouldSearchRef.current = false
    setSuggestions([])
    setShowDropdown(false)
    try {
      const place = suggestion.placePrediction.toPlace()
      await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] })
      const formatted = place.formattedAddress || place.displayName || address
      if (place.location) {
        onPlaceSelect?.(
          formatted,
          place.location.lat(),
          place.location.lng(),
          place.displayName || ''
        )
      } else {
        onAddressChange(formatted)
      }
    } catch {
      setPlacesUnavailable(true)
    }
  }

  return (
    <div className="mb-3 position-relative">
      <label htmlFor={id} className="form-label fw-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        className="form-control aqua-input"
        placeholder={placeholder}
        value={address}
        onChange={(e) => {
          shouldSearchRef.current = true
          setShowDropdown(true)
          onAddressChange(e.target.value)
        }}
        onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
        autoComplete="off"
        required={required}
      />
      {placesUnavailable && (
        <div className="form-text text-warning">
          Address suggestions unavailable; please type the address manually.
        </div>
      )}
      {showDropdown && suggestions.length > 0 && (
        <div className="list-group position-absolute w-100 shadow-sm" style={{ zIndex: 1050 }}>
          {suggestions.map((s, idx) => (
            <button
              key={s.placePrediction?.placeId || idx}
              type="button"
              className="list-group-item list-group-item-action small text-start"
              onMouseDown={(e) => {
                e.preventDefault()
                handleSelect(s)
              }}
            >
              {s.placePrediction?.text?.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function GooglePlacesAddressField(props) {
  const mapsKey = useGoogleMapsKey()
  const [authFailed, setAuthFailed] = useState(false)

  useEffect(() => {
    const prev = window.gm_authFailure
    window.gm_authFailure = () => {
      setAuthFailed(true)
      if (typeof prev === 'function') prev()
    }
    return () => {
      window.gm_authFailure = prev
    }
  }, [])

  if (!mapsKey || authFailed) {
    return (
      <div className="mb-3">
        <label htmlFor={props.id || 'address-search'} className="form-label fw-medium">
          {props.label || 'Address'}
        </label>
        <input
          id={props.id || 'address-search'}
          type="text"
          className="form-control aqua-input"
          placeholder={props.placeholder || 'Enter area or street address'}
          value={props.address}
          onChange={(e) => props.onAddressChange(e.target.value)}
          required={props.required !== false}
        />
      </div>
    )
  }

  return (
    <APIProvider apiKey={mapsKey} libraries={['places', 'geocoding']} onError={() => setAuthFailed(true)}>
      <PlacesSearchInner {...props} />
    </APIProvider>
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
  }, [map, center?.lat, center?.lng, zoom])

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
        strokeColor: '#0875A5',
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
        fillColor: '#0875A5',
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
  }, [map, center?.lat, center?.lng, accuracy])

  return null
}

export function GoogleInteractiveLocationMap({
  latitude,
  longitude,
  zoom = 13,
  accuracy = null,
  height = '280px',
  onPositionChange
}) {
  const center = useMemo(() => {
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (latitude === '' || longitude === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { lat: 12.9716, lng: 77.5946 }
    }
    return { lat, lng }
  }, [latitude, longitude])

  return (
    <div style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }} className="border">
      <Map
        defaultCenter={center}
        defaultZoom={zoom}
        onClick={(ev) => {
          if (ev.detail?.latLng) {
            onPositionChange?.(ev.detail.latLng.lat, ev.detail.latLng.lng)
          }
        }}
      >
        <MapController center={center} zoom={zoom} accuracy={accuracy} />
        <Marker
          position={center}
          draggable
          onDragEnd={(ev) => {
            if (ev.latLng) {
              onPositionChange?.(ev.latLng.lat(), ev.latLng.lng())
            }
          }}
        />
      </Map>
    </div>
  )
}

export function GoogleReadOnlyIssueMap({ latitude, longitude, zoom = 15, height = '240px' }) {
  const mapsKey = useGoogleMapsKey()
  const [mapFailed, setMapFailed] = useState(false)

  useEffect(() => {
    const prev = window.gm_authFailure
    window.gm_authFailure = () => {
      setMapFailed(true)
      if (typeof prev === 'function') prev()
    }
    return () => {
      window.gm_authFailure = prev
    }
  }, [])

  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return null
  }
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  if (!mapsKey || mapFailed) {
    return (
      <div className="p-3 rounded border bg-light small text-aqs-secondary">
        Map pin: {lat}, {lng} (configure a valid Google Maps key in backend application.properties)
      </div>
    )
  }

  return (
    <div style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }} className="border">
      <APIProvider apiKey={mapsKey} onError={() => setMapFailed(true)}>
        <Map defaultCenter={{ lat, lng }} defaultZoom={zoom}>
          <Marker position={{ lat, lng }} />
        </Map>
      </APIProvider>
    </div>
  )
}

export function GoogleMultiIssueMap({ issues = [], height = '340px' }) {
  const mapsKey = useGoogleMapsKey()
  const [mapFailed, setMapFailed] = useState(false)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    const prev = window.gm_authFailure
    window.gm_authFailure = () => {
      setMapFailed(true)
      if (typeof prev === 'function') prev()
    }
    return () => {
      window.gm_authFailure = prev
    }
  }, [])

  const mappable = useMemo(
    () =>
      (issues || []).filter(
        (i) =>
          i.latitude !== null &&
          i.latitude !== undefined &&
          i.longitude !== null &&
          i.longitude !== undefined &&
          Number.isFinite(Number(i.latitude)) &&
          Number.isFinite(Number(i.longitude))
      ),
    [issues]
  )

  const defaultCenter =
    mappable.length > 0
      ? { lat: Number(mappable[0].latitude), lng: Number(mappable[0].longitude) }
      : { lat: 16.4896, lng: 80.6932 }

  if (!mapsKey || mapFailed) {
    return (
      <div className="p-4 rounded border bg-light small text-aqs-secondary">
        Google Map unavailable ({mappable.length} pins recorded). Set your Google Maps API key in backend application.properties.
      </div>
    )
  }

  return (
    <div style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }} className="border">
      <APIProvider apiKey={mapsKey} onError={() => setMapFailed(true)}>
        <Map defaultCenter={defaultCenter} defaultZoom={12}>
          {mappable.map((issue) => (
            <Marker
              key={issue.id}
              position={{ lat: Number(issue.latitude), lng: Number(issue.longitude) }}
              onClick={() => setSelected(issue)}
            />
          ))}
          {selected && (
            <InfoWindow
              position={{ lat: Number(selected.latitude), lng: Number(selected.longitude) }}
              onCloseClick={() => setSelected(null)}
            >
              <div className="small">
                <div className="fw-bold">
                  {formatIssueId(selected.id)} — {formatEnum(selected.category)}
                </div>
                <div className="text-muted">{selected.address}</div>
                <div className="mt-1">
                  Status: <strong>{formatEnum(selected.status)}</strong>
                </div>
                <Link to={`/coordinator/issues/${selected.id}`} className="d-inline-block mt-1">
                  Inspect issue &rarr;
                </Link>
              </div>
            </InfoWindow>
          )}
        </Map>
      </APIProvider>
    </div>
  )
}

export { PlacesSearchInner }
