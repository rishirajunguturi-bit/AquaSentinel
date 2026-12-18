import Navbar from './Navbar.jsx'

function PageContainer({ children, className = '' }) {
  return (
    <div className="min-vh-100 d-flex flex-column">
      <Navbar />
      <main className={`container py-4 py-md-5 flex-grow-1 ${className}`.trim()}>
        {children}
      </main>
    </div>
  )
}

export default PageContainer
