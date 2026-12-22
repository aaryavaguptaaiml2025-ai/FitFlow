import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Check,
  X,
  Image as ImageIcon,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageTransition, TableSkeleton } from '../../components/ui/Motion';
import type { PaymentRecord } from '../../types';

export function PendingVerificationPage() {
  const { settings, refreshPendingCount } = useAuth();
  const { notify } = useToast();
  const currency = settings?.currency || 'INR';

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [approving, setApproving] = useState<PaymentRecord | null>(null);
  const [rejecting, setRejecting] = useState<PaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ payments: PaymentRecord[] }>(
        '/api/payments/pending-verification'
      );
      setPayments(res.payments);
      await refreshPendingCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pending payments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleApprove = async () => {
    if (!approving) return;
    setBusy(true);
    try {
      await apiRequest(`/api/payments/${approving.id}/approve`, {
        method: 'POST',
        body: {},
      });
      setApproving(null);
      notify('Payment approved! Membership has been activated / renewed.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to approve payment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejecting) return;
    setBusy(true);
    try {
      await apiRequest(`/api/payments/${rejecting.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() },
      });
      setRejecting(null);
      setRejectReason('');
      notify('Payment rejected. Member can resubmit corrected UTR details.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to reject payment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">
            Pending Verification
          </h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Verify each UTR reference in your bank or UPI app before approving
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
        <p>
          <strong>Verification Rule:</strong> Never rely only on a screenshot or UTR text. Always
          confirm the exact amount credited in your bank account or UPI app (GPay / PhonePe / Paytm)
          before clicking Approve.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={4} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="All caught up!"
          description="There are no UPI payments waiting for manual verification right now."
        />
      ) : (
        <div className="grid gap-4">
          {payments.map((p) => (
            <div key={p.id} className="card p-5 transition hover:border-[#CFD9CC]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {p.members?.photo_url ? (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(p.members!.photo_url!)}
                        className="shrink-0 overflow-hidden rounded-full border border-[#E5EBE3]"
                        title="View member photo"
                      >
                        <img
                          src={p.members.photo_url}
                          alt={p.members.full_name}
                          className="h-9 w-9 object-cover"
                        />
                      </button>
                    ) : p.members ? (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F7F2] text-xs font-bold text-[#17251D] ring-1 ring-[#E5EBE3]">
                        {p.members.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    ) : null}
                    {p.members ? (
                      <Link
                        to={`/members/${p.members.id}`}
                        className="font-display text-base font-bold text-[#17251D] hover:underline"
                      >
                        {p.members.full_name}
                      </Link>
                    ) : (
                      <span className="font-display text-base font-bold text-[#17251D]">
                        Unknown Member
                      </span>
                    )}
                    <span className="rounded-lg border border-[#E5EBE3] bg-[#F4F7F2] px-2 py-0.5 font-mono text-xs font-semibold text-[#17251D]">
                      {p.members?.member_code}
                    </span>
                    <span className="text-xs text-[#68756B]">{p.members?.phone}</span>
                  </div>

                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <div>
                      <span className="text-xs text-[#68756B]">Amount: </span>
                      <span className="font-display font-bold text-[#17251D] tabular-nums">
                        {formatCurrency(p.amount, currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-[#68756B]">Plan: </span>
                      <span className="font-semibold text-[#17251D]">
                        {p.membership_plans?.name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-[#68756B]">Requested Dates: </span>
                      <span className="font-semibold text-[#17251D]">
                        {p.memberships
                          ? `${formatDate(p.memberships.start_date)} – ${formatDate(p.memberships.end_date)}`
                          : '—'}
                      </span>
                      {p.memberships?.is_renewal && (
                        <span className="ml-1.5 rounded bg-[#F4F7F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#68756B]">
                          Renewal
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-xs text-[#68756B]">UTR / Ref: </span>
                      <span className="rounded-lg bg-[#F4F7F2] px-2 py-0.5 font-mono text-xs font-bold text-[#17251D]">
                        {p.utr_number || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-[#68756B]">Submitted: </span>
                      <span className="text-xs text-[#17251D]">{formatDateTime(p.submitted_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {p.screenshot_url ? (
                    <button
                      type="button"
                      onClick={() => setPreviewImg(p.screenshot_url!)}
                      className="btn-secondary"
                    >
                      <ImageIcon className="h-4 w-4" /> View Screenshot
                    </button>
                  ) : (
                    <span className="px-2 text-xs text-[#68756B]">No screenshot</span>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setRejecting(p);
                      setRejectReason('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-red-50"
                  >
                    <X className="h-4 w-4" /> Reject
                  </button>

                  <button type="button" onClick={() => setApproving(p)} className="btn-accent">
                    <Check className="h-4 w-4" /> Approve
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        onConfirm={handleApprove}
        title="Confirm Payment Receipt?"
        message={
          approving
            ? `Have you verified ${formatCurrency(approving.amount, currency)} (UTR: ${
                approving.utr_number
              }) from ${approving.members?.full_name || 'this member'} in your bank / UPI app?${
                approving.memberships
                  ? ` Requested period: ${formatDate(approving.memberships.start_date)} – ${formatDate(approving.memberships.end_date)}.`
                  : ''
              } Approving will mark this payment as Paid and activate/renew their membership.`
            : ''
        }
        confirmLabel="Yes, Mark Paid & Activate"
        loading={busy}
      />

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject Payment"
        subtitle="The member's membership will remain unpaid and they can resubmit a corrected UTR."
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="label-text">Reason for rejection *</label>
            <textarea
              required
              minLength={3}
              rows={3}
              className="input-field"
              placeholder="e.g. UTR not found in bank statement, or amount mismatch."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejecting(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-danger">
              {busy ? 'Rejecting...' : 'Reject Payment'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title="Image Preview"
        maxWidthClass="max-w-xl"
      >
        {previewImg && (
          <img
            src={previewImg}
            alt="Verification preview"
            className="mx-auto max-h-[70vh] rounded-xl object-contain"
          />
        )}
      </Modal>
    </PageTransition>
  );
}
