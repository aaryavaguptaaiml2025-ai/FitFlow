import React, { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Upload,
  ExternalLink,
  RefreshCw,
  Camera,
  Image as ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildUpiUri, formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import { resizeAndStripImage } from '../../lib/image';
import { getUtrError, isValidUtr, UTR_HELPER_TEXT } from '../../lib/validation';
import { useToast } from '../../context/ToastContext';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { PageTransition } from '../../components/ui/Motion';
import { Spinner } from '../../components/ui/Spinner';

interface MemberPaymentResponse {
  gym: {
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    logo_url?: string | null;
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
  const location = useLocation();
  const { notify } = useToast();
  const [data, setData] = useState<MemberPaymentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [utr, setUtr] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [copied, setCopied] = useState(false);

  const [selfiePromptOpen, setSelfiePromptOpen] = useState(
    Boolean((location.state as { promptSelfie?: boolean } | null)?.promptSelfie)
  );
  const [uploadingSelfie, setUploadingSelfie] = useState(false);
  const [selfieError, setSelfieError] = useState('');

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

  const handleSelfieSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;

    setSelfieError('');
    setUploadingSelfie(true);
    try {
      const processed = await resizeAndStripImage(file, 800);
      const fd = new FormData();
      fd.append('photo', processed);
      await apiRequest(`/api/public/payments/${encodeURIComponent(token)}/photo`, {
        method: 'POST',
        auth: false,
        formData: fd,
      });
      setSelfiePromptOpen(false);
      notify('Photo saved for front desk check-in.');
    } catch (err) {
      setSelfieError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingSelfie(false);
    }
  };

  const utrError = utr.trim().length > 0 ? getUtrError(utr, true) : '';
  const canSubmitProof = !submitting && isValidUtr(utr, true);

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !isValidUtr(utr, true)) return;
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
      notify('Payment reference submitted for verification.');
      await load();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit payment reference.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2]">
        <Spinner label="Loading payment details..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F2] p-4">
        <div className="card max-w-md p-7 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-3 font-display text-lg font-bold text-[#17251D]">
            Payment Link Invalid
          </h1>
          <p className="mt-1 text-sm text-[#68756B]">
            {error || 'Unable to find your registration.'}
          </p>
        </div>
      </div>
    );
  }

  const { gym, payment_info, member, membership, payment } = data;
  const currency = payment_info.currency || 'INR';
  const canSubmit = payment.status === 'pending' || payment.status === 'rejected';
  const upiUri = payment_info.upi_id
    ? buildUpiUri(
        payment_info.upi_id,
        gym.name,
        payment.amount,
        `${member.member_code} ${membership.plan_name_snapshot}`
      )
    : null;

  return (
    <div className="min-h-screen bg-[#F4F7F2] px-4 py-8 sm:py-10">
      <PageTransition className="mx-auto max-w-md space-y-5">
        <div className="text-center">
          {gym.logo_url && (
            <div className="mb-3 flex justify-center">
              <img
                src={gym.logo_url}
                alt={`${gym.name} logo`}
                className="h-14 w-14 rounded-2xl border border-[#E5EBE3] bg-white object-cover shadow-sm"
              />
            </div>
          )}
          <div className="inline-flex rounded-full border border-[#E5EBE3] bg-white px-3 py-1 text-xs font-semibold text-[#68756B]">
            Registration & UPI Payment
          </div>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-[#17251D]">{gym.name}</h1>
        </div>

        {payment.status === 'paid' && (
          <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
            <div>
              <p className="font-bold">Payment Verified & Membership Active!</p>
              <p className="mt-0.5 text-xs text-green-800">
                Approved on {formatDateTime(payment.verified_at)}. Valid until{' '}
                <strong>{formatDate(membership.end_date)}</strong>.
              </p>
            </div>
          </div>
        )}

        {payment.status === 'pending_verification' && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div className="flex-1">
              <p className="font-bold">Pending Verification by Gym Owner</p>
              <p className="mt-0.5 text-xs text-amber-800">
                UTR <span className="font-mono font-bold">{payment.utr_number}</span> was submitted on{' '}
                {formatDateTime(payment.submitted_at)}. Your membership activates after the owner
                verifies receipt in their bank/UPI app.
              </p>
            </div>
          </div>
        )}

        {payment.status === 'rejected' && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            <div>
              <p className="font-bold">Payment Rejected — Action Required</p>
              <p className="mt-0.5 text-xs text-red-800">
                Reason: <strong>{payment.rejection_reason}</strong>. Please verify your payment and
                submit the corrected UTR/reference number below.
              </p>
            </div>
          </div>
        )}

        <div className="card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#17251D]">Membership Summary</h2>
            <StatusBadge status={payment.status} />
          </div>
          <dl className="grid grid-cols-2 gap-y-2.5 text-sm">
            <dt className="text-[#68756B]">Member ID</dt>
            <dd className="text-right font-mono font-bold text-[#17251D]">{member.member_code}</dd>
            <dt className="text-[#68756B]">Name</dt>
            <dd className="text-right font-semibold text-[#17251D]">{member.full_name}</dd>
            <dt className="text-[#68756B]">Plan</dt>
            <dd className="text-right font-semibold text-[#17251D]">
              {membership.plan_name_snapshot}
            </dd>
            <dt className="text-[#68756B]">Validity</dt>
            <dd className="text-right text-xs font-semibold text-[#17251D]">
              {formatDate(membership.start_date)} – {formatDate(membership.end_date)}
            </dd>
            <dt className="border-t border-[#E5EBE3] pt-2.5 font-semibold text-[#17251D]">
              Amount Due
            </dt>
            <dd className="border-t border-[#E5EBE3] pt-2.5 text-right font-display text-lg font-extrabold text-[#17251D] tabular-nums">
              {formatCurrency(payment.amount, currency)}
            </dd>
          </dl>
        </div>

        {canSubmit && (
          <div className="card space-y-5 p-5 sm:p-6">
            <div className="text-center">
              <h2 className="font-display text-sm font-bold text-[#17251D]">
                Step 1: Pay via UPI QR
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#68756B]">
                {payment_info.payment_instructions}
              </p>
            </div>

            {payment_info.upi_qr_url ? (
              <div className="rounded-2xl border border-[#E5EBE3] bg-white p-3">
                <img
                  src={payment_info.upi_qr_url}
                  alt="Gym UPI QR code"
                  className="mx-auto max-h-64 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CFD9CC] bg-[#F4F7F2] p-4 text-center text-xs text-[#68756B]">
                The gym has not uploaded a QR image yet. Please use the UPI ID below or pay at the
                front desk.
              </div>
            )}

            {payment_info.upi_id && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#68756B]">
                      UPI ID
                    </p>
                    <p className="truncate font-mono text-sm font-bold text-[#17251D]">
                      {payment_info.upi_id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(payment_info.upi_id!);
                      setCopied(true);
                      notify('UPI ID copied.');
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {upiUri && (
                  <a href={upiUri} className="btn-accent w-full text-xs sm:hidden">
                    Open UPI App ({formatCurrency(payment.amount, currency)})
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            <hr className="border-[#E5EBE3]" />

            <form onSubmit={handleSubmitProof} className="space-y-4">
              <div className="text-center">
                <h2 className="font-display text-sm font-bold text-[#17251D]">
                  Step 2: Submit Payment Reference (UTR)
                </h2>
                <p className="mt-0.5 text-xs text-[#68756B]">
                  {UTR_HELPER_TEXT}
                </p>
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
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
                  inputMode="numeric"
                  className="input-field font-mono"
                  placeholder="e.g. 412345678901"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                />
                {utrError && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">{utrError}</p>
                )}
              </div>

              <div>
                <label className="label-text">Payment screenshot (optional)</label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CFD9CC] bg-[#F4F7F2] px-3 py-3 text-xs font-semibold text-[#17251D] transition hover:border-[#17251D]">
                  <Upload className="h-4 w-4 text-[#68756B]" />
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

              <button type="submit" disabled={!canSubmitProof} className="btn-primary w-full py-3">
                {submitting
                  ? 'Submitting...'
                  : payment.status === 'rejected'
                    ? 'Resubmit Payment Reference'
                    : 'Submit for Verification'}
              </button>
            </form>
          </div>
        )}

        <div className="space-y-3 text-center">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#68756B] hover:text-[#17251D]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh verification status
          </button>
          <p className="text-[11px] text-[#68756B]">
            Bookmark this page to check your approval status anytime.
          </p>
          <div className="pt-2 flex flex-col items-center gap-1">
            <span className="text-[11px] text-[#68756B]">Powered by</span>
            <FitFlowLogo variant="wordmark" size="sm" />
          </div>
        </div>

        <Modal
          open={selfiePromptOpen}
          onClose={() => {
            if (!uploadingSelfie) setSelfiePromptOpen(false);
          }}
          title="Add an optional photo?"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[#68756B]">
              Adding a quick selfie helps <strong className="text-[#17251D]">so the front desk can recognise you quickly</strong> at check-in.
            </p>
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] p-3 text-xs text-[#68756B]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Completely optional. Only <strong className="text-[#17251D]">{gym.name}</strong> can see your photo inside their private dashboard.
              </span>
            </div>

            {selfieError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{selfieError}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="btn-primary w-full cursor-pointer py-2.5">
                <Camera className="h-4 w-4 text-[#A6D957]" />
                {uploadingSelfie ? 'Uploading...' : 'Take selfie'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  capture="user"
                  className="hidden"
                  disabled={uploadingSelfie}
                  onChange={(e) => void handleSelfieSelected(e)}
                />
              </label>

              <label className="btn-secondary w-full cursor-pointer py-2.5">
                <ImageIcon className="h-4 w-4" />
                Choose photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingSelfie}
                  onChange={(e) => void handleSelfieSelected(e)}
                />
              </label>

              <button
                type="button"
                disabled={uploadingSelfie}
                onClick={() => setSelfiePromptOpen(false)}
                className="w-full rounded-xl py-2 text-xs font-semibold text-[#68756B] transition hover:bg-[#F4F7F2] hover:text-[#17251D]"
              >
                Skip for now
              </button>
            </div>
          </div>
        </Modal>
      </PageTransition>
    </div>
  );
}
