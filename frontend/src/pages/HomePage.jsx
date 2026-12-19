import SmoothLink from '../components/ui/SmoothLink.jsx'
import PageContainer from '../components/layout/PageContainer.jsx'
import teamHero from '../assets/team-hero.png'

function HomePage() {
  return (
    <PageContainer fullBleed>
      <section className="aqs-hero-ref">
        <div className="aqs-hero-grid-overlay" />

        <div className="aqs-hero-droplet" style={{ left: '14%', bottom: '18%', animationDelay: '0s' }} />
        <div className="aqs-hero-droplet" style={{ left: '34%', bottom: '12%', animationDelay: '2.5s' }} />
        <div className="aqs-hero-droplet" style={{ left: '56%', bottom: '20%', animationDelay: '5s' }} />

        <div className="container position-relative pt-5 pb-0 pb-lg-0" style={{ zIndex: 2 }}>
          <div className="row align-items-center g-4 g-lg-5">
            <div className="col-lg-6 pb-lg-5">
              <h1 className="display-4 fw-bold mb-3" style={{ lineHeight: 1.08, letterSpacing: '-0.02em' }}>
                Protect Every Drop.
                <br />
                <span style={{ color: '#20c997' }}>Respond Faster.</span>
              </h1>

              <p className="mb-4" style={{ color: 'rgba(255,255,255,0.82)', fontSize: '1.02rem', maxWidth: '520px' }}>
                Real-time water loss reporting, smart leak triage, and rapid field dispatch — empowering
                communities and coordinators to safeguard critical water infrastructure.
              </p>

              <div className="row g-2 g-sm-3 mb-4" style={{ maxWidth: '520px' }}>
                <div className="col-4">
                  <div className="aqs-hero-stat">
                    <div className="fs-4 fw-bold">99.4%</div>
                    <div className="small" style={{ color: 'rgba(255,255,255,0.72)' }}>
                      Uptime
                    </div>
                  </div>
                </div>
                <div className="col-4">
                  <div className="aqs-hero-stat">
                    <div className="fs-4 fw-bold">&lt; 12m</div>
                    <div className="small" style={{ color: 'rgba(255,255,255,0.72)' }}>
                      Avg Response
                    </div>
                  </div>
                </div>
                <div className="col-4">
                  <div className="aqs-hero-stat">
                    <div className="fs-4 fw-bold">24/7</div>
                    <div className="small" style={{ color: 'rgba(255,255,255,0.72)' }}>
                      Dispatch
                    </div>
                  </div>
                </div>
              </div>

              <div className="d-flex flex-wrap gap-2">
                <SmoothLink to="/login" className="btn aqs-hero-cta-primary">
                  Citizen &amp; Technician Login
                </SmoothLink>
                <SmoothLink to="/register" className="btn aqs-hero-cta-glass">
                  Create Account
                </SmoothLink>
                <SmoothLink to="/coordinator" className="btn aqs-hero-cta-glass">
                  Coordinator Console
                </SmoothLink>
              </div>
            </div>

            <div className="col-lg-6 text-center align-self-end">
              <img
                src={teamHero}
                alt="Citizen reporter, water utility coordinator, and field technician"
                className="img-fluid aqs-hero-portrait"
              />
            </div>
          </div>
        </div>

        <div className="aqs-hero-waves">
          <svg
            className="aqs-hero-wave"
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
          >
            <path
              d="M0,48 C150,96 350,0 600,48 C850,96 1050,0 1200,48 L1200,120 L0,120 Z"
              fill="rgba(255, 255, 255, 0.08)"
            />
          </svg>
          <svg
            className="aqs-hero-wave aqs-hero-wave-fast"
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
          >
            <path
              d="M0,64 C200,16 400,104 600,64 C800,24 1000,104 1200,64 L1200,120 L0,120 Z"
              fill="rgba(20, 184, 166, 0.14)"
            />
          </svg>
        </div>
      </section>
    </PageContainer>
  )
}

export default HomePage
