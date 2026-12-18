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
import TechnicianWorkOrderDetailPage from './pages/TechnicianWorkOrderDetailPage.jsx'
import NotificationsPage from './pages/NotificationsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import {
  ReporterDashboard,
  CoordinatorDashboard,
  TechnicianDashboard
} from './pages/DashboardPages.jsx'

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
          path="/reporter/reports"
          element={
            <ProtectedRoute allowedRoles={['REPORTER']}>
              <MyReportsPage />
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
          path="/coordinator/issues/:id"
          element={
            <ProtectedRoute allowedRoles={['COORDINATOR']}>
              <CoordinatorIssueDetailPage />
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
            <ProtectedRoute allowedRoles={['TECHNICIAN']}>
              <TechnicianWorkOrderDetailPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </AuthProvider>
  )
}

export default App
