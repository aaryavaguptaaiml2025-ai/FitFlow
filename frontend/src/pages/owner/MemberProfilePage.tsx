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
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPlanDuration,
  todayISO,
} from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Spinner } from '../../components/ui/Spinner';
import type { MemberRecord, MembershipPlan, MembershipRecord, PaymentMethod, PaymentRecord } from '../../types';

export function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency || 'INR';

  const [member, setMember] = useState<MemberRecord | null>(null);
  const [memberships, setMemberships] = useState<MembershipRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, {
        method: 'PATCH',
        body: { ...editForm, email: editForm.email || null, notes: editForm.notes || null },
      });
      setEditOpen(false);
      showToast('Member information updated.');
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update member.');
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
      showToast(member.is_active ? 'Member deactivated / suspended.' : 'Member reactivated.');
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  };

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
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
      showToast(res.message);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Renewal failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await apiRequest(`/api/members/${id}`, { method: 'DELETE' });
      navigate('/members');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete member.');
      setBusy(false);
    }
  };

  if (loading) return <Spinner label="Loading member profile..." />;
  if (error || !member) {
    return (
      <div className="card p-6 text-center">
        <p className="text-sm text-red-600">{error || 'Member not found.'}</p>
        <Link to="/members" className="btn-secondary mt-4">
          Back to Members
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/members" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setRenewOpen(true)} className="btn-primary">
            <RefreshCw className="h-4 w-4" />
            Renew / Change Plan
          </button>
          <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary">
            <Edit3 className="h-4 w-4" />
            Edit
          </button>
          <button type="button" onClick={() => void handleToggleActive()} disabled={busy} className="btn-secondary">
            {member.is_active ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {member.is_active ? 'Deactivate' : 'Reactivate'}
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {toast}
        </div>
      )}

      {/* Member Info Card */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">{member.full_name}</h1>
              <StatusBadge status={member.current_status} />
            </div>
            <p className="mt-1 font-mono text-xs text-slate-500">ID: {member.member_code}</p>
            <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-slate-400" />
                {member.phone}
              </span>
              {member.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-slate-400" />
                  {member.email}
                </span>
              )}
            </div>
            {member.notes && (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {member.notes}
              </p>
            )}
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>Joined on</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900">{formatDate(member.created_at)}</p>
          </div>
        </div>
      </div>

      {/* Membership History */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Membership History</h2>
        </div>
        {memberships.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">No memberships recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Fee</th>
                  <th className="px-5 py-3">Start Date</th>
                  <th className="px-5 py-3">Expiry Date</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {memberships.map((ms) => (
                  <tr key={ms.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{ms.plan_name_snapshot}</td>
                    <td className="px-5 py-3">{formatCurrency(ms.fee_snapshot, currency)}</td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(ms.start_date)}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">{formatDate(ms.end_date)}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {ms.is_renewal ? 'Renewal' : 'Initial'}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={ms.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Payment History</h2>
        </div>
        {payments.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">No payments recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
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
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 text-slate-600">{formatDateTime(p.created_at)}</td>
                    <td className="px-5 py-3">{p.membership_plans?.name || '—'}</td>
                    <td className="px-5 py-3 font-medium">{formatCurrency(p.amount, currency)}</td>
                    <td className="px-5 py-3 uppercase text-xs text-slate-500">{p.payment_method.replace('_', ' ')}</td>
                    <td className="px-5 py-3">
                      <span className="font-mono text-xs">{p.utr_number || '—'}</span>
                      {p.rejection_reason && (
                        <p className="mt-0.5 text-xs text-red-600">Reason: {p.rejection_reason}</p>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        {p.screenshot_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(p.screenshot_url!)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-green-700 hover:underline"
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
                              showToast('Member payment link copied to clipboard.');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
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

      {/* Edit Modal */}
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
              className="input-field"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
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
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Renew / Change Plan Modal */}
      <Modal
        open={renewOpen}
        onClose={() => setRenewOpen(false)}
        title="Renew or Change Membership Plan"
        subtitle="If the member already has active days left, the renewal automatically starts the day after their current plan expires."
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
                className="input-field font-mono"
                value={renewForm.utr_number}
                onChange={(e) => setRenewForm({ ...renewForm, utr_number: e.target.value })}
              />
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
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? 'Processing...' : 'Create Renewal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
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

      {/* Screenshot Preview Modal */}
      <Modal
        open={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title="Payment Screenshot"
        maxWidthClass="max-w-xl"
      >
        {previewImg && (
          <img src={previewImg} alt="Payment proof" className="mx-auto max-h-[70vh] rounded-lg object-contain" />
        )}
      </Modal>
    </div>
  );
}
