import { useEffect, useMemo, useRef, useState } from 'react'

const ISSUE_STATUS_META = {
  '': {
    label: 'All statuses',
    shortLabel: 'All statuses',
    hint: 'Show every report regardless of stage',
    tone: 'all',
    group: null
  },
  OPEN: {
    label: 'Open',
    shortLabel: 'Open',
    hint: 'Newly submitted, awaiting triage',
    tone: 'neutral',
    group: 'Intake & Triage'
  },
  TRIAGED: {
    label: 'Triaged',
    shortLabel: 'Triaged',
    hint: 'Reviewed and prioritized for dispatch',
    tone: 'warning',
    group: 'Intake & Triage'
  },
  DUPLICATE: {
    label: 'Duplicate',
    shortLabel: 'Duplicate',
    hint: 'Merged with a nearby matching report',
    tone: 'warning',
    group: 'Intake & Triage'
  },
  ASSIGNED: {
    label: 'Assigned',
    shortLabel: 'Assigned',
    hint: 'Dispatched to a field technician',
    tone: 'success',
    group: 'Field Work'
  },
  ACCEPTED: {
    label: 'Accepted',
    shortLabel: 'Accepted',
    hint: 'Technician acknowledged work order',
    tone: 'primary',
    group: 'Field Work'
  },
  INSPECTING: {
    label: 'Inspecting',
    shortLabel: 'Inspecting',
    hint: 'On-site assessment underway',
    tone: 'primary',
    group: 'Field Work'
  },
  IN_PROGRESS: {
    label: 'In progress',
    shortLabel: 'In progress',
    hint: 'Active repair work in the field',
    tone: 'primary',
    group: 'Field Work'
  },
  PENDING_VERIFICATION: {
    label: 'Pending Coordinator Verification',
    shortLabel: 'Pending verification',
    hint: 'Repair photos submitted for review',
    tone: 'warning',
    group: 'Review & Closure'
  },
  REWORK_REQUIRED: {
    label: 'Rework Required',
    shortLabel: 'Rework required',
    hint: 'Returned for follow-up repair',
    tone: 'critical',
    group: 'Review & Closure'
  },
  RESOLVED: {
    label: 'Resolved',
    shortLabel: 'Resolved',
    hint: 'Verified fixed and closed',
    tone: 'success',
    group: 'Review & Closure'
  },
  REOPENED: {
    label: 'Reopened',
    shortLabel: 'Reopened',
    hint: 'Reported again after resolution',
    tone: 'critical',
    group: 'Review & Closure'
  }
}

const GROUP_ORDER = ['Intake & Triage', 'Field Work', 'Review & Closure']

function normalizeOptions(options, allLabel) {
  return options.map((opt) => {
    if (typeof opt === 'string') {
      const meta = ISSUE_STATUS_META[opt] || {
        label: opt || allLabel,
        shortLabel: opt || allLabel,
        hint: '',
        tone: opt ? 'neutral' : 'all',
        group: null
      }
      return {
        value: opt,
        ...meta,
        label: opt === '' ? allLabel : meta.label,
        shortLabel: opt === '' ? allLabel : meta.shortLabel
      }
    }
    return {
      tone: opt.value ? 'neutral' : 'all',
      shortLabel: opt.label,
      hint: '',
      group: null,
      ...opt
    }
  })
}

