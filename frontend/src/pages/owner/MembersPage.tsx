import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, Users, Eye, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  calculatePreviewEndDate,
  formatCurrency,
  formatDate,
  formatPlanDuration,
  todayISO,
} from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import type { MemberRecord, MembershipPlan, PaymentMethod } from '../../types';

export function MembersPage() {
  const { settings } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');

  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    notes: '',
    plan_id: '',
    start_date: todayISO(),
    initial_payment_status: 'paid' as 'paid' | 'pending',
    payment_method: 'cash' as PaymentMethod,
    utr_number: '',
    payment_notes: '',
  });

  const currency = settings?.currency || 'INR';

  const loadMembers = async (q = search, st = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('search', q.trim());
      if (st && st !== 'all') params.set('status', st);
      const res = await apiRequest<{ members: MemberRecord[] }>(`/api/members?${params.toString()}`);
      setMembers(res.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMembers(search, statusFilter);
    void apiRequest<{ plans: MembershipPlan[] }>('/api/plans')
      .then((res) => {
        const active = res.plans.filter((p) => p.is_active);
        setPlans(active);
        if (active.length > 0 && !form.plan_id) {
          setForm((prev) => ({ ...prev, plan_id: active[0].id }));
        }
      })
      .catch(() => {});
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (search.trim()) next.set('search', search.trim());
    else next.delete('search');
    setSearchParams(next);
    void loadMembers(search, statusFilter);
  };

  const selectedPlan = plans.find((p) => p.id === form.plan_id);
  const previewEndDate = selectedPlan
    ? calculatePreviewEndDate(
        form.start_date,
        selectedPlan.plan_type,
        selectedPlan.duration_months,
        selectedPlan.duration_days
      )
    : '';

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await apiRequest('/api/members', {
        method: 'POST',
        body: {
          ...form,
          email: form.email || null,
          notes: form.notes || null,
          utr_number: form.utr_number || null,
          payment_notes: form.payment_notes || null,
        },
      });
      setAddOpen(false);
      setForm({
        full_name: '',
        phone: '',
        email: '',
        notes: '',
        plan_id: plans[0]?.id || '',
        start_date: todayISO(),
        initial_payment_status: 'paid',
        payment_method: 'cash',
        utr_number: '',
        payment_notes: '',
      });
      await loadMembers(search, statusFilter);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Members</h1>
          <p className="text-sm text-slate-500">Manage gym members, search profiles, and track expiries</p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Member
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              className="input-field pl-9"
              placeholder="Search name, phone, or member ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'expiring_soon', label: 'Expiring Soon' },
              { value: 'expired', label: 'Expired' },
              { value: 'pending_payment', label: 'Pending Payment' },
              { value: 'suspended', label: 'Suspended' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  const next = new URLSearchParams(searchParams);
                  if (tab.value === 'all') next.delete('status');
                  else next.set('status', tab.value);
                  setSearchParams(next);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === tab.value
                    ? 'bg-green-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading members..." />
      ) : members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members found"
          description={
            search || statusFilter !== 'all'
              ? 'Try clearing your search or status filter.'
              : 'Add your first member manually or share your gym QR registration page.'
          }
          action={
            <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add Member
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member ID</th>
                  <th className="px-4 py-3">Name & Phone</th>
                  <th className="px-4 py-3">Current Plan</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => {
                  const expiring = m.current_status === 'expiring_soon';
                  return (
                    <tr
                      key={m.id}
                      className={`transition hover:bg-slate-50 ${expiring ? 'bg-amber-50/40' : ''}`}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700">
                        {m.member_code}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/members/${m.id}`}
                          className="font-medium text-slate-900 hover:text-green-700"
                        >
                          {m.full_name}
                        </Link>
                        <p className="text-xs text-slate-500">{m.phone}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {m.current_membership ? (
                          <>
                            <span className="font-medium">{m.current_membership.plan_name_snapshot}</span>
                            <p className="text-xs text-slate-500">
                              {formatCurrency(m.current_membership.fee_snapshot, currency)}
                            </p>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {m.current_membership ? (
                          <span className={expiring ? 'font-semibold text-amber-800' : 'text-slate-700'}>
                            {formatDate(m.current_membership.end_date)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={m.current_status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/members/${m.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Member"
        subtitle="Create a member profile and assign an initial membership plan"
        maxWidthClass="max-w-xl"
      >
        {plans.length === 0 ? (
          <div className="space-y-3 py-4 text-center">
            <p className="text-sm text-slate-600">
              You need at least one active membership plan before adding members.
            </p>
            <Link to="/plans" className="btn-primary">
              Create Membership Plan
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAddMember} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Full name *</label>
                <input
                  required
                  className="input-field"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Mobile number *</label>
                <input
                  required
                  className="input-field"
                  placeholder="+91 9876543210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Email (optional)</label>
                <input
                  type="email"
                  className="input-field"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Membership plan *</label>
                <select
                  required
                  className="input-field"
                  value={form.plan_id}
                  onChange={(e) => setForm({ ...form, plan_id: e.target.value })}
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatPlanDuration(p.plan_type, p.duration_months, p.duration_days)}) —{' '}
                      {formatCurrency(p.price, currency)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Start date *</label>
                <input
                  type="date"
                  required
                  className="input-field"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label-text">Calculated expiry date</label>
                <input readOnly className="input-field bg-slate-50" value={formatDate(previewEndDate)} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Initial payment status</label>
                <select
                  className="input-field"
                  value={form.initial_payment_status}
                  onChange={(e) =>
                    setForm({ ...form, initial_payment_status: e.target.value as 'paid' | 'pending' })
                  }
                >
                  <option value="paid">Already Paid (verified by owner)</option>
                  <option value="pending">Pending Payment</option>
                </select>
              </div>
              <div>
                <label className="label-text">Payment method</label>
                <select
                  className="input-field"
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })}
                >
                  <option value="cash">Cash</option>
                  <option value="upi_qr">UPI QR</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            {form.payment_method !== 'cash' && (
              <div>
                <label className="label-text">UTR / Reference number (optional)</label>
                <input
                  className="input-field font-mono"
                  placeholder="Enter transaction reference"
                  value={form.utr_number}
                  onChange={(e) => setForm({ ...form, utr_number: e.target.value })}
                />
              </div>
            )}

            <div>
              <label className="label-text">Notes (optional)</label>
              <textarea
                rows={2}
                className="input-field"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            {selectedPlan && (
              <div className="flex items-center justify-between rounded-lg bg-green-50 px-4 py-2.5 text-sm">
                <span className="text-green-800">Membership fee</span>
                <span className="font-bold text-green-900">
                  {formatCurrency(selectedPlan.price, currency)}
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAddOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving...' : 'Save Member'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
