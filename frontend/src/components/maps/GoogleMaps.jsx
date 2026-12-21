import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import axiosClient from '../../api/axiosClient.js'
import { formatEnum, formatIssueId } from '../../utils/formatters.js'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow
})

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

function addOsmTiles(map) {
  L.tileLayer(OSM_TILE_URL, {
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19
  }).addTo(map)
}

export async function reverseGeocodeLocation(lat, lng) {
  try {
    const res = await axiosClient.get('/api/geo/reverse', { params: { lat, lng } })
    if (res.data?.address) {
      return {
        address: res.data.address,
        landmark: res.data?.landmark || ''
      }
    }
  } catch {
    // Fall back to OpenStreetMap Nominatim below
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&addressdetails=1`
    const resp = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!resp.ok) return null
    const data = await resp.json()
    const addr = data?.address || {}
    const landmark =
      addr.amenity || addr.suburb || addr.neighbourhood || addr.village || addr.town || ''
    return {
      address: data?.display_name || '',
      landmark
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
  const [suggestions, setSuggestions] = useState([])
  const [searchUnavailable, setSearchUnavailable] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const shouldSearchRef = useRef(false)

  useEffect(() => {
    if (!shouldSearchRef.current) return
    const trimmed = (address || '').trim()
    if (trimmed.length < 3) {
      setSuggestions([])
      return
    }
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=5&q=${encodeURIComponent(
          trimmed
        )}`
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        })
        if (!resp.ok) throw new Error('Search failed')
        const results = await resp.json()
        if (!cancelled) {
          setSuggestions(Array.isArray(results) ? results : [])
          setSearchUnavailable(false)
          setShowDropdown(true)
        }
      } catch (err) {
        if (!cancelled && err.name !== 'AbortError') {
          setSuggestions([])
          setSearchUnavailable(true)
        }
      }
    }, 350)

    return () => {
      cancelled = true
      controller.abort()
      clearTimeout(timer)
    }
  }, [address])

  function handleSelect(item) {
    shouldSearchRef.current = false
    setSuggestions([])
    setShowDropdown(false)
    const lat = Number(item.lat)
    const lng = Number(item.lon)
    const formatted = item.display_name || address
    const landmark = item.name || item.address?.suburb || item.address?.neighbourhood || ''
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      onPlaceSelect?.(formatted, lat, lng, landmark)
    } else {
      onAddressChange(formatted)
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
      {searchUnavailable && (
        <div className="form-text text-warning">
          Address suggestions unavailable; please type the address manually.
        </div>
      )}
      {showDropdown && suggestions.length > 0 && (
        <div className="list-group position-absolute w-100 shadow-sm" style={{ zIndex: 1050 }}>
          {suggestions.map((s) => (
            <button
              key={s.place_id}
              type="button"
              className="list-group-item list-group-item-action small text-start"
              onMouseDown={(e) => {
                e.preventDefault()
                handleSelect(s)
              }}
            >
              {s.display_name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function GooglePlacesAddressField(props) {
  return <PlacesSearchInner {...props} />
}

export function GoogleInteractiveLocationMap({
  latitude,
  longitude,
  zoom = 13,
  accuracy = null,
  height = '280px',
  onPositionChange
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const circleRef = useRef(null)
  const prevZoomRef = useRef(zoom)
  const onPositionChangeRef = useRef(onPositionChange)
  onPositionChangeRef.current = onPositionChange

  const center = useMemo(() => {
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (latitude === '' || longitude === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { lat: 12.9716, lng: 77.5946 }
    }
    return { lat, lng }
  }, [latitude, longitude])

  useEffect(() => {
    if (!containerRef.current) return

    const map = L.map(containerRef.current).setView([center.lat, center.lng], zoom)
    addOsmTiles(map)

    const marker = L.marker([center.lat, center.lng], { draggable: true }).addTo(map)
    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      onPositionChangeRef.current?.(pos.lat, pos.lng)
    })

    map.on('click', (ev) => {
      if (ev?.latlng) {
        marker.setLatLng(ev.latlng)
        onPositionChangeRef.current?.(ev.latlng.lat, ev.latlng.lng)
      }
    })

    mapRef.current = map
    markerRef.current = marker

    return () => {
      if (circleRef.current) {
        circleRef.current.remove()
        circleRef.current = null
      }
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const zoomChanged = prevZoomRef.current !== zoom
    prevZoomRef.current = zoom
    const targetZoom = zoomChanged && zoom ? zoom : map.getZoom()

    map.setView([center.lat, center.lng], targetZoom)
    if (markerRef.current) {
      markerRef.current.setLatLng([center.lat, center.lng])
    }

    if (circleRef.current) {
      circleRef.current.remove()
      circleRef.current = null
    }
    if (accuracy) {
      circleRef.current = L.circle([center.lat, center.lng], {
        radius: accuracy,
        color: '#0875A5',
        opacity: 0.7,
        weight: 1.5,
        fillColor: '#0875A5',
        fillOpacity: 0.15
      }).addTo(map)
    }
  }, [center.lat, center.lng, zoom, accuracy])

  return (
    <div
      ref={containerRef}
      style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }}
      className="border"
    />
  )
}

export function GoogleReadOnlyIssueMap({ latitude, longitude, zoom = 15, height = '240px' }) {
  const containerRef = useRef(null)

  const lat = Number(latitude)
  const lng = Number(longitude)
  const valid =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)

  useEffect(() => {
    if (!valid || !containerRef.current) return

    const map = L.map(containerRef.current).setView([lat, lng], zoom)
    addOsmTiles(map)
    L.marker([lat, lng]).addTo(map)

    return () => {
      map.remove()
    }
  }, [valid, lat, lng, zoom])

  if (!valid) return null

  return (
    <div
      ref={containerRef}
      style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }}
      className="border"
    />
  )
}

export function GoogleMultiIssueMap({ issues = [], height = '340px' }) {
  const containerRef = useRef(null)
  const [selected, setSelected] = useState(null)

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

  useEffect(() => {
    if (!containerRef.current) return

    const map = L.map(containerRef.current).setView([defaultCenter.lat, defaultCenter.lng], 12)
    addOsmTiles(map)

    map.on('click', () => setSelected(null))

    const bounds = []
    mappable.forEach((issue) => {
      const lat = Number(issue.latitude)
      const lng = Number(issue.longitude)
      bounds.push([lat, lng])
      const marker = L.marker([lat, lng], {
        title: `${formatIssueId(issue.id)} — ${formatEnum(issue.category)}`
      }).addTo(map)
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev)
        setSelected(issue)
      })
    })

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 })
    }

    return () => {
      map.remove()
    }
  }, [mappable, defaultCenter.lat, defaultCenter.lng])

  return (
    <div className="position-relative" style={{ height, borderRadius: '0.5rem', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ height: '100%', width: '100%' }} className="border" />
      {selected && (
        <div
          className="card shadow-sm position-absolute"
          style={{ bottom: '12px', left: '12px', maxWidth: '300px', zIndex: 500 }}
        >
          <div className="card-body p-2 small">
            <div className="d-flex justify-content-between align-items-start gap-2">
              <div className="fw-bold">
                {formatIssueId(selected.id)} — {formatEnum(selected.category)}
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                style={{ fontSize: '0.65rem' }}
                onClick={() => setSelected(null)}
              />
            </div>
            <div className="text-muted">{selected.address}</div>
            <div className="mt-1">
              Status: <strong>{formatEnum(selected.status)}</strong>
            </div>
            <Link to={`/coordinator/issues/${selected.id}`} className="d-inline-block mt-1">
              Inspect issue &rarr;
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

export { PlacesSearchInner }
