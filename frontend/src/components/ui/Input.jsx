function Input({ label, id, as = 'input', className = '', children, ...props }) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-')

  return (
    <div className="mb-3">
      {label && (
        <label htmlFor={inputId} className="form-label fw-medium">
          {label}
        </label>
      )}
      {as === 'select' ? (
        <select id={inputId} className={`form-select aqua-input ${className}`.trim()} {...props}>
          {children}
        </select>
      ) : (
        <input id={inputId} className={`form-control aqua-input ${className}`.trim()} {...props} />
      )}
    </div>
  )
}

export default Input
