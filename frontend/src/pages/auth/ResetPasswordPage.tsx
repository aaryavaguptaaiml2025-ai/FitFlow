import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<'ready' | 'missing' | 'saving' | 'done'>('ready');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setStatus('missing');
      return;
    }
    const hash = window.location.hash || '';
    const hasError = hash.includes('error=');
    if (hasError) {
      setError('This password reset link is invalid or has expired. Please request a new one.');
      setStatus('missing');
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session && !hash.includes('access_token=')) {
        setStatus('missing');
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!supabase) return;

    setStatus('saving');
    const { error: updErr } = await supabase.auth.updateUser({ password });
    if (updErr) {
      setError(updErr.message);
      setStatus('ready');
      return;
    }
    setStatus('done');
    window.setTimeout(() => navigate('/dashboard', { replace: true }), 1800);
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-[#F4F7F2] px-4 py-12 pb-safe">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-4">
          <Link
            to="/login"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#68756B] transition hover:text-[#17251D]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Sign In
          </Link>
        </div>

        <div className="mb-6 flex flex-col items-center text-center">
          <FitFlowLogo variant="wordmark" size="lg" />
          <h1 className="mt-3 font-display text-xl font-bold text-[#17251D]">
            Reset your password
          </h1>
        </div>

        <div className="card p-6 sm:p-8">
          {status === 'done' ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-[#16A34A]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#17251D]">
                Password updated successfully!
              </p>
              <p className="mt-1 text-xs text-[#68756B]">Redirecting you to your dashboard...</p>
            </div>
          ) : status === 'missing' ? (
            <div className="space-y-4 text-center">
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {error ||
                    'No active password reset session was found. Request a fresh reset link from the sign-in page.'}
                </span>
              </div>
              <Link to="/login" className="btn-primary w-full">
                Go to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="label-text" htmlFor="new-password">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="input-field"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="confirm-password">
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="input-field"
                  placeholder="Re-enter password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>

              <button type="submit" disabled={status === 'saving'} className="btn-primary w-full">
                {status === 'saving' ? 'Updating password...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
