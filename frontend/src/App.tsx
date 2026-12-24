import React, { Suspense } from 'react';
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
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SMART_ACCESS_ENABLED } from './lib/features';
import { lazyWithReload } from './lib/lazyWithReload';

const LandingPage = lazyWithReload(() =>
  import('./pages/public/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const LegalPage = lazyWithReload(() =>
  import('./pages/public/LegalPage').then((m) => ({ default: m.LegalPage }))
);
const NotFoundPage = lazyWithReload(() =>
  import('./pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const LoginPage = lazyWithReload(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const ResetPasswordPage = lazyWithReload(() =>
  import('./pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const RegisterOwnerPage = lazyWithReload(() =>
  import('./pages/auth/RegisterOwnerPage').then((m) => ({ default: m.RegisterOwnerPage }))
);
const SuperAdminPage = lazyWithReload(() =>
  import('./pages/admin/SuperAdminPage').then((m) => ({ default: m.SuperAdminPage }))
);
const OverviewPage = lazyWithReload(() =>
  import('./pages/owner/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const MembersPage = lazyWithReload(() =>
  import('./pages/owner/MembersPage').then((m) => ({ default: m.MembersPage }))
);
const MemberProfilePage = lazyWithReload(() =>
  import('./pages/owner/MemberProfilePage').then((m) => ({ default: m.MemberProfilePage }))
);
const PlansPage = lazyWithReload(() =>
  import('./pages/owner/PlansPage').then((m) => ({ default: m.PlansPage }))
);
const PaymentsPage = lazyWithReload(() =>
  import('./pages/owner/PaymentsPage').then((m) => ({ default: m.PaymentsPage }))
);
const PendingVerificationPage = lazyWithReload(() =>
  import('./pages/owner/PendingVerificationPage').then((m) => ({
    default: m.PendingVerificationPage,
  }))
);
const ReportsPage = lazyWithReload(() =>
  import('./pages/owner/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazyWithReload(() =>
  import('./pages/owner/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AccessControlPage = lazyWithReload(() =>
  import('./pages/owner/AccessControlPage').then((m) => ({ default: m.AccessControlPage }))
);
const AccessTerminalPage = lazyWithReload(() =>
  import('./pages/owner/AccessTerminalPage').then((m) => ({ default: m.AccessTerminalPage }))
);
const PublicRegisterPage = lazyWithReload(() =>
  import('./pages/public/PublicRegisterPage').then((m) => ({ default: m.PublicRegisterPage }))
);
const MemberPaymentPage = lazyWithReload(() =>
  import('./pages/public/MemberPaymentPage').then((m) => ({ default: m.MemberPaymentPage }))
);
const MemberAccessPage = lazyWithReload(() =>
  import('./pages/public/MemberAccessPage').then((m) => ({ default: m.MemberAccessPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F2]">
      <Spinner label="Loading..." />
    </div>
  );
}

function GymActivationGate() {
  const { gym, refreshProfile, signOut } = useAuth();
  const isSuspended = gym?.status === 'suspended';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F2] p-4 pb-safe">
      <div className="card w-full max-w-md p-6 text-center sm:p-8">
        <div className="mb-5 flex justify-center">
          <FitFlowLogo variant="wordmark" size="md" />
        </div>

        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            isSuspended ? 'bg-red-100 text-[#DC2626]' : 'bg-amber-100 text-[#D97706]'
          }`}
        >
          {isSuspended ? (
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          ) : (
            <Clock className="h-6 w-6" aria-hidden="true" />
          )}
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
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Check Status
          </button>
          <button type="button" onClick={() => void signOut()} className="btn-primary">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign Out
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
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F2]">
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
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F2]">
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
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* Public Commercial Landing Page & Legal */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/privacy" element={<LegalPage doc="privacy" />} />
                  <Route path="/terms" element={<LegalPage doc="terms" />} />
                  <Route path="/refund" element={<LegalPage doc="refund" />} />

                  {/* Public Member Flows */}
                  <Route path="/join/:slug" element={<PublicRegisterPage />} />
                  <Route path="/pay/:token" element={<MemberPaymentPage />} />
                  <Route
                    path="/access"
                    element={
                      SMART_ACCESS_ENABLED ? <MemberAccessPage /> : <Navigate to="/" replace />
                    }
                  />
                  <Route
                    path="/access/:slug"
                    element={
                      SMART_ACCESS_ENABLED ? <MemberAccessPage /> : <Navigate to="/" replace />
                    }
                  />

                  {/* Full-Screen Device-Authenticated Reception Scanner */}
                  <Route
                    path="/access-terminal"
                    element={
                      SMART_ACCESS_ENABLED ? (
                        <AccessTerminalPage />
                      ) : (
                        <Navigate to="/dashboard" replace />
                      )
                    }
                  />

                  {/* Owner & Super Admin Auth */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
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
                      SMART_ACCESS_ENABLED ? (
                        <ProtectedRoute>
                          <AccessControlPage />
                        </ProtectedRoute>
                      ) : (
                        <Navigate to="/dashboard" replace />
                      )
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

                  {/* Real 404 Page */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
        <Analytics />
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
