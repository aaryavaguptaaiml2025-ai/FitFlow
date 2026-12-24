import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, QrCode } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { PageTransition } from '../../components/ui/Motion';

export function LoginPage() {
  const { signIn, requestPasswordReset, user, configured, profileError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={user.role === 'super_admin' ? '/super-admin' : '/dashboard'} replace />;
  }

  const displayError = error || profileError || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (resetMode) {
        await requestPasswordReset(email.trim());
        setResetSent(true);
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-[#F4F7F2] px-4 py-10 pb-safe">
      <PageTransition className="mx-auto w-full max-w-md min-w-0">
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#68756B] transition hover:text-[#17251D] sm:min-h-0 sm:text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to fitflow.
          </Link>
        </div>

        <div className="mb-8 flex flex-col items-center text-center">
          <FitFlowLogo variant="wordmark" size="lg" />
          <p className="mt-2.5 text-sm text-[#68756B]">
            {resetMode
              ? 'Enter your email and we will send a password reset link'
              : 'Sign in to manage members, plans, and UPI fee verification'}
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          {!configured && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Supabase keys are not configured yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> to <code>frontend/.env</code>.
              </span>
            </div>
          )}

          {displayError && (
            <div
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{displayError}</span>
            </div>
          )}

          {resetSent ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-[#16A34A]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#17251D]">
                Password reset email sent
              </p>
              <p className="text-xs leading-relaxed text-[#68756B]">
                If an account exists for <strong>{email}</strong>, check your inbox for a link to
                set a new password.
              </p>
              <button
                type="button"
                onClick={() => {
                  setResetSent(false);
                  setResetMode(false);
                }}
                className="btn-secondary w-full"
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-text" htmlFor="email">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  className="input-field"
                  placeholder="owner@yourgym.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {!resetMode && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="label-text !mb-0" htmlFor="password">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetMode(true);
                      }}
                      className="text-xs font-semibold text-[#17251D] underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    className="input-field"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}

              <button type="submit" disabled={submitting || !configured} className="btn-primary w-full">
                {submitting
                  ? resetMode
                    ? 'Sending link...'
                    : 'Signing in...'
                  : resetMode
                    ? 'Send reset link'
                    : 'Sign in'}
              </button>

              {resetMode && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setResetMode(false);
                  }}
                  className="btn-secondary w-full"
                >
                  Cancel
                </button>
              )}
            </form>
          )}

          <p className="mt-6 text-center text-sm text-[#68756B]">
            Have a private invite code?{' '}
            <Link
              to="/register"
              className="font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
            >
              Register your gym
            </Link>
          </p>
          {SMART_ACCESS_ENABLED && (
            <div className="mt-4 border-t border-[#E5EBE3] pt-4 text-center">
              <Link
                to="/access"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#17251D] transition hover:text-[#3A5A40] sm:min-h-0"
              >
                <QrCode className="h-3.5 w-3.5 text-[#65A30D]" aria-hidden="true" />
                Gym member? Open Member Access Pass
              </Link>
            </div>
          )}
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-[#68756B]">
          <Link to="/privacy" className="hover:text-[#17251D] hover:underline">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-[#17251D] hover:underline">
            Terms
          </Link>
          <Link to="/refund" className="hover:text-[#17251D] hover:underline">
            Refunds
          </Link>
        </footer>
      </PageTransition>
    </div>
  );
}
