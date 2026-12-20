import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dumbbell, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';

export function RegisterOwnerPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    gym_name: '',
    gym_slug: '',
    email: '',
    phone: '',
    address: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleGymNameChange = (val: string) => {
    const suggested = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    setForm((prev) => ({
      ...prev,
      gym_name: val,
      gym_slug: prev.gym_slug === '' || prev.gym_slug === slugify(prev.gym_name) ? suggested : prev.gym_slug,
    }));
  };

  function slugify(v: string) {
    return v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/register-owner', {
        method: 'POST',
        auth: false,
        body: {
          ...form,
          gym_slug: form.gym_slug || undefined,
        },
      });
      setSuccess('Gym account created! Redirecting to sign in...');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm">
            <Dumbbell className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">Register your gym</h1>
          <p className="mt-1 text-sm text-slate-500">
            Get a dedicated owner dashboard and QR registration link for your members
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                  Gym phone
                </label>
                <input
                  id="phone"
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
                    setForm({ ...form, gym_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })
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
              {submitting ? 'Creating gym account...' : 'Create gym account'}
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
