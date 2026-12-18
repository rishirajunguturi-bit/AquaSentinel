function Card({ children, className = '', bodyClassName = '' }) {
  return (
    <div className={`card aqua-card aqs-card ${className}`.trim()}>
      <div className={`card-body p-4 ${bodyClassName}`.trim()}>{children}</div>
    </div>
  )
}

export default Card
