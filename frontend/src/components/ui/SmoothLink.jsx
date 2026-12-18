import { Link, useLocation, useNavigate } from 'react-router-dom'
import { flushSync } from 'react-dom'

export function smoothNavigate(navigate, to) {
  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    document.startViewTransition(() => {
      flushSync(() => {
        navigate(to)
      })
    })
  } else {
    navigate(to)
  }
}

function SmoothLink({ to, onClick, ...props }) {
  const navigate = useNavigate()
  const location = useLocation()

  function handleClick(e) {
    if (onClick) onClick(e)
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      typeof to !== 'string' ||
      location.pathname === to
    ) {
      return
    }
    e.preventDefault()
    smoothNavigate(navigate, to)
  }

  return <Link to={to} onClick={handleClick} {...props} />
}

export default SmoothLink
