import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { Spinner } from './components/ui/Spinner';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterOwnerPage } from './pages/auth/RegisterOwnerPage';
import { OverviewPage } from './pages/owner/OverviewPage';
import { MembersPage } from './pages/owner/MembersPage';
import { MemberProfilePage } from './pages/owner/MemberProfilePage';
import { PlansPage } from './pages/owner/PlansPage';
import { PaymentsPage } from './pages/owner/PaymentsPage';
import { PendingVerificationPage } from './pages/owner/PendingVerificationPage';
import { ReportsPage } from './pages/owner/ReportsPage';
import { SettingsPage } from './pages/owner/SettingsPage';
import { PublicRegisterPage } from './pages/public/PublicRegisterPage';
import { MemberPaymentPage } from './pages/public/MemberPaymentPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Checking session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <AppLayout>{children}</AppLayout>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Member Flows */}
          <Route path="/join/:slug" element={<PublicRegisterPage />} />
          <Route path="/pay/:token" element={<MemberPaymentPage />} />

          {/* Owner Auth */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterOwnerPage />} />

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

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
