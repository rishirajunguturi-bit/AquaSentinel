import { useRef } from 'react'
import { IconClock } from './Icons.jsx'

function toLocalDateTimeValue(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function DateTimePickerField({
  id,
  label,
  value,
  onChange,
  presets = [],
  helper = null,
  required = true,
  className = 'mb-3'
}) {
  const inputRef = useRef(null)

  function openPicker() {
    if (typeof inputRef.current?.showPicker === 'function') {
      inputRef.current.showPicker()
    } else {
      inputRef.current?.focus()
    }
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="form-label fw-medium">
        {label}
      </label>
      <div className="input-group">
        <button
          type="button"
          className="btn btn-outline-secondary d-inline-flex align-items-center justify-content-center"
          style={{ color: '#0875A5', borderColor: '#DCE3E9', backgroundColor: '#F8FBFD' }}
          title={`Pick ${label.toLowerCase()}`}
          aria-label={`Open ${label.toLowerCase()} picker`}
          onClick={openPicker}
        >
          <IconClock size={16} />
        </button>
        <input
          id={id}
          ref={inputRef}
          type="datetime-local"
          className="form-control aqua-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      </div>
      {presets.length > 0 && (
        <div className="d-flex gap-2 flex-wrap mt-2">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="btn btn-outline-primary btn-sm"
              onClick={() => onChange(toLocalDateTimeValue(new Date(Date.now() + preset.offsetMinutes * 60000)))}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
      {helper && <div className="form-text">{helper}</div>}
    </div>
  )
}

export default DateTimePickerField
