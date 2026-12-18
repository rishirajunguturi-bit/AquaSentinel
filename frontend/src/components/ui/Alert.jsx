function Alert({ variant = 'info', children, className = '' }) {
  return (
    <div className={`alert alert-${variant} ${className}`.trim()} role="alert">
      {children}
    </div>
  )
}

export default Alert
