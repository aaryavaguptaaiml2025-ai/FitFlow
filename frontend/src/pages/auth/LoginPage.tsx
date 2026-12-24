import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, QrCode } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { PageTransition } from '../../components/ui/Motion';

export function LoginPage() {
  const { signIn, user, configured, profileError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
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
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F4F7F2] px-4 py-12">
      <PageTransition className="mx-auto w-full max-w-md">
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#68756B] transition hover:text-[#17251D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to fitflow.
          </Link>
        </div>

        <div className="mb-8 flex flex-col items-center text-center">
          <FitFlowLogo variant="wordmark" size="lg" />
          <p className="mt-2.5 text-sm text-[#68756B]">
            Sign in to manage members, plans, and UPI fee verification
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          {!configured && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Supabase keys are not configured yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> to <code>frontend/.env</code>.
              </span>
            </div>
          )}

          {displayError && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{displayError}</span>
            </div>
          )}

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

            <div>
              <label className="label-text" htmlFor="password">
                Password
              </label>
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

            <button type="submit" disabled={submitting || !configured} className="btn-primary w-full py-2.5">
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#68756B]">
            Have a private invite code?{' '}
            <Link to="/register" className="font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4">
              Register your gym
            </Link>
          </p>
          {SMART_ACCESS_ENABLED && (
            <div className="mt-4 border-t border-[#E5EBE3] pt-4 text-center">
              <Link
                to="/access"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17251D] transition hover:text-[#3A5A40]"
              >
                <QrCode className="h-3.5 w-3.5 text-[#65A30D]" />
                Gym member? Open Member Access Pass
              </Link>
            </div>
          )}
        </div>
      </PageTransition>
    </div>
  );
}
