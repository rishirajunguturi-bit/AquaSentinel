import { useEffect, useRef, useState } from 'react'
import { IconCamera, IconUpload } from './Icons.jsx'
import { ImageLightboxModal } from './ProtectedPhoto.jsx'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png']

function formatBytes(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function PhotoEvidenceField({
  value,
  onChange,
  label = 'Photo Evidence (JPG/PNG, max 5 MB — automatically verified by AquaSentinel ML)',
  className = 'mb-4',
  defaultFacing = 'environment'
}) {
  const fileInputRef = useRef(null)
  const cameraInputRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const [previewUrl, setPreviewUrl] = useState(null)
  const [source, setSource] = useState(null) // 'camera' | 'upload'
  const [localError, setLocalError] = useState(null)

  const [cameraOpen, setCameraOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const [facingMode, setFacingMode] = useState(defaultFacing)
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false)

  useEffect(() => {
    if (!value) {
      setPreviewUrl(null)
      return undefined
    }
    const url = URL.createObjectURL(value)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [value])

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }

  useEffect(() => {
    return () => stopStream()
  }, [])

  function validateAndSelect(file, fileSource) {
    setLocalError(null)
    if (!file) return
    if (!ALLOWED_TYPES.includes(file.type)) {
      setLocalError('Please select a JPG or PNG image.')
      return
    }
    if (file.size > MAX_BYTES) {
      setLocalError('Image must be 5 MB or smaller.')
      return
    }
    setSource(fileSource)
    onChange(file)
  }

  async function startCamera(nextFacing = facingMode) {
    setLocalError(null)
    setCameraError(null)

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      // Fallback for older browsers / non-secure contexts
      cameraInputRef.current?.click()
      return
    }

    stopStream()
    setCameraOpen(true)
    setCameraLoading(true)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextFacing } },
        audio: false
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setFacingMode(nextFacing)

      if (navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const videoInputs = devices.filter((d) => d.kind === 'videoinput')
        setHasMultipleCameras(videoInputs.length > 1)
      }
    } catch (err) {
      stopStream()
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser or choose a file instead.'
          : err?.name === 'NotFoundError'
            ? 'No camera device found. Please use Choose File instead.'
            : 'Unable to access the camera. Please use Choose File instead.'
      setCameraError(msg)
    } finally {
      setCameraLoading(false)
    }
  }

  function closeCamera() {
    stopStream()
    setCameraOpen(false)
    setCameraError(null)
    setCameraLoading(false)
  }

  function handleCapture() {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Could not capture photo. Please try again.')
          return
        }
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
        const file = new File([blob], `leak-photo-${timestamp}.jpg`, { type: 'image/jpeg' })
        closeCamera()
        validateAndSelect(file, 'camera')
      },
      'image/jpeg',
      0.9
    )
  }

  function handleClear() {
    onChange(null)
    setSource(null)
    setLocalError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (cameraInputRef.current) cameraInputRef.current.value = ''
  }

  return (
    <div className={className}>
      {label && <label className="form-label fw-medium">{label}</label>}

      {/* Hidden inputs for file upload & mobile camera fallback */}
      <input
        ref={fileInputRef}
        type="file"
        className="d-none"
        accept="image/jpeg,image/png"
        onChange={(e) => {
          validateAndSelect(e.target.files?.[0] || null, 'upload')
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        className="d-none"
        accept="image/jpeg,image/png"
        capture="environment"
        onChange={(e) => {
          validateAndSelect(e.target.files?.[0] || null, 'camera')
          e.target.value = ''
        }}
      />

      {!cameraOpen && !value && (
        <div className="aqs-photo-picker">
          <button
            type="button"
            className="aqs-photo-action"
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="aqs-photo-action-icon">
              <IconUpload size={16} />
            </span>
            <span className="text-start">
              <span className="d-block fw-semibold">Choose File</span>
              <span className="d-block aqs-photo-action-hint">JPG or PNG, up to 5 MB</span>
            </span>
          </button>
          <button
            type="button"
            className="aqs-photo-action aqs-photo-action-camera"
            onClick={() => startCamera(facingMode)}
          >
            <span className="aqs-photo-action-icon">
              <IconCamera size={16} />
            </span>
            <span className="text-start">
              <span className="d-block fw-semibold">Take Photo</span>
              <span className="d-block aqs-photo-action-hint">Capture live with camera</span>
            </span>
          </button>
        </div>
      )}

      {!cameraOpen && value && previewUrl && (
        <div className="aqs-photo-preview">
          <button
            type="button"
            className="aqs-photo-trigger flex-shrink-0"
            onClick={() => setPreviewOpen(true)}
            aria-label="Open selected photo preview"
            title="Click to inspect full image"
          >
            <img src={previewUrl} alt="Selected leak evidence preview" className="aqs-photo-thumb" />
          </button>
          <div className="flex-grow-1 min-w-0">
            <div className="fw-semibold text-truncate" style={{ fontSize: '0.88rem', color: '#092D40' }}>
              {value.name}
            </div>
            <div className="small text-muted d-flex align-items-center gap-2 flex-wrap">
              <span>{formatBytes(value.size)}</span>
              <span className="aqs-photo-source-tag">
                {source === 'camera' ? 'Camera capture' : 'Uploaded file'}
              </span>
            </div>
            <div className="d-flex flex-wrap gap-2 mt-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                onClick={() => fileInputRef.current?.click()}
              >
                <IconUpload size={13} />
                Replace File
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                onClick={() => startCamera(facingMode)}
              >
                <IconCamera size={13} />
                Retake Photo
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={handleClear}
              >
                Remove
              </button>
            </div>
          </div>
          {previewOpen && (
            <ImageLightboxModal
              src={previewUrl}
              alt="Selected photo preview"
              title={value.name || 'Selected Photo Preview'}
              onClose={() => setPreviewOpen(false)}
            />
          )}
        </div>
      )}

      {cameraOpen && (
        <div className="aqs-camera-panel">
          <div className="aqs-camera-header">
            <span className="d-inline-flex align-items-center gap-2 fw-semibold">
              <IconCamera size={15} />
              Live Camera Capture
            </span>
            <button
              type="button"
              className="aqs-camera-close"
              aria-label="Close camera"
              onClick={closeCamera}
            >
              ×
            </button>
          </div>

          {cameraError ? (
            <div className="p-3 text-center">
              <div className="small text-danger mb-3">{cameraError}</div>
              <div className="d-flex justify-content-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="btn btn-sm btn-aqua"
                  onClick={() => {
                    closeCamera()
                    fileInputRef.current?.click()
                  }}
                >
                  Choose File Instead
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={closeCamera}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="aqs-camera-viewport">
                {cameraLoading && (
                  <div className="aqs-camera-loading">Starting camera...</div>
                )}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aqs-camera-video"
                />
              </div>
              <div className="aqs-camera-controls">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={closeCamera}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-aqua d-inline-flex align-items-center gap-1"
                  disabled={cameraLoading}
                  onClick={handleCapture}
                >
                  <IconCamera size={15} />
                  Capture Photo
                </button>
                {hasMultipleCameras && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    disabled={cameraLoading}
                    onClick={() =>
                      startCamera(facingMode === 'environment' ? 'user' : 'environment')
                    }
                  >
                    Switch Camera
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {localError && <div className="text-danger small mt-1">{localError}</div>}
    </div>
  )
}

export function LiveCameraCapture({
  defaultFacing = 'environment',
  onCapture,
  onCancel,
  onFallbackUpload
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [cameraError, setCameraError] = useState(null)
  const [facingMode, setFacingMode] = useState(defaultFacing)
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false)

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }

  async function startCamera(nextFacing = facingMode) {
    setCameraError(null)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is not available in this browser. Choose a file instead.')
      setLoading(false)
      return
    }
    stopStream()
    setLoading(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextFacing } },
        audio: false
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setFacingMode(nextFacing)
      if (navigator.mediaDevices.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices()
        setHasMultipleCameras(devices.filter((d) => d.kind === 'videoinput').length > 1)
      }
    } catch (err) {
      stopStream()
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or choose a file instead.'
          : err?.name === 'NotFoundError'
            ? 'No camera device found. Please choose a file instead.'
            : 'Unable to access the camera. Please choose a file instead.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    startCamera(defaultFacing)
    return () => stopStream()
  }, [])

  function handleSnap() {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Could not capture photo. Please try again.')
          return
        }
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
        const file = new File([blob], `photo-${timestamp}.jpg`, { type: 'image/jpeg' })
        stopStream()
        onCapture(file)
      },
      'image/jpeg',
      0.9
    )
  }

  return (
    <div className="aqs-camera-panel">
      <div className="aqs-camera-header">
        <span className="d-inline-flex align-items-center gap-2 fw-semibold">
          <IconCamera size={15} />
          Live Camera Capture
        </span>
        <button
          type="button"
          className="aqs-camera-close"
          aria-label="Close camera"
          onClick={() => {
            stopStream()
            onCancel()
          }}
        >
          ×
        </button>
      </div>

      {cameraError ? (
        <div className="p-3 text-center">
          <div className="small text-danger mb-3">{cameraError}</div>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            {onFallbackUpload && (
              <button
                type="button"
                className="btn btn-sm btn-aqua"
                onClick={() => {
                  stopStream()
                  onFallbackUpload()
                }}
              >
                Choose File Instead
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => {
                stopStream()
                onCancel()
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="aqs-camera-viewport">
            {loading && <div className="aqs-camera-loading">Starting camera...</div>}
            <video ref={videoRef} autoPlay playsInline muted className="aqs-camera-video" />
          </div>
          <div className="aqs-camera-controls">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => {
                stopStream()
                onCancel()
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-sm btn-aqua d-inline-flex align-items-center gap-1"
              disabled={loading}
              onClick={handleSnap}
            >
              <IconCamera size={15} />
              Capture Photo
            </button>
            {hasMultipleCameras && (
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                disabled={loading}
                onClick={() => startCamera(facingMode === 'environment' ? 'user' : 'environment')}
              >
                Switch Camera
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default PhotoEvidenceField
