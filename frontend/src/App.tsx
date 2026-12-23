import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Analytics } from '@vercel/analytics/react';
import { Clock, AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout } from './components/layout/AppLayout';
import { FitFlowLogo } from './components/brand/FitFlowLogo';
import { Spinner } from './components/ui/Spinner';
import { StatusBadge } from './components/ui/Badge';
import { LandingPage } from './pages/public/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterOwnerPage } from './pages/auth/RegisterOwnerPage';
import { SuperAdminPage } from './pages/admin/SuperAdminPage';
import { OverviewPage } from './pages/owner/OverviewPage';
import { MembersPage } from './pages/owner/MembersPage';
import { MemberProfilePage } from './pages/owner/MemberProfilePage';
import { PlansPage } from './pages/owner/PlansPage';
import { PaymentsPage } from './pages/owner/PaymentsPage';
import { PendingVerificationPage } from './pages/owner/PendingVerificationPage';
import { ReportsPage } from './pages/owner/ReportsPage';
import { SettingsPage } from './pages/owner/SettingsPage';
import { AccessControlPage } from './pages/owner/AccessControlPage';
import { AccessTerminalPage } from './pages/owner/AccessTerminalPage';
import { PublicRegisterPage } from './pages/public/PublicRegisterPage';
import { MemberPaymentPage } from './pages/public/MemberPaymentPage';
import { MemberAccessPage } from './pages/public/MemberAccessPage';

function GymActivationGate() {
  const { gym, refreshProfile, signOut } = useAuth();
  const isSuspended = gym?.status === 'suspended';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2] p-4">
      <div className="card w-full max-w-md p-6 text-center sm:p-8">
        <div className="mb-5 flex justify-center">
          <FitFlowLogo variant="wordmark" size="md" />
        </div>

        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            isSuspended ? 'bg-red-100 text-[#DC2626]' : 'bg-amber-100 text-[#D97706]'
          }`}
        >
          {isSuspended ? <AlertTriangle className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
        </div>

        <h1 className="mt-4 font-display text-xl font-bold text-[#17251D]">
          {isSuspended ? 'Gym Account Suspended' : 'Awaiting Super Admin Activation'}
        </h1>

        <div className="mt-2.5 flex justify-center">
          <StatusBadge status={gym?.status || 'pending_approval'} />
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#68756B]">
          {isSuspended
            ? gym?.suspended_reason ||
              'Your gym account has been suspended by the platform administrator.'
            : `Your gym (${gym?.name}) is registered, but dashboard access and member QR registration remain locked until the platform Super Admin verifies and activates your account.`}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => void refreshProfile()} className="btn-secondary">
            <RefreshCw className="h-4 w-4" /> Check Status
          </button>
          <button type="button" onClick={() => void signOut()} className="btn-primary">
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, gym, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2]">
        <Spinner label="Checking session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role === 'super_admin') {
    return <Navigate to="/super-admin" replace />;
  }
  if (!gym || gym.status !== 'active' || !gym.is_active) {
    return <GymActivationGate />;
  }
  return <AppLayout>{children}</AppLayout>;
}

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2]">
        <Spinner label="Checking Super Admin session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Commercial Landing Page */}
              <Route path="/" element={<LandingPage />} />

              {/* Public Member Flows */}
              <Route path="/join/:slug" element={<PublicRegisterPage />} />
              <Route path="/pay/:token" element={<MemberPaymentPage />} />
              <Route path="/access" element={<MemberAccessPage />} />
              <Route path="/access/:slug" element={<MemberAccessPage />} />

              {/* Full-Screen Device-Authenticated Reception Scanner */}
              <Route path="/access-terminal" element={<AccessTerminalPage />} />

              {/* Owner & Super Admin Auth */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterOwnerPage />} />

              {/* Platform Super Admin */}
              <Route
                path="/super-admin"
                element={
                  <SuperAdminRoute>
                    <SuperAdminPage />
                  </SuperAdminRoute>
                }
              />

              {/* Protected Owner Dashboard */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <OverviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/members"
                element={
                  <ProtectedRoute>
                    <MembersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/members/:id"
                element={
                  <ProtectedRoute>
                    <MemberProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/plans"
                element={
                  <ProtectedRoute>
                    <PlansPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payments"
                element={
                  <ProtectedRoute>
                    <PaymentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pending-verification"
                element={
                  <ProtectedRoute>
                    <PendingVerificationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/access-control"
                element={
                  <ProtectedRoute>
                    <AccessControlPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
      <Analytics />
    </MotionConfig>
  );
}

export default App;
