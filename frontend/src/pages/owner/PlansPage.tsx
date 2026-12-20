import React, { useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, ClipboardList, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatPlanDuration } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import type { MembershipPlan, PlanType } from '../../types';

const DEFAULT_MONTHS: Record<Exclude<PlanType, 'custom'>, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  yearly: 12,
};

export function PlansPage() {
  const { settings } = useAuth();
  const currency = settings?.currency || 'INR';

  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deleting, setDeleting] = useState<MembershipPlan | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    plan_type: 'monthly' as PlanType,
    duration_days: '30',
    price: '',
    is_active: true,
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ plans: MembershipPlan[] }>('/api/plans');
      setPlans(res.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      plan_type: 'monthly',
      duration_days: '30',
      price: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (plan: MembershipPlan) => {
    setEditing(plan);
    setForm({
      name: plan.name,
      description: plan.description || '',
      plan_type: plan.plan_type,
      duration_days: String(plan.duration_days || 30),
      price: String(plan.price),
      is_active: plan.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        plan_type: form.plan_type,
        duration_months: form.plan_type === 'custom' ? null : DEFAULT_MONTHS[form.plan_type],
        duration_days: form.plan_type === 'custom' ? Number(form.duration_days) : null,
        price: Number(form.price),
        is_active: form.is_active,
      };
      if (editing) {
        await apiRequest(`/api/plans/${editing.id}`, { method: 'PATCH', body: payload });
        setToast('Membership plan updated.');
      } else {
        await apiRequest('/api/plans', { method: 'POST', body: payload });
        setToast('Membership plan created.');
      }
      setTimeout(() => setToast(''), 3500);
      setModalOpen(false);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/plans/${deleting.id}`, {
        method: 'DELETE',
      });
      setToast(res.message);
      setTimeout(() => setToast(''), 4000);
      setDeleting(null);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove plan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Membership Plans</h1>
          <p className="text-sm text-slate-500">
            Configure monthly, quarterly, half-yearly, yearly, or custom duration plans
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          New Plan
        </button>
      </div>

      {toast && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {toast}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Spinner label="Loading plans..." />
      ) : plans.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No membership plans yet"
          description="Create at least one plan so members can register through your QR code."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" /> Create First Plan
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className={`card flex flex-col justify-between p-5 ${!plan.is_active ? 'opacity-70' : ''}`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">{plan.name}</h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      plan.is_active ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {plan.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {formatCurrency(plan.price, currency)}
                </p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                  {plan.plan_type.replace('_', ' ')} ·{' '}
                  {formatPlanDuration(plan.plan_type, plan.duration_months, plan.duration_days)}
                </p>
                {plan.description && (
                  <p className="mt-3 text-sm text-slate-600">{plan.description}</p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(plan)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(plan)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Membership Plan' : 'Create Membership Plan'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label-text">Plan name *</label>
            <input
              required
              className="input-field"
              placeholder="e.g. Monthly Basic"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Plan type *</label>
              <select
                className="input-field"
                value={form.plan_type}
                onChange={(e) => setForm({ ...form, plan_type: e.target.value as PlanType })}
              >
                <option value="monthly">Monthly (1 month)</option>
                <option value="quarterly">Quarterly (3 months)</option>
                <option value="half_yearly">Half-Yearly (6 months)</option>
                <option value="yearly">Yearly (12 months)</option>
                <option value="custom">Custom Duration (days)</option>
              </select>
            </div>

            <div>
              <label className="label-text">Fee ({currency}) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                className="input-field"
                placeholder="1200"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
          </div>

          {form.plan_type === 'custom' && (
            <div>
              <label className="label-text">Duration in days *</label>
              <input
                type="number"
                required
                min="1"
                max="3650"
                className="input-field"
                placeholder="45"
                value={form.duration_days}
                onChange={(e) => setForm({ ...form, duration_days: e.target.value })}
              />
            </div>
          )}

          <div>
            <label className="label-text">Description (optional)</label>
            <textarea
              rows={2}
              className="input-field"
              placeholder="What's included in this plan"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-600"
            />
            Show this plan on the public member registration form
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? 'Saving...' : editing ? 'Save Changes' : 'Create Plan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Remove Membership Plan?"
        message={`If "${deleting?.name}" is already linked to member histories, it will be deactivated instead of deleted so your records stay accurate.`}
        confirmLabel="Remove"
        danger
        loading={busy}
      />
    </div>
  );
}