function StatusDropdown({
  id,
  value = '',
  onChange,
  options = [
    '',
    'OPEN',
    'TRIAGED',
    'ASSIGNED',
    'IN_PROGRESS',
    'PENDING_VERIFICATION',
    'REWORK_REQUIRED',
    'RESOLVED',
    'REOPENED'
  ],
  allLabel = 'All statuses',
  menuTitle = 'Filter by Status',
  showReset = true,
  align = 'right',
  grouped = true,
  className = '',
  ariaLabel = 'Filter by status',
  compact = false
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const containerRef = useRef(null)
  const menuRef = useRef(null)

  const normalized = useMemo(() => normalizeOptions(options, allLabel), [options, allLabel])

  const selected = useMemo(
    () => normalized.find((opt) => opt.value === value) || normalized[0],
    [normalized, value]
  )

  const hasFilter = value !== '' && value != null
  const showClear = hasFilter && showReset

  const sections = useMemo(() => {
    if (!grouped) {
      return [{ title: null, items: normalized }]
    }
    const allItems = normalized.filter((item) => item.value === '')
    const groupedMap = new Map()
    for (const item of normalized) {
      if (item.value === '') continue
      const key = item.group || 'Other'
      if (!groupedMap.has(key)) groupedMap.set(key, [])
      groupedMap.get(key).push(item)
    }

    const result = []
    if (allItems.length > 0) {
      result.push({ title: null, items: allItems })
    }
    for (const title of GROUP_ORDER) {
      if (groupedMap.has(title)) {
        result.push({ title, items: groupedMap.get(title) })
        groupedMap.delete(title)
      }
    }
    for (const [title, items] of groupedMap.entries()) {
      result.push({ title, items })
    }
    return result
  }, [normalized, grouped])

  const flatItems = useMemo(
    () => sections.flatMap((section) => section.items),
    [sections]
  )

  useEffect(() => {
    if (!open) return
    const idx = flatItems.findIndex((opt) => opt.value === value)
    setActiveIndex(idx >= 0 ? idx : 0)

    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open, flatItems, value])

  function selectOption(val) {
    onChange(val)
    setOpen(false)
  }

  function handleKeyDown(e) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }

    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(flatItems.length - 1)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const current = flatItems[activeIndex]
      if (current) selectOption(current.value)
    }
  }

  let runningIndex = -1

  return (
    <div
      className={`aqs-status-dropdown ${compact ? 'is-compact' : ''} ${className}`.trim()}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      <div className={`aqs-status-trigger-wrap ${open ? 'is-open' : ''} ${hasFilter ? `has-filter tone-${selected.tone}` : ''}`}>
        <button
          id={id}
          type="button"
          className="aqs-status-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className={`aqs-status-dot tone-${selected.tone}`} aria-hidden="true" />
          <span className="aqs-status-trigger-label">{selected.shortLabel}</span>
          {!showClear && (
            <svg
              className={`aqs-status-chevron ${open ? 'is-open' : ''}`}
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          )}
        </button>
        {showClear && (
          <div className="aqs-status-actions">
            <button
              type="button"
              className="aqs-status-clear"
              aria-label="Clear status filter"
              title="Reset to all statuses"
              onClick={(e) => {
                e.stopPropagation()
                selectOption('')
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <button
              type="button"
              className="aqs-status-chevron-btn"
              aria-hidden="true"
              tabIndex={-1}
              onClick={() => setOpen((prev) => !prev)}
            >
              <svg
                className={`aqs-status-chevron ${open ? 'is-open' : ''}`}
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {open && (
        <div
          ref={menuRef}
          className={`aqs-status-menu align-${align}`}
          role="listbox"
          aria-label={ariaLabel}
          data-lenis-prevent
        >
          <div className="aqs-status-menu-header">
            <span>{menuTitle}</span>
            {showClear && (
              <button
                type="button"
                className="aqs-status-reset-link"
                onClick={() => selectOption('')}
              >
                Reset
              </button>
            )}
          </div>

          <div
            className="aqs-status-menu-scroll"
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
          >
            {sections.map((section, sectionIdx) => (
              <div key={section.title || `section-${sectionIdx}`} className="aqs-status-group">
                {section.title && (
                  <div className="aqs-status-group-label">{section.title}</div>
                )}
                {section.items.map((opt) => {
                  runningIndex += 1
                  const itemIndex = runningIndex
                  const isSelected = opt.value === value
                  const isFocused = itemIndex === activeIndex
                  return (
                    <button
                      key={opt.value || '__ALL__'}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`aqs-status-option ${isSelected ? 'is-selected' : ''} ${isFocused ? 'is-focused' : ''}`}
                      onMouseEnter={() => setActiveIndex(itemIndex)}
                      onClick={() => selectOption(opt.value)}
                    >
                      <span className={`aqs-status-option-dot tone-${opt.tone}`} aria-hidden="true" />
                      <span className="aqs-status-option-body">
                        <span className="aqs-status-option-label">{opt.label}</span>
                        {opt.hint && (
                          <span className="aqs-status-option-hint">{opt.hint}</span>
                        )}
                      </span>
                      {isSelected && (
                        <span className={`aqs-status-check tone-${opt.tone}`} aria-hidden="true">
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default StatusDropdown
