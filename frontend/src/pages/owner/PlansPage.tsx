import React, { useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, ClipboardList, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatPlanDuration } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageTransition, TableSkeleton } from '../../components/ui/Motion';
import type { MembershipPlan, PlanType } from '../../types';

const DEFAULT_MONTHS: Record<Exclude<PlanType, 'custom'>, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  yearly: 12,
};

export function PlansPage() {
  const { settings } = useAuth();
  const { notify } = useToast();
  const currency = settings?.currency || 'INR';

  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
        notify('Membership plan updated.');
      } else {
        await apiRequest('/api/plans', { method: 'POST', body: payload });
        notify('Membership plan created.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save plan.', 'error');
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
      notify(res.message);
      setDeleting(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove plan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">Membership Plans</h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Configure monthly, quarterly, half-yearly, yearly, or custom duration plans
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4 text-[#A6D957]" />
          New Plan
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={4} />
      ) : plans.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No membership plans yet"
          description="Create at least one plan so members can register through your QR code."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4 text-[#A6D957]" /> Create First Plan
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`card flex flex-col justify-between p-5 transition hover:border-[#CFD9CC] ${
                !plan.is_active ? 'opacity-70' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#17251D]">{plan.name}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      plan.is_active
                        ? 'bg-[#A6D957]/30 text-[#17251D]'
                        : 'bg-[#F4F7F2] text-[#68756B]'
                    }`}
                  >
                    {plan.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="mt-2 font-display text-3xl font-extrabold text-[#17251D] tabular-nums">
                  {formatCurrency(plan.price, currency)}
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-[#68756B]">
                  {plan.plan_type.replace('_', ' ')} ·{' '}
                  {formatPlanDuration(plan.plan_type, plan.duration_months, plan.duration_days)}
                </p>
                {plan.description && (
                  <p className="mt-3 text-sm leading-relaxed text-[#68756B]">{plan.description}</p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#E5EBE3] pt-3.5">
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
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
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

          <label className="flex items-center gap-2 text-sm text-[#17251D]">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-[#CFD9CC] text-[#17251D] focus:ring-[#A6D957]"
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
    </PageTransition>
  );
}
