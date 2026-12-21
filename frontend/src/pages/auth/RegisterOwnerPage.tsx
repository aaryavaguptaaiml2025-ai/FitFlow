import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Dumbbell,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export function RegisterOwnerPage() {
  const [form, setForm] = useState({
    access_code: '',
    full_name: '',
    gym_name: '',
    gym_slug: '',
    email: '',
    phone: '',
    address: '',
    password: '',
  });
  const [codeVerified, setCodeVerified] = useState<{
    valid: boolean;
    expires_at?: string;
    checkedCode: string;
  } | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [error, setError] = useState('');
  const [registeredGym, setRegisteredGym] = useState<{
    name: string;
    slug: string;
    status: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function slugify(v: string) {
    return v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  const handleGymNameChange = (val: string) => {
    const suggested = slugify(val);
    setForm((prev) => ({
      ...prev,
      gym_name: val,
      gym_slug:
        prev.gym_slug === '' || prev.gym_slug === slugify(prev.gym_name)
          ? suggested
          : prev.gym_slug,
    }));
  };

  const handleCodeChange = (val: string) => {
    const formatted = val.toUpperCase();
    setForm((prev) => ({ ...prev, access_code: formatted }));
    setCodeError('');
    if (codeVerified && codeVerified.checkedCode !== formatted.trim()) {
      setCodeVerified(null);
    }
  };

  const handleVerifyCode = async () => {
    const trimmed = form.access_code.trim();
    if (!trimmed) {
      setCodeError('Please enter your private access code.');
      return;
    }
    setVerifyingCode(true);
    setCodeError('');
    setError('');
    try {
      const res = await apiRequest<{ valid: boolean; expires_at?: string }>(
        '/api/auth/validate-access-code',
        {
          method: 'POST',
          auth: false,
          body: { access_code: trimmed },
        }
      );
      setCodeVerified({
        valid: res.valid,
        expires_at: res.expires_at,
        checkedCode: trimmed,
      });
    } catch (err) {
      setCodeVerified(null);
      setCodeError(err instanceof Error ? err.message : 'Invalid access code.');
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCodeError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        message: string;
        gym: { name: string; slug: string; status: string };
      }>('/api/auth/register-owner', {
        method: 'POST',
        auth: false,
        body: {
          ...form,
          access_code: form.access_code.trim(),
          gym_slug: form.gym_slug || undefined,
        },
      });
      setRegisteredGym(res.gym);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setError(msg);
      if (msg.toLowerCase().includes('access code')) {
        setCodeVerified(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredGym) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
        <div className="card w-full max-w-md p-6 text-center sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Registration Submitted</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your gym <strong>{registeredGym.name}</strong> has been created and your private access code
            has been redeemed.
          </p>
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900">
            <p className="font-semibold">Status: Pending Super Admin Approval</p>
            <p className="mt-1">
              Dashboard access and member QR registration remain locked until the platform Super Admin
              activates your gym account.
            </p>
          </div>
          <Link to="/login" className="btn-primary mt-6 w-full py-2.5">
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm">
            <Dumbbell className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">Private Gym Registration</h1>
          <p className="mt-1 text-sm text-slate-500">
            Invite-only onboarding. Enter the private access code provided by FitFlow Admin.
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
            <span>
              Public self-registration is disabled. A single-use access code is required and accounts
              are activated after admin verification.
            </span>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Private Access Code */}
            <div>
              <label className="label-text" htmlFor="access_code">
                Private Access Code *
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="access_code"
                    required
                    autoComplete="off"
                    className="input-field pl-9 font-mono uppercase tracking-wider"
                    placeholder="FIT-XXXX-XXXX-XXXX"
                    value={form.access_code}
                    onChange={(e) => handleCodeChange(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleVerifyCode()}
                  disabled={verifyingCode || !form.access_code.trim()}
                  className="btn-secondary shrink-0"
                >
                  {verifyingCode ? 'Checking...' : 'Verify Code'}
                </button>
              </div>

              {codeError && (
                <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {codeError}
                </p>
              )}

              {codeVerified?.valid && (
                <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-green-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Code verified
                  {codeVerified.expires_at ? ` · Expires ${formatDateTime(codeVerified.expires_at)}` : ''}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text" htmlFor="full_name">
                  Owner full name *
                </label>
                <input
                  id="full_name"
                  required
                  className="input-field"
                  placeholder="Amit Verma"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="phone">
                  Mobile number *
                </label>
                <input
                  id="phone"
                  required
                  className="input-field"
                  placeholder="+91 9876543210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="label-text" htmlFor="gym_name">
                Gym name *
              </label>
              <input
                id="gym_name"
                required
                className="input-field"
                placeholder="IronCore Fitness"
                value={form.gym_name}
                onChange={(e) => handleGymNameChange(e.target.value)}
              />
            </div>

            <div>
              <label className="label-text" htmlFor="gym_slug">
                Member registration URL slug *
              </label>
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-600/20">
                <span className="pl-3 text-xs text-slate-500">/join/</span>
                <input
                  id="gym_slug"
                  required
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  className="w-full rounded-r-lg bg-white px-2 py-2 text-sm text-slate-900"
                  placeholder="ironcore-fitness"
                  value={form.gym_slug}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gym_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    })
                  }
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">Lowercase letters, numbers, and hyphens only.</p>
            </div>

            <div>
              <label className="label-text" htmlFor="address">
                Gym address (optional)
              </label>
              <input
                id="address"
                className="input-field"
                placeholder="MG Road, Bengaluru"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text" htmlFor="email">
                  Email address *
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  className="input-field"
                  placeholder="owner@ironcore.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="password">
                  Password * (min 8 chars)
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  className="input-field"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? 'Submitting registration...' : 'Register Gym Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-green-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
