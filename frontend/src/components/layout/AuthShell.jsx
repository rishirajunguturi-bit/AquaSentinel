import SmoothLink from '../ui/SmoothLink.jsx'
import { IconArrowLeft, IconDrop } from '../ui/Icons.jsx'

function AuthShell({ children, backTo = '/', backLabel = 'Back to home', className = '' }) {
  return (
    <div className={`aqs-auth-shell ${className}`.trim()}>
      <section className="aqs-auth-brand" aria-label="AquaSentinel platform branding">
        <div className="aqs-auth-brand-top">
          <span className="aqs-auth-logo-mark">
            <IconDrop size={20} />
          </span>
          <div>
            <div className="fw-bold lh-sm aqs-auth-brand-name" style={{ fontSize: '1.05rem', letterSpacing: '-0.01em' }}>
              AquaSentinel
            </div>
            <div style={{ fontSize: '0.72rem', color: '#67E8F9', opacity: 0.88 }}>
              Water Infrastructure Intelligence
            </div>
          </div>
        </div>

        <div className="aqs-auth-brand-center">
          <div className="aqs-droplet-stage" aria-hidden="true">
            <svg
              className="aqs-center-droplet"
              width="86"
              height="86"
              viewBox="0 0 24 24"
              fill="none"
            >
              <path
                d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"
                fill="rgba(8, 126, 164, 0.28)"
                stroke="#67E8F9"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M8.8 14.2a3.3 3.3 0 0 0 3.2 3.3"
                stroke="rgba(103, 232, 249, 0.6)"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="aqs-auth-kicker">Smart Municipal Water Operations</div>
          <h1 className="aqs-auth-tagline">
            Every drop <span>matters.</span>
          </h1>
          <p className="aqs-auth-brand-copy">
            Live leak reporting, automated visual verification, and rapid field dispatch built to protect municipal water networks.
          </p>
        </div>

        <div className="aqs-auth-brand-footer">
          <span>AquaSentinel Platform</span>
          <span>Secure Unified Access</span>
        </div>
      </section>

      <main className="aqs-auth-form-panel">
        <div className="aqs-auth-card">
          {backTo && (
            <SmoothLink to={backTo} className="aqs-auth-back">
              <IconArrowLeft size={14} />
              <span>{backLabel}</span>
            </SmoothLink>
          )}
          {children}
        </div>
      </main>
    </div>
  )
}

export default AuthShell
