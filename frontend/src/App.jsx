import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Lenis from 'lenis'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import CoordinatorLoginPage from './pages/CoordinatorLoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ReportIssuePage from './pages/ReportIssuePage.jsx'
import MyReportsPage from './pages/MyReportsPage.jsx'
import IssueDetailPage from './pages/IssueDetailPage.jsx'
import CoordinatorIssueDetailPage from './pages/CoordinatorIssueDetailPage.jsx'
import PendingVerificationsPage from './pages/PendingVerificationsPage.jsx'
import TechnicianWorkOrderDetailPage from './pages/TechnicianWorkOrderDetailPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import AdminManagementPage from './pages/AdminManagementPage.jsx'
import CoordinatorInvitePage from './pages/CoordinatorInvitePage.jsx'
import {
  ReporterDashboard,
  CoordinatorDashboard,
  TechnicianDashboard
} from './pages/DashboardPages.jsx'
import {
  AnalyticsMapPage,
  DuplicateDetectionPage,
  TechnicianDispatchPage
} from './pages/CoordinatorConsolePages.jsx'

function App() {
  useEffect(() => {
    const lenis = new Lenis()
    let rafId
    function raf(time) {
      lenis.raf(time)
      rafId = requestAnimationFrame(raf)
    }
    rafId = requestAnimationFrame(raf)
    return () => {
      cancelAnimationFrame(rafId)
      lenis.destroy()
    }
  }, [])

  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/coordinator/login" element={<CoordinatorLoginPage />} />
        <Route path="/coordinator/invite" element={<CoordinatorInvitePage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/reporter"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']} requireProfileComplete>
              <ReporterDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reporter/report"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']} requireProfileComplete>
              <ReportIssuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reporter/reports"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']} requireProfileComplete>
              <MyReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reporter/issues/:id"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']} requireProfileComplete>
              <IssueDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <CoordinatorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/verifications"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <PendingVerificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/duplicates"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <DuplicateDetectionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/dispatch"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <TechnicianDispatchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/analytics"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <AnalyticsMapPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/issues/:id"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requireProfileComplete>
              <CoordinatorIssueDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/coordinator/admin"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']} requirePrimaryCoordinator requireProfileComplete>
              <AdminManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/technician"
          element={
            <ProtectedRoute allowedRoles={['TECHNICIAN']} requireProfileComplete>
              <TechnicianDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute allowedRoles={['REPORTER', 'COORDINATOR', 'TECHNICIAN']}>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['REPORTER', 'COORDINATOR', 'TECHNICIAN']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/technician/work-orders/:id"
          element={
            <ProtectedRoute allowedRoles={['TECHNICIAN']} requireProfileComplete>
              <TechnicianWorkOrderDetailPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </AuthProvider>
  )
}

export default App
