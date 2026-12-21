import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { IconAlertTriangle, IconCheckCircle, IconShield } from '../components/ui/Icons.jsx'

const ConfirmContext = createContext(null)

export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null)
  const [inputValue, setInputValue] = useState('')
  const resolverRef = useRef(null)
  const inputRef = useRef(null)

  const closeWith = useCallback((result) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setDialog(null)
    setInputValue('')
    if (resolve) resolve(result)
  }, [])

  const confirm = useCallback((options) => {
    const normalized =
      typeof options === 'string'
        ? { title: 'Confirm Action', message: options }
        : options || {}

    return new Promise((resolve) => {
      resolverRef.current = resolve
      setInputValue(normalized.defaultValue ?? '')
      setDialog({
        title: normalized.title || 'Confirm Action',
        message: normalized.message || '',
        confirmText: normalized.confirmText || 'Confirm',
        cancelText: normalized.cancelText || 'Cancel',
        variant: normalized.variant || 'primary', // 'primary' | 'danger' | 'warning'
        showInput: Boolean(normalized.showInput),
        inputLabel: normalized.inputLabel || '',
        inputPlaceholder: normalized.inputPlaceholder || '',
        requireInput: Boolean(normalized.requireInput)
      })
    })
  }, [])

  useEffect(() => {
    if (!dialog) return
    if (dialog.showInput) {
      const timer = setTimeout(() => inputRef.current?.focus(), 30)
      return () => clearTimeout(timer)
    }
  }, [dialog])

  useEffect(() => {
    if (!dialog) return
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        closeWith(dialog.showInput ? null : false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog, closeWith])

  function handleSubmit(e) {
    e.preventDefault()
    if (!dialog) return
    if (dialog.showInput) {
      if (dialog.requireInput && !inputValue.trim()) return
      closeWith(inputValue)
    } else {
      closeWith(true)
    }
  }

  const isDanger = dialog?.variant === 'danger'
  const isWarning = dialog?.variant === 'warning'

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && (
        <div
          className="aqs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aqs-confirm-title"
          data-lenis-prevent
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeWith(dialog.showInput ? null : false)
            }
          }}
        >
          <form className="aqs-modal-card" onSubmit={handleSubmit}>
            <div className="d-flex align-items-start gap-3">
              <div
                className={`aqs-modal-icon ${
                  isDanger ? 'is-danger' : isWarning ? 'is-warning' : 'is-primary'
                }`}
              >
                {isDanger || isWarning ? (
                  <IconAlertTriangle size={20} />
                ) : dialog.title.toLowerCase().includes('approve') ? (
                  <IconCheckCircle size={20} />
                ) : (
                  <IconShield size={20} />
                )}
              </div>
              <div className="flex-grow-1 min-w-0">
                <h2 id="aqs-confirm-title" className="h6 fw-bold mb-1" style={{ color: '#092D40' }}>
                  {dialog.title}
                </h2>
                <p className="small text-aqs-secondary mb-0">{dialog.message}</p>
              </div>
            </div>

            {dialog.showInput && (
              <div className="mt-3">
                {dialog.inputLabel && (
                  <label className="form-label small fw-semibold mb-1">{dialog.inputLabel}</label>
                )}
                <input
                  ref={inputRef}
                  type="text"
                  className="form-control aqua-input"
                  placeholder={dialog.inputPlaceholder}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  required={dialog.requireInput}
                />
              </div>
            )}

            <div className="d-flex justify-content-end gap-2 mt-4">
              <button
                type="button"
                className="btn btn-aqs-outline btn-sm px-3"
                onClick={() => closeWith(dialog.showInput ? null : false)}
              >
                {dialog.cancelText}
              </button>
              <button
                type="submit"
                autoFocus={!dialog.showInput}
                className={`btn btn-sm px-3 ${
                  isDanger ? 'btn-danger' : 'btn-aqs-primary'
                }`}
              >
                {dialog.confirmText}
              </button>
            </div>
          </form>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) {
    throw new Error('useConfirm must be used inside ConfirmProvider')
  }
  return ctx
}
