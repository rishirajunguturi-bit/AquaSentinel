function Loader({ message = 'Loading...' }) {
  return (
    <div className="d-flex align-items-center gap-2 text-muted py-2" role="status">
      <div className="spinner-border spinner-border-sm text-primary" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}

export default Loader
