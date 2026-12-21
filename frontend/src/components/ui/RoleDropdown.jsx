import { useEffect, useRef, useState } from 'react'
import { IconMapPin, IconWrench } from './Icons.jsx'

const DEFAULT_ROLE_OPTIONS = [
  {
    value: 'REPORTER',
    label: 'Reporter',
    hint: 'Submit leak reports & track repair progress',
    icon: <IconMapPin size={16} />
  },
  {
    value: 'TECHNICIAN',
    label: 'Technician',
    hint: 'Inspect assigned sites & resolve work orders',
    icon: <IconWrench size={16} />
  }
]

function RoleDropdown({ id = 'auth-role', label = 'Role', value, onChange, options = DEFAULT_ROLE_OPTIONS }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const selected = options.find((opt) => opt.value === value) || options[0]

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  return (
    <div className="aqs-role-select" ref={containerRef}>
      <label htmlFor={id} className="aqs-auth-label">
        {label}
      </label>
      <button
        id={id}
        type="button"
        className={`aqs-role-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="d-flex align-items-center gap-2">
          <span className="aqs-role-icon">{selected.icon}</span>
          <span className="fw-semibold" style={{ color: '#092D40' }}>
            {selected.label}
          </span>
        </span>
        <svg
          className={`aqs-role-chevron ${open ? 'is-open' : ''}`}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="aqs-role-menu" role="listbox" aria-labelledby={id} data-lenis-prevent>
          {options.map((opt) => {
            const active = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`aqs-role-option ${active ? 'active' : ''}`}
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
              >
                <span className="aqs-role-icon">{opt.icon}</span>
                <span className="flex-grow-1 text-start">
                  <span className="d-block fw-semibold" style={{ fontSize: '0.88rem', color: '#092D40' }}>
                    {opt.label}
                  </span>
                  <span className="d-block" style={{ fontSize: '0.74rem', color: '#5B6E82' }}>
                    {opt.hint}
                  </span>
                </span>
                {active && (
                  <span className="aqs-role-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default RoleDropdown
