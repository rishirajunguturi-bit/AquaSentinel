import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import axiosClient from '../../api/axiosClient.js'
import { IconSearch } from './Icons.jsx'

export function ImageLightboxModal({ src, alt = 'Photo preview', title, onClose }) {
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    if (!src) return undefined
    setZoomed(false)

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [src, onClose])

  if (!src) return null

  return createPortal(
    <div
      className="aqs-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title || alt}
      onClick={onClose}
    >
      <div className="aqs-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="aqs-lightbox-header">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <IconSearch size={16} />
            <span className="fw-semibold text-truncate">{title || alt}</span>
          </div>
          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            <button
              type="button"
              className="aqs-lightbox-action"
              onClick={() => setZoomed((z) => !z)}
            >
              {zoomed ? 'Fit Screen' : 'Zoom In'}
            </button>
            <button
              type="button"
              className="aqs-lightbox-close"
              onClick={onClose}
              aria-label="Close image preview"
            >
              Close ×
            </button>
          </div>
        </div>
        <div
          className={`aqs-lightbox-body ${zoomed ? 'is-zoomed' : ''}`}
          onClick={() => setZoomed((z) => !z)}
          title={zoomed ? 'Click to fit to screen' : 'Click to zoom in'}
        >
          <img
            src={src}
            alt={alt}
            className={`aqs-lightbox-img ${zoomed ? 'is-zoomed' : ''}`}
          />
        </div>
      </div>
    </div>,
    document.body
  )
}

function ProtectedPhoto({
  url,
  alt = 'Evidence photo',
  label,
  maxHeight = '220px',
  fullWidth = false,
  className = '',
  showEmpty = false
}) {
  const [src, setSrc] = useState(null)
  const [loading, setLoading] = useState(Boolean(url))
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!url) {
      setSrc(null)
      setLoading(false)
      setFailed(false)
      return undefined
    }

    let active = true
    let objectUrl = null

    async function load() {
      try {
        setLoading(true)
        setFailed(false)
        const res = await axiosClient.get(url, { responseType: 'blob' })
        objectUrl = URL.createObjectURL(res.data)
        if (active) setSrc(objectUrl)
      } catch {
        if (active) setFailed(true)
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  const modalTitle = label || alt || 'Photo Preview'

  if (!url) {
    if (!showEmpty) return null
    return <div className="text-muted small py-4 text-center">No photo uploaded</div>
  }

  if (loading) {
    return <div className="border rounded p-3 bg-light text-muted small">Loading photo...</div>
  }

  if (failed || !src) {
    return <div className="border rounded p-3 bg-light text-danger small">Failed to load photo.</div>
  }

  return (
    <>
      <button
        type="button"
        className={`aqs-photo-trigger ${fullWidth ? 'w-100' : ''} ${className}`.trim()}
        onClick={() => setOpen(true)}
        aria-label={`Open ${modalTitle}`}
        title={`Click to open ${modalTitle}`}
      >
        <img
          src={src}
          alt={alt}
          className="img-fluid rounded border bg-white d-block"
          style={{
            maxHeight,
            width: fullWidth ? '100%' : 'auto',
            objectFit: 'contain'
          }}
        />
        <span className="aqs-photo-zoom-badge">
          <IconSearch size={12} /> View
        </span>
      </button>

      {open && (
        <ImageLightboxModal
          src={src}
          alt={alt}
          title={modalTitle}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

export default ProtectedPhoto
