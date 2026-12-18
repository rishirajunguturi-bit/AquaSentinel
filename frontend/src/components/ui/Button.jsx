function Button({
  children,
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}) {
  const variantClass =
    variant === 'primary'
      ? 'btn-aqua'
      : variant === 'outline'
        ? 'btn-aqua-outline'
        : `btn-${variant}`

  return (
    <button type={type} className={`btn ${variantClass} ${className}`.trim()} {...props}>
      {children}
    </button>
  )
}

export default Button
