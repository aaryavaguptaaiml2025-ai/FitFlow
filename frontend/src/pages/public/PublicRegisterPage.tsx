import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, MapPin, Phone, CalendarCheck, ArrowRight } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  addDaysISO,
  calculatePreviewEndDate,
  formatCurrency,
  formatDate,
  formatPlanDuration,
  todayIST,
} from '../../lib/format';
import { getIndianMobileError, isValidIndianMobile } from '../../lib/validation';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { PageTransition } from '../../components/ui/Motion';
import { Spinner } from '../../components/ui/Spinner';
import type { MembershipPlan } from '../../types';

interface PublicGymResponse {
  gym: {
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    logo_url?: string | null;
    cover_photo_url?: string | null;
  };
  currency: string;
  has_upi_qr: boolean;
  plans: MembershipPlan[];
}

export function PublicRegisterPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [data, setData] = useState<PublicGymResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const minStartDate = todayIST();
  const maxStartDate = addDaysISO(minStartDate, 30);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(minStartDate);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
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
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2]">
        <Spinner label="Loading registration form..." />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2] p-4">
        <div className="card max-w-md p-7 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-3 font-display text-lg font-bold text-[#17251D]">
            Registration Unavailable
          </h1>
          <p className="mt-1 text-sm text-[#68756B]">
            {loadError || 'This gym registration link is invalid.'}
          </p>
        </div>
      </div>
    );
  }

  const startDateError = !startDate
    ? 'Select a start date.'
    : startDate < minStartDate
      ? 'Start date cannot be before today (IST).'
      : startDate > maxStartDate
        ? 'Start date cannot be more than 30 days from today.'
        : '';
  const phoneError = getIndianMobileError(phone);
  const canSubmit = !submitting && !startDateError && isValidIndianMobile(phone) && acceptedLegal;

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
    if (!slug || startDateError || !isValidIndianMobile(phone)) return;
    setFormError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        submission_token: string;
        message?: string;
        is_renewal?: boolean;
        existing_open_payment?: boolean;
      }>(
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
      if (res.existing_open_payment || res.is_renewal) {
        notify(res.message || 'Redirecting to your payment page.');
      }
      navigate(`/pay/${res.submission_token}`, { state: { promptSelfie: true } });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F2] px-4 py-8 sm:py-12">
      <PageTransition className="mx-auto max-w-md">
        {data.gym.cover_photo_url && (
          <div className="mb-4 overflow-hidden rounded-2xl border border-[#E5EBE3] bg-white shadow-card">
            <img
              src={data.gym.cover_photo_url}
              alt={`${data.gym.name} cover`}
              className="h-40 w-full object-cover"
            />
          </div>
        )}

        <div className="mb-6 text-center">
          {data.gym.logo_url && (
            <div className="mb-3 flex justify-center">
              <img
                src={data.gym.logo_url}
                alt={`${data.gym.name} logo`}
                className="h-16 w-16 rounded-2xl border border-[#E5EBE3] bg-white object-cover shadow-sm"
              />
            </div>
          )}
          <div className="inline-flex rounded-full border border-[#E5EBE3] bg-white px-3 py-1 text-xs font-semibold text-[#68756B]">
            Member Onboarding
          </div>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-[#17251D]">
            {data.gym.name}
          </h1>
          {(data.gym.address || data.gym.phone) && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-[#68756B]">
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

        <div className="card p-5 sm:p-7">
          {data.plans.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-[#68756B]">
                No membership plans are currently open for online registration. Please contact the
                gym front desk.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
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
                  placeholder="10-digit Indian mobile (e.g. 9876543210)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                {phoneError && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">{phoneError}</p>
                )}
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
                      {formatPlanDuration(plan.plan_type, plan.duration_months, plan.duration_days)}{' '}
                      — {formatCurrency(plan.price, data.currency)}
                    </option>
                  ))}
                </select>
                {selectedPlan?.description && (
                  <p className="mt-1.5 text-xs text-[#68756B]">{selectedPlan.description}</p>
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
                  min={minStartDate}
                  max={maxStartDate}
                  className="input-field"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                {startDateError ? (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">{startDateError}</p>
                ) : (
                  <p className="mt-1 text-xs text-[#68756B]">
                    Allowed: today ({formatDate(minStartDate)}) up to {formatDate(maxStartDate)}.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#68756B]">
                    Membership Fee
                  </span>
                  <span className="font-display text-xl font-extrabold text-[#17251D] tabular-nums">
                    {selectedPlan ? formatCurrency(selectedPlan.price, data.currency) : '—'}
                  </span>
                </div>
                {previewExpiry && (
                  <div className="mt-2 flex items-center gap-1.5 border-t border-[#E5EBE3] pt-2 text-xs text-[#17251D]">
                    <CalendarCheck className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                    <span>
                      Valid <strong>{formatDate(startDate)}</strong> to{' '}
                      <strong>{formatDate(previewExpiry)}</strong>
                    </span>
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2]/70 p-3 text-xs leading-relaxed text-[#46544B]">
                <input
                  type="checkbox"
                  required
                  checked={acceptedLegal}
                  onChange={(e) => setAcceptedLegal(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CFD9CC] accent-[#17251D]"
                />
                <span>
                  I agree to the{' '}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#17251D] underline underline-offset-2"
                  >
                    Terms &amp; Conditions
                  </Link>{' '}
                  for gym registration and UPI fee verification.
                </span>
              </label>

              <button
                type="submit"
                disabled={!canSubmit}
                className="btn-primary w-full"
              >
                {submitting ? 'Registering...' : 'Continue to UPI Payment'}
                <ArrowRight className="h-4 w-4 text-[#A6D957]" aria-hidden="true" />
              </button>

              <p className="text-center text-xs text-[#68756B]">
                Next step: Scan the gym&apos;s UPI QR code and enter your UTR reference.
              </p>
            </form>
          )}
        </div>

        <div className="mt-6 flex flex-col items-center gap-1 text-center">
          <span className="text-[11px] text-[#68756B]">Powered by</span>
          <FitFlowLogo variant="wordmark" size="sm" />
        </div>
      </PageTransition>
    </div>
  );
}
