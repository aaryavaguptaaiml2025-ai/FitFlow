import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  RefreshCw,
  Trash2,
  Ban,
  CheckCircle2,
  Phone,
  Mail,
  ExternalLink,
  Copy,
  MessageCircle,
  Camera,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import {
  buildWhatsAppReminderUrl,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPlanDuration,
  todayISO,
} from '../../lib/format';
import { resizeAndStripImage } from '../../lib/image';
import {
  getIndianMobileError,
  getUtrError,
  isValidIndianMobile,
  isValidUtr,
  UTR_HELPER_TEXT,
} from '../../lib/validation';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageTransition, TableSkeleton } from '../../components/ui/Motion';
import type {
  MemberRecord,
  MembershipPlan,
  MembershipRecord,
  PaymentMethod,
  PaymentRecord,
} from '../../types';

export function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { gym, settings } = useAuth();
  const { notify } = useToast();
  const currency = settings?.currency || 'INR';

  const [member, setMember] = useState<MemberRecord | null>(null);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBlockedOpen, setDeleteBlockedOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const [editForm, setEditForm] = useState({ full_name: '', phone: '', email: '', notes: '' });
  const [renewForm, setRenewForm] = useState({
    plan_id: '',
    start_date: todayISO(),
    payment_status: 'paid' as 'paid' | 'pending',
    payment_method: 'cash' as PaymentMethod,
    utr_number: '',
    notes: '',
  });

  const load = async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [detail, planRes] = await Promise.all([
        apiRequest<{
          member: MemberRecord;
          memberships: MembershipRecord[];
          payments: PaymentRecord[];
        }>(`/api/members/${id}`),
        apiRequest<{ plans: MembershipPlan[] }>('/api/plans'),
      ]);
      setMember(detail.member);
      setMemberships(detail.memberships);
      setPayments(detail.payments);
      setEditForm({
        full_name: detail.member.full_name,
        phone: detail.member.phone,
        email: detail.member.email || '',
        notes: detail.member.notes || '',
      });
      const activePlans = planRes.plans.filter((p) => p.is_active);
      setPlans(activePlans);
      if (activePlans.length > 0 && !renewForm.plan_id) {
        setRenewForm((prev) => ({ ...prev, plan_id: activePlans[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load member profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  const editPhoneError = getIndianMobileError(editForm.phone);
  const canSaveEdit = !busy && isValidIndianMobile(editForm.phone);
  const renewUtrError =
    renewForm.payment_method !== 'cash' ? getUtrError(renewForm.utr_number, false) : '';
  const canSubmitRenew =
    !busy &&
    (renewForm.payment_method === 'cash' || isValidUtr(renewForm.utr_number, false));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !isValidIndianMobile(editForm.phone)) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, {
        method: 'PATCH',
        body: { ...editForm, email: editForm.email || null, notes: editForm.notes || null },
      });
      setEditOpen(false);
      notify('Member information updated.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update member.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async () => {
    if (!id || !member) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, {
        method: 'PATCH',
        body: { is_active: !member.is_active },
      });
      notify(member.is_active ? 'Member deactivated / suspended.' : 'Member reactivated.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (renewForm.payment_method !== 'cash' && !isValidUtr(renewForm.utr_number, false)) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/members/${id}/renew`, {
        method: 'POST',
        body: {
          ...renewForm,
          utr_number: renewForm.utr_number || null,
          notes: renewForm.notes || null,
        },
      });
      setRenewOpen(false);
      notify(res.message);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Renewal failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const hasProtectedPayments = payments.some(
    (p) => p.status === 'paid' || p.status === 'pending_verification'
  );

  const handleDeactivate = async () => {
    if (!id || !member || !member.is_active) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, {
        method: 'PATCH',
        body: { is_active: false },
      });
      setDeleteBlockedOpen(false);
      notify('Member deactivated / suspended.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to deactivate member.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !id) return;
    setPhotoBusy(true);
    try {
      const processed = await resizeAndStripImage(file, 800);
      const fd = new FormData();
      fd.append('photo', processed);
      await apiRequest(`/api/members/${id}/photo`, {
        method: 'POST',
        formData: fd,
      });
      notify('Member photo updated.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to upload photo.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!id || !member?.photo_url) return;
    setPhotoBusy(true);
    try {
      await apiRequest(`/api/members/${id}/photo`, { method: 'DELETE' });
      notify('Member photo removed.');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove photo.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDeleteClick = () => {
    if (hasProtectedPayments) {
      setDeleteBlockedOpen(true);
      return;
    }
    setDeleteOpen(true);
  };

  const handleDelete = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, { method: 'DELETE' });
      notify('Member deleted permanently.');
      navigate('/members');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDeleteOpen(false);
        setDeleteBlockedOpen(true);
        void load();
      } else {
        notify(err instanceof Error ? err.message : 'Failed to delete member.', 'error');
      }
      setBusy(false);
    }
  };

  if (loading) return <TableSkeleton rows={5} />;
  if (error || !member) {
    return (
      <div className="card p-6 text-center">
        <p className="text-sm text-[#DC2626]">{error || 'Member not found.'}</p>
        <Link to="/members" className="btn-secondary mt-4">
          Back to Members
        </Link>
      </div>
    );
  }

  const reminderMembership =
    memberships.find((ms) => ms.status === 'expiring_soon' || ms.status === 'expired') ??
    memberships[0];
  const whatsappReminderUrl =
    member.current_status === 'expiring_soon' || member.current_status === 'expired'
      ? buildWhatsAppReminderUrl({
          phone: member.phone,
          memberName: member.full_name,
          gymName: gym?.name || 'our gym',
          endDate: reminderMembership?.end_date,
          status: member.current_status,
        })
      : null;

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/members"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#68756B] hover:text-[#17251D]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {whatsappReminderUrl && (
            <a
              href={whatsappReminderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-[#15803D] transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Reminder
            </a>
          )}
          <button type="button" onClick={() => setRenewOpen(true)} className="btn-primary">
            <RefreshCw className="h-4 w-4 text-[#A6D957]" />
            Renew / Change Plan
          </button>
          <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary">
            <Edit3 className="h-4 w-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => void handleToggleActive()}
            disabled={busy}
            className="btn-secondary"
          >
            {member.is_active ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {member.is_active ? 'Deactivate' : 'Reactivate'}
          </button>
          <button
            type="button"
            onClick={handleDeleteClick}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex flex-col items-center gap-2">
              {member.photo_url ? (
                <button
                  type="button"
                  onClick={() => setPreviewImg(member.photo_url!)}
                  className="group relative overflow-hidden rounded-2xl border border-[#E5EBE3]"
                  title="Click to enlarge photo"
                >
                  <img
                    src={member.photo_url}
                    alt={member.full_name}
                    className="h-20 w-20 object-cover transition group-hover:scale-105"
                  />
                </button>
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#E5EBE3] bg-[#F4F7F2] font-display text-lg font-bold text-[#17251D]">
                  {member.full_name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <label className="cursor-pointer rounded-lg border border-[#E5EBE3] bg-white px-2 py-1 text-[11px] font-semibold text-[#17251D] hover:bg-[#F4F7F2]">
                  <Camera className="mr-1 inline h-3 w-3" />
                  {photoBusy ? '...' : member.photo_url ? 'Replace' : 'Add photo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={photoBusy}
                    onChange={(e) => void handlePhotoUpload(e)}
                  />
                </label>
                {member.photo_url && (
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => void handleRemovePhoto()}
                    className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-55"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-extrabold text-[#17251D]">
                  {member.full_name}
                </h1>
                <StatusBadge status={member.current_status} />
              </div>
              <p className="mt-1 font-mono text-xs text-[#68756B]">ID: {member.member_code}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-[#17251D]">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-[#68756B]" />
                  {member.phone}
                </span>
                {member.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-[#68756B]" />
                    {member.email}
                  </span>
                )}
              </div>
              {member.notes && (
                <p className="mt-3 rounded-xl bg-[#F4F7F2] px-3.5 py-2.5 text-xs text-[#68756B]">
                  {member.notes}
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-[#F4F7F2] px-4 py-2.5 text-right text-xs text-[#68756B]">
            <p>Joined on</p>
            <p className="mt-0.5 text-sm font-bold text-[#17251D]">{formatDate(member.created_at)}</p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-[#E5EBE3] px-5 py-4">
          <h2 className="font-display text-sm font-bold text-[#17251D]">Membership History</h2>
        </div>
        {memberships.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[#68756B]">No memberships recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                <tr>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Fee</th>
                  <th className="px-5 py-3">Start Date</th>
                  <th className="px-5 py-3">Expiry Date</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE3]">
                {memberships.map((ms) => (
                  <tr key={ms.id} className="hover:bg-[#F4F7F2]/50">
                    <td className="px-5 py-3.5 font-semibold text-[#17251D]">
                      {ms.plan_name_snapshot}
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      {formatCurrency(ms.fee_snapshot, currency)}
                    </td>
                    <td className="px-5 py-3.5 text-[#68756B]">{formatDate(ms.start_date)}</td>
                    <td className="px-5 py-3.5 font-semibold text-[#17251D]">
                      {formatDate(ms.end_date)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#68756B]">
                      {ms.is_renewal ? 'Renewal' : 'Initial'}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={ms.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-[#E5EBE3] px-5 py-4">
          <h2 className="font-display text-sm font-bold text-[#17251D]">Payment History</h2>
        </div>
        {payments.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[#68756B]">No payments recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">UTR / Ref</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Proof / Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE3]">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F4F7F2]/50">
                    <td className="px-5 py-3.5 text-xs text-[#68756B]">
                      {formatDateTime(p.created_at)}
                    </td>
                    <td className="px-5 py-3.5">{p.membership_plans?.name || '—'}</td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-5 py-3.5 text-xs uppercase text-[#68756B]">
                      {p.payment_method.replace('_', ' ')}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-mono text-xs">{p.utr_number || '—'}</span>
                      {p.rejection_reason && (
                        <p className="mt-0.5 text-xs text-[#DC2626]">
                          Reason: {p.rejection_reason}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        {p.screenshot_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(p.screenshot_url!)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Proof
                          </button>
                        )}
                        {p.submission_token && (p.status === 'pending' || p.status === 'rejected') && (
                          <button
                            type="button"
                            onClick={() => {
                              const link = `${window.location.origin}/pay/${p.submission_token}`;
                              void navigator.clipboard.writeText(link);
                              notify('Member payment link copied.');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#68756B] hover:text-[#17251D]"
                          >
                            <Copy className="h-3.5 w-3.5" /> Pay link
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Member">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="label-text">Full name *</label>
            <input
              required
              className="input-field"
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">Mobile number *</label>
            <input
              required
              type="tel"
              className="input-field"
              placeholder="10-digit Indian mobile (e.g. 9876543210)"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
            {editPhoneError && (
              <p className="mt-1 text-xs font-medium text-[#DC2626]">{editPhoneError}</p>
            )}
          </div>
          <div>
            <label className="label-text">Email</label>
            <input
              type="email"
              className="input-field"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">Notes</label>
            <textarea
              rows={3}
              className="input-field"
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={!canSaveEdit} className="btn-primary">
              {busy ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={renewOpen}
        onClose={() => setRenewOpen(false)}
        title="Renew or Change Membership Plan"
        subtitle="If the member has active days left, renewal starts the day after their current plan expires."
      >
        <form onSubmit={handleRenew} className="space-y-4">
          <div>
            <label className="label-text">Select plan *</label>
            <select
              required
              className="input-field"
              value={renewForm.plan_id}
              onChange={(e) => setRenewForm({ ...renewForm, plan_id: e.target.value })}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatPlanDuration(p.plan_type, p.duration_months, p.duration_days)}) —{' '}
                  {formatCurrency(p.price, currency)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Requested start date *</label>
            <input
              type="date"
              required
              className="input-field"
              value={renewForm.start_date}
              onChange={(e) => setRenewForm({ ...renewForm, start_date: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Payment status</label>
              <select
                className="input-field"
                value={renewForm.payment_status}
                onChange={(e) =>
                  setRenewForm({ ...renewForm, payment_status: e.target.value as 'paid' | 'pending' })
                }
              >
                <option value="paid">Paid & Verified</option>
                <option value="pending">Pending Payment (share UPI link)</option>
              </select>
            </div>
            <div>
              <label className="label-text">Method</label>
              <select
                className="input-field"
                value={renewForm.payment_method}
                onChange={(e) =>
                  setRenewForm({ ...renewForm, payment_method: e.target.value as PaymentMethod })
                }
              >
                <option value="cash">Cash</option>
                <option value="upi_qr">UPI QR</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          {renewForm.payment_method !== 'cash' && (
            <div>
              <label className="label-text">UTR / Reference (optional)</label>
              <input
                inputMode="numeric"
                className="input-field font-mono"
                placeholder="12-digit UTR (e.g. 412345678901)"
                value={renewForm.utr_number}
                onChange={(e) => setRenewForm({ ...renewForm, utr_number: e.target.value })}
              />
              {renewUtrError ? (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">{renewUtrError}</p>
              ) : (
                <p className="mt-1 text-xs text-[#68756B]">{UTR_HELPER_TEXT}</p>
              )}
            </div>
          )}
          <div>
            <label className="label-text">Notes (optional)</label>
            <textarea
              rows={2}
              className="input-field"
              value={renewForm.notes}
              onChange={(e) => setRenewForm({ ...renewForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRenewOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={!canSubmitRenew} className="btn-primary">
              {busy ? 'Processing...' : 'Create Renewal'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Member Permanently?"
        message={`This will permanently remove ${member.full_name} and all their membership and payment records. If you only want to pause access, use Deactivate instead.`}
        confirmLabel="Delete Member"
        danger
        loading={busy}
      />

      <Modal
        open={deleteBlockedOpen}
        onClose={() => setDeleteBlockedOpen(false)}
        title="Cannot Delete Member"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm leading-relaxed text-[#68756B]">
          <strong className="text-[#17251D]">{member.full_name}</strong> has paid or pending
          verification payment records. Permanent deletion is blocked so your payment history stays
          intact.
          {member.is_active
            ? ' You can deactivate this member instead to pause their gym access.'
            : ' This member is already deactivated.'}
        </p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setDeleteBlockedOpen(false)}
            className="btn-secondary"
            disabled={busy}
          >
            Close
          </button>
          {member.is_active && (
            <button
              type="button"
              onClick={() => void handleDeactivate()}
              className="btn-primary"
              disabled={busy}
            >
              <Ban className="h-4 w-4 text-[#A6D957]" />
              {busy ? 'Deactivating...' : 'Deactivate Instead'}
            </button>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title="Payment Screenshot"
        maxWidthClass="max-w-xl"
      >
        {previewImg && (
          <img
            src={previewImg}
            alt="Payment proof"
            className="mx-auto max-h-[70vh] rounded-xl object-contain"
          />
        )}
      </Modal>
    </PageTransition>
  );
}
