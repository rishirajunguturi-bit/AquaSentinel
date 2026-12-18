import { Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import CoordinatorLoginPage from './pages/CoordinatorLoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ReportIssuePage from './pages/ReportIssuePage.jsx'
import IssueDetailPage from './pages/IssueDetailPage.jsx'
import {
  ReporterDashboard,
  CoordinatorDashboard,
  TechnicianDashboard
} from './pages/DashboardPages.jsx'

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/coordinator/login" element={<CoordinatorLoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/reporter"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']}>
              <ReporterDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reporter/report"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']}>
              <ReportIssuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reporter/issues/:id"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']}>
              <IssueDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']}>
              <CoordinatorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/technician"
          element={
            <ProtectedRoute allowedRoles={['TECHNICIAN']}>
              <TechnicianDashboard />
            </ProtectedRoute>
          }
        />
      </Routes>
    </AuthProvider>
  )
}

export default App
