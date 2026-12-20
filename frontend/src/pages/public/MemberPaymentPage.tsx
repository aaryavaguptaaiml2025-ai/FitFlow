import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Upload,
  Dumbbell,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildUpiUri, formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import { StatusBadge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';

interface MemberPaymentResponse {
  gym: {
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
  };
  payment_info: {
    upi_id: string | null;
    upi_qr_url: string | null;
    payment_instructions: string;
    currency: string;
  };
  member: {
    member_code: string;
    full_name: string;
    phone: string;
    current_status: string;
  };
  membership: {
    plan_name_snapshot: string;
    start_date: string;
    end_date: string;
    status: string;
  };
  payment: {
    id: string;
    amount: number;
    status: 'pending' | 'pending_verification' | 'paid' | 'rejected';
    utr_number: string | null;
    has_screenshot: boolean;
    submitted_at: string | null;
    verified_at: string | null;
    rejection_reason: string | null;
    created_at: string;
  };
}

export function MemberPaymentPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<MemberPaymentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [utr, setUtr] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<MemberPaymentResponse>(
        `/api/public/payments/${encodeURIComponent(token)}`,
        { auth: false }
      );
      setData(res);
      if (res.payment.status === 'rejected' && res.payment.utr_number) {
        setUtr('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment record not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('utr_number', utr.trim());
      if (screenshot) {
        fd.append('screenshot', screenshot);
      }
      await apiRequest(`/api/public/payments/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        auth: false,
        formData: fd,
      });
      setScreenshot(null);
      setUtr('');
      await load();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit payment reference.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Loading payment details..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="card max-w-md p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Payment Link Invalid</h1>
          <p className="mt-1 text-sm text-slate-500">{error || 'Unable to find your registration.'}</p>
        </div>
      </div>
    );
  }

  const { gym, payment_info, member, membership, payment } = data;
  const currency = payment_info.currency || 'INR';
  const canSubmit = payment.status === 'pending' || payment.status === 'rejected';
  const upiUri = payment_info.upi_id
    ? buildUpiUri(payment_info.upi_id, gym.name, payment.amount, `${member.member_code} ${membership.plan_name_snapshot}`)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-md space-y-5">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-green-600 text-white">
            <Dumbbell className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-slate-900">{gym.name}</h1>
          <p className="text-xs text-slate-500">Registration & Payment Status</p>
        </div>

        {/* Status Banner */}
        {payment.status === 'paid' && (
          <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
            <div>
              <p className="font-semibold">Payment Verified & Membership Active!</p>
              <p className="mt-0.5 text-xs text-green-800">
                Approved on {formatDateTime(payment.verified_at)}. Valid until{' '}
                <strong>{formatDate(membership.end_date)}</strong>.
              </p>
            </div>
          </div>
        )}

        {payment.status === 'pending_verification' && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="flex-1">
              <p className="font-semibold">Pending Verification by Gym Owner</p>
              <p className="mt-0.5 text-xs text-amber-800">
                UTR <span className="font-mono font-semibold">{payment.utr_number}</span> was submitted on{' '}
                {formatDateTime(payment.submitted_at)}. Your membership will activate after the gym owner
                manually verifies the payment in their bank/UPI app.
              </p>
            </div>
          </div>
        )}

        {payment.status === 'rejected' && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">Payment Rejected — Action Required</p>
              <p className="mt-0.5 text-xs text-red-800">
                Reason: <strong>{payment.rejection_reason}</strong>. Please double-check your payment and
                submit the corrected UTR/reference number below.
              </p>
            </div>
          </div>
        )}

        {/* Member Summary */}
        <div className="card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Membership Details</h2>
            <StatusBadge status={payment.status} />
          </div>
          <dl className="grid grid-cols-2 gap-y-2.5 text-sm">
            <dt className="text-slate-500">Member ID</dt>
            <dd className="text-right font-mono font-semibold text-slate-900">{member.member_code}</dd>
            <dt className="text-slate-500">Name</dt>
            <dd className="text-right font-medium text-slate-900">{member.full_name}</dd>
            <dt className="text-slate-500">Plan</dt>
            <dd className="text-right font-medium text-slate-900">{membership.plan_name_snapshot}</dd>
            <dt className="text-slate-500">Validity</dt>
            <dd className="text-right text-xs font-medium text-slate-700">
              {formatDate(membership.start_date)} – {formatDate(membership.end_date)}
            </dd>
            <dt className="border-t border-slate-100 pt-2.5 text-slate-600 font-medium">Amount Due</dt>
            <dd className="border-t border-slate-100 pt-2.5 text-right text-lg font-bold text-green-700">
              {formatCurrency(payment.amount, currency)}
            </dd>
          </dl>
        </div>

        {/* UPI QR Section & Proof Submission */}
        {canSubmit && (
          <div className="card space-y-5 p-5">
            <div className="text-center">
              <h2 className="text-sm font-semibold text-slate-900">Step 1: Pay via UPI QR</h2>
              <p className="mt-1 text-xs text-slate-500">{payment_info.payment_instructions}</p>
            </div>

            {payment_info.upi_qr_url ? (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <img
                  src={payment_info.upi_qr_url}
                  alt="Gym UPI QR code"
                  className="mx-auto max-h-64 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                The gym has not uploaded a QR image yet. Please use the UPI ID below or pay at the front desk.
              </div>
            )}

            {payment_info.upi_id && (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-slate-400">UPI ID</p>
                    <p className="truncate font-mono text-sm font-semibold text-slate-900">
                      {payment_info.upi_id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(payment_info.upi_id!);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {upiUri && (
                  <a
                    href={upiUri}
                    className="btn-secondary w-full text-xs sm:hidden"
                  >
                    Open UPI App ({formatCurrency(payment.amount, currency)})
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            <hr className="border-slate-200" />

            <form onSubmit={handleSubmitProof} className="space-y-4">
              <div className="text-center">
                <h2 className="text-sm font-semibold text-slate-900">
                  Step 2: Submit Payment Reference (UTR)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Find the 12-digit UTR / UPI reference number in your payment app receipt.
                </p>
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className="label-text" htmlFor="utr">
                  UTR / Reference number *
                </label>
                <input
                  id="utr"
                  required
                  minLength={6}
                  maxLength={35}
                  className="input-field font-mono uppercase"
                  placeholder="e.g. 412345678901"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.toUpperCase())}
                />
              </div>

              <div>
                <label className="label-text">Payment screenshot (optional)</label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-600 hover:border-green-400 hover:bg-green-50">
                  <Upload className="h-4 w-4" />
                  <span className="truncate">
                    {screenshot ? screenshot.name : 'Upload PNG, JPG, or WebP (max 5 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting ? 'Submitting...' : payment.status === 'rejected' ? 'Resubmit Payment Reference' : 'Submit for Verification'}
              </button>
            </form>
          </div>
        )}

        {/* Refresh button to check status */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh verification status
          </button>
          <p className="mt-2 text-[11px] text-slate-400">
            Bookmark this page to check your approval status anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
