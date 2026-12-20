import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Dumbbell, AlertCircle, MapPin, Phone, CalendarCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  calculatePreviewEndDate,
  formatCurrency,
  formatDate,
  formatPlanDuration,
  todayISO,
} from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';
import type { MembershipPlan } from '../../types';

interface PublicGymResponse {
  gym: {
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
  };
  currency: string;
  has_upi_qr: boolean;
  plans: MembershipPlan[];
}

export function PublicRegisterPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<PublicGymResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiRequest<PublicGymResponse>(`/api/public/gyms/${encodeURIComponent(slug)}`, { auth: false })
      .then((res) => {
        setData(res);
        if (res.plans.length > 0) setPlanId(res.plans[0].id);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Gym not found.'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Loading registration form..." />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="card max-w-md p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Registration Unavailable</h1>
          <p className="mt-1 text-sm text-slate-500">{loadError || 'This gym registration link is invalid.'}</p>
        </div>
      </div>
    );
  }

  const selectedPlan = data.plans.find((p) => p.id === planId);
  const previewExpiry = selectedPlan
    ? calculatePreviewEndDate(
        startDate,
        selectedPlan.plan_type,
        selectedPlan.duration_months,
        selectedPlan.duration_days
      )
    : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setFormError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ submission_token: string }>(
        `/api/public/gyms/${encodeURIComponent(slug)}/register`,
        {
          method: 'POST',
          auth: false,
          body: {
            full_name: fullName.trim(),
            phone: phone.trim(),
            plan_id: planId,
            start_date: startDate,
          },
        }
      );
      navigate(`/pay/${res.submission_token}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-md">
        {/* Gym Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm">
            <Dumbbell className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">{data.gym.name}</h1>
          <p className="mt-1 text-sm text-slate-500">New Member Registration</p>
          {(data.gym.address || data.gym.phone) && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
              {data.gym.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {data.gym.address}
                </span>
              )}
              {data.gym.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {data.gym.phone}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="card p-5 sm:p-6">
          {data.plans.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-slate-600">
                No membership plans are currently open for online registration. Please contact the gym front desk.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="label-text" htmlFor="full_name">
                  Full name *
                </label>
                <input
                  id="full_name"
                  required
                  minLength={2}
                  className="input-field"
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="phone">
                  Mobile number *
                </label>
                <input
                  id="phone"
                  type="tel"
                  required
                  className="input-field"
                  placeholder="10-digit mobile number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="plan_id">
                  Membership plan *
                </label>
                <select
                  id="plan_id"
                  required
                  className="input-field"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                >
                  {data.plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} ·{' '}
                      {formatPlanDuration(plan.plan_type, plan.duration_months, plan.duration_days)} —{' '}
                      {formatCurrency(plan.price, data.currency)}
                    </option>
                  ))}
                </select>
                {selectedPlan?.description && (
                  <p className="mt-1 text-xs text-slate-500">{selectedPlan.description}</p>
                )}
              </div>

              <div>
                <label className="label-text" htmlFor="start_date">
                  Membership start date *
                </label>
                <input
                  id="start_date"
                  type="date"
                  required
                  className="input-field"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div>
                <label className="label-text" htmlFor="fee_display">
                  Membership fee
                </label>
                <input
                  id="fee_display"
                  readOnly
                  className="input-field bg-slate-50 font-semibold text-slate-900"
                  value={selectedPlan ? formatCurrency(selectedPlan.price, data.currency) : '—'}
                />
              </div>

              {previewExpiry && (
                <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs text-green-800">
                  <CalendarCheck className="h-4 w-4 shrink-0" />
                  <span>
                    Estimated membership validity: <strong>{formatDate(startDate)}</strong> to{' '}
                    <strong>{formatDate(previewExpiry)}</strong>
                  </span>
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5 text-sm">
                {submitting ? 'Registering...' : 'Continue to UPI Payment'}
              </button>

              <p className="text-center text-xs text-slate-400">
                After registration, you will see the gym&apos;s UPI QR code to complete payment.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
