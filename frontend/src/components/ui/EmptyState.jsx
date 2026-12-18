function EmptyState({ title, description, action = null }) {
  return (
    <div className="aqua-empty-state text-center p-4">
      <h3 className="h6 fw-semibold mb-1">{title}</h3>
      <p className="text-muted small mb-0">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export default EmptyState
