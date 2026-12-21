import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Building2,
  Plus,
  Copy,
  Check,
  Ban,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  RefreshCw,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { StatusBadge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { DashboardSkeleton, PageTransition } from '../../components/ui/Motion';
import type { AccessCodeRecord, AccessCodeStatus, Gym } from '../../types';

export function SuperAdminPage() {
  const { user, signOut } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState<'codes' | 'gyms'>('codes');

  const [codes, setCodes] = useState<AccessCodeRecord[]>([]);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Generate code form
  const [expiresHours, setExpiresHours] = useState<'24' | '72' | '168'>('24');
  const [note, setNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [freshCode, setFreshCode] = useState<string | null>(null);
  const [copiedFresh, setCopiedFresh] = useState(false);
  const [codeFilter, setCodeFilter] = useState<'all' | AccessCodeStatus>('all');
  const [gymFilter, setGymFilter] = useState<'all' | 'pending' | 'active' | 'suspended'>('all');

  // Revoke / Suspend modals
  const [revoking, setRevoking] = useState<AccessCodeRecord | null>(null);
  const [suspending, setSuspending] = useState<Gym | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [codesRes, gymsRes] = await Promise.all([
        apiRequest<{ access_codes: AccessCodeRecord[] }>('/api/super-admin/access-codes'),
        apiRequest<{ gyms: Gym[] }>('/api/super-admin/gyms'),
      ]);
      setCodes(codesRes.access_codes);
      setGyms(gymsRes.gyms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Super Admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError('');
    try {
      const res = await apiRequest<{
        plain_code: string;
        access_code: AccessCodeRecord;
      }>('/api/super-admin/access-codes', {
        method: 'POST',
        body: {
          expires_in_hours: Number(expiresHours),
          note: note.trim() || null,
        },
      });
      setFreshCode(res.plain_code);
      setCopiedFresh(false);
      setNote('');
      notify('New private access code generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate access code.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await apiRequest(`/api/super-admin/access-codes/${revoking.id}/revoke`, {
        method: 'POST',
      });
      setRevoking(null);
      notify('Access code revoked.');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not revoke code.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateGym = async (gym: Gym) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/super-admin/gyms/${gym.id}/activate`, {
        method: 'POST',
      });
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to activate gym.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePendingPaymentGym = async (gym: Gym) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/super-admin/gyms/${gym.id}/pending-payment`,
        { method: 'POST' }
      );
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update gym.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSuspendGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspending) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/super-admin/gyms/${suspending.id}/suspend`,
        {
          method: 'POST',
          body: { reason: suspendReason.trim() },
        }
      );
      setSuspending(null);
      setSuspendReason('');
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to suspend gym.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const totalGyms = gyms.length;
  const activeGyms = gyms.filter((g) => g.status === 'active' && g.is_active).length;
  const pendingGyms = gyms.filter(
    (g) => g.status === 'pending_approval' || g.status === 'pending_payment'
  ).length;
  const suspendedGyms = gyms.filter((g) => g.status === 'suspended').length;

  const filteredCodes =
    codeFilter === 'all' ? codes : codes.filter((c) => c.status === codeFilter);

  const filteredGyms = gyms.filter((g) => {
    if (gymFilter === 'all') return true;
    if (gymFilter === 'pending') {
      return g.status === 'pending_approval' || g.status === 'pending_payment';
    }
    if (gymFilter === 'active') return g.status === 'active' && g.is_active;
    return g.status === 'suspended';
  });

  return (
    <div className="min-h-screen bg-[#F4F7F2]">
      <header className="sticky top-0 z-20 border-b border-[#E5EBE3] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <FitFlowLogo variant="wordmark" size="md" />
            <span className="hidden rounded-full bg-[#17251D] px-2.5 py-0.5 text-[11px] font-bold text-[#A6D957] sm:inline-block">
              Super Admin
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs font-medium text-[#68756B] md:inline">
              {user?.email}
            </span>
            <button type="button" onClick={() => void loadAll()} className="btn-secondary px-3 py-1.5 text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button type="button" onClick={() => void signOut()} className="btn-secondary px-3 py-1.5 text-xs">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        <PageTransition className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#17251D]">
              Platform Administration
            </h1>
            <p className="mt-0.5 text-sm text-[#68756B]">
              Distribute private invite codes, approve gym payments, and manage tenant activation
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
              {error}
            </div>
          )}

          {loading ? (
            <DashboardSkeleton />
          ) : (
            <>
              {/* Platform KPIs */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Total Gyms"
                  value={totalGyms}
                  numericValue={totalGyms}
                  subtext={`${codes.filter((c) => c.status === 'unused').length} unused invite codes`}
                  icon={Building2}
                  tone="slate"
                />
                <StatCard
                  label="Active Gyms"
                  value={activeGyms}
                  numericValue={activeGyms}
                  subtext="Live dashboards & QR"
                  icon={ShieldCheck}
                  tone="green"
                  delay={0.04}
                />
                <StatCard
                  label="Pending Gyms"
                  value={pendingGyms}
                  numericValue={pendingGyms}
                  subtext="Awaiting payment / approval"
                  icon={Clock}
                  tone="amber"
                  delay={0.08}
                />
                <StatCard
                  label="Suspended Gyms"
                  value={suspendedGyms}
                  numericValue={suspendedGyms}
                  subtext="Access locked"
                  icon={AlertTriangle}
                  tone="red"
                  delay={0.12}
                />
              </div>

              {/* Navigation Tabs */}
              <div className="flex flex-wrap gap-2 border-b border-[#E5EBE3] pb-3">
                <button
                  type="button"
                  onClick={() => setTab('codes')}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    tab === 'codes'
                      ? 'bg-[#17251D] text-white shadow-sm'
                      : 'border border-[#E5EBE3] bg-white text-[#68756B] hover:text-[#17251D]'
                  }`}
                >
                  <KeyRound className={`h-4 w-4 ${tab === 'codes' ? 'text-[#A6D957]' : ''}`} />
                  Access Codes
                </button>

                <button
                  type="button"
                  onClick={() => setTab('gyms')}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    tab === 'gyms'
                      ? 'bg-[#17251D] text-white shadow-sm'
                      : 'border border-[#E5EBE3] bg-white text-[#68756B] hover:text-[#17251D]'
                  }`}
                >
                  <Building2 className={`h-4 w-4 ${tab === 'gyms' ? 'text-[#A6D957]' : ''}`} />
                  Gyms & Activation
                  {pendingGyms > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        tab === 'gyms'
                          ? 'bg-[#A6D957] text-[#17251D]'
                          : 'bg-amber-100 text-[#D97706]'
                      }`}
                    >
                      {pendingGyms}
                    </span>
                  )}
                </button>
              </div>

              {tab === 'codes' ? (
                <div className="space-y-6">
                  <div className="card p-6">
                    <h2 className="font-display text-base font-bold text-[#17251D]">
                      Generate Private Access Code
                    </h2>
                    <p className="mt-0.5 text-xs text-[#68756B]">
                      Cryptographically random single-use codes. Only SHA-256 hashes are persisted.
                    </p>

                    <form
                      onSubmit={handleGenerateCode}
                      className="mt-4 grid gap-3 sm:grid-cols-4 sm:items-end"
                    >
                      <div>
                        <label className="label-text">Expiration</label>
                        <select
                          className="input-field"
                          value={expiresHours}
                          onChange={(e) => setExpiresHours(e.target.value as '24' | '72' | '168')}
                        >
                          <option value="24">24 Hours</option>
                          <option value="72">3 Days (72 Hours)</option>
                          <option value="168">7 Days (168 Hours)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="label-text">Note / Gym label (optional)</label>
                        <input
                          className="input-field"
                          maxLength={150}
                          placeholder="e.g. Invited Apex Fitness Pune"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                        />
                      </div>

                      <button type="submit" disabled={generating} className="btn-primary">
                        <Plus className="h-4 w-4 text-[#A6D957]" />
                        {generating ? 'Generating...' : 'Generate Code'}
                      </button>
                    </form>

                    {freshCode && (
                      <div className="mt-5 rounded-2xl border border-[#A6D957] bg-[#A6D957]/15 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#17251D]">
                              New Access Code (Shown Once)
                            </p>
                            <p className="mt-1 font-mono text-lg font-extrabold tracking-wider text-[#17251D]">
                              {freshCode}
                            </p>
                            <p className="mt-1 text-xs text-[#68756B]">
                              Copy and share privately — plaintext codes are never stored.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(freshCode);
                              setCopiedFresh(true);
                              notify('Access code copied to clipboard.');
                            }}
                            className="btn-primary"
                          >
                            {copiedFresh ? (
                              <Check className="h-4 w-4 text-[#A6D957]" />
                            ) : (
                              <Copy className="h-4 w-4 text-[#A6D957]" />
                            )}
                            {copiedFresh ? 'Copied' : 'Copy Code'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE3] px-5 py-4">
                      <h2 className="font-display text-sm font-bold text-[#17251D]">
                        Access Codes ({filteredCodes.length})
                      </h2>
                      <div className="flex flex-wrap gap-1.5">
                        {(['all', 'unused', 'used', 'expired', 'revoked'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setCodeFilter(st)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                              codeFilter === st
                                ? 'bg-[#17251D] text-white'
                                : 'bg-[#F4F7F2] text-[#68756B] hover:text-[#17251D]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredCodes.length === 0 ? (
                      <p className="px-5 py-10 text-center text-sm text-[#68756B]">
                        No access codes match this filter.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                            <tr>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3">Note / Window</th>
                              <th className="px-4 py-3">Created</th>
                              <th className="px-4 py-3">Expires</th>
                              <th className="px-4 py-3">Redeemed By</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5EBE3]">
                            {filteredCodes.map((c) => (
                              <tr key={c.id} className="hover:bg-[#F4F7F2]/50">
                                <td className="px-4 py-3.5">
                                  <StatusBadge status={c.status} />
                                </td>
                                <td className="px-4 py-3.5">
                                  <p className="font-semibold text-[#17251D]">{c.note || '—'}</p>
                                  <p className="text-xs text-[#68756B]">
                                    Valid for{' '}
                                    {c.expires_in_hours === 24
                                      ? '24 hours'
                                      : `${c.expires_in_hours / 24} days`}
                                  </p>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-[#68756B]">
                                  {formatDateTime(c.created_at)}
                                </td>
                                <td className="px-4 py-3.5 text-xs text-[#68756B]">
                                  {formatDateTime(c.expires_at)}
                                </td>
                                <td className="px-4 py-3.5">
                                  {c.redeemed_gym || c.redeemed_owner ? (
                                    <div>
                                      <p className="font-semibold text-[#17251D]">
                                        {c.redeemed_gym?.name || 'Gym'}
                                      </p>
                                      <p className="text-xs text-[#68756B]">
                                        {c.redeemed_owner?.full_name} ({c.redeemed_owner?.email})
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-[#68756B]">Not redeemed</span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  {c.status === 'unused' ? (
                                    <button
                                      type="button"
                                      onClick={() => setRevoking(c)}
                                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                                    >
                                      <Ban className="h-3.5 w-3.5" /> Revoke
                                    </button>
                                  ) : (
                                    <span className="text-xs text-[#68756B]">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE3] px-5 py-4">
                    <h2 className="font-display text-sm font-bold text-[#17251D]">
                      Registered Gyms ({filteredGyms.length})
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'pending', label: 'Pending' },
                          { id: 'active', label: 'Active' },
                          { id: 'suspended', label: 'Suspended' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setGymFilter(f.id)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            gymFilter === f.id
                              ? 'bg-[#17251D] text-white'
                              : 'bg-[#F4F7F2] text-[#68756B] hover:text-[#17251D]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredGyms.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-[#68756B]">
                      No gyms match this filter.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                          <tr>
                            <th className="px-4 py-3">Gym & Slug</th>
                            <th className="px-4 py-3">Owner Contact</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Created</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5EBE3]">
                          {filteredGyms.map((g) => (
                            <tr key={g.id} className="hover:bg-[#F4F7F2]/50">
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-[#17251D]">{g.name}</p>
                                <p className="font-mono text-xs text-[#68756B]">/join/{g.slug}</p>
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="text-[#17251D]">{g.owner_email}</p>
                                <p className="text-xs text-[#68756B]">{g.phone || '—'}</p>
                              </td>
                              <td className="px-4 py-3.5">
                                <StatusBadge status={g.status} />
                                {g.suspended_reason && (
                                  <p className="mt-1 text-xs text-[#DC2626]">
                                    {g.suspended_reason}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#68756B]">
                                {formatDateTime(g.created_at)}
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  {g.status !== 'active' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleActivateGym(g)}
                                      className="btn-accent px-3 py-1.5 text-xs"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Activate
                                    </button>
                                  )}
                                  {g.status === 'pending_approval' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handlePendingPaymentGym(g)}
                                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-[#D97706] hover:bg-amber-100"
                                    >
                                      <Clock className="h-3.5 w-3.5" /> Pending Payment
                                    </button>
                                  )}
                                  {g.status !== 'suspended' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setSuspending(g);
                                        setSuspendReason('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                                    >
                                      <AlertTriangle className="h-3.5 w-3.5" /> Suspend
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
              )}
            </>
          )}
        </PageTransition>
      </main>

      <ConfirmDialog
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        onConfirm={handleRevoke}
        title="Revoke Access Code?"
        message="Once revoked, this access code can no longer be used to register a gym account."
        confirmLabel="Revoke Code"
        danger
        loading={busy}
      />

      <Modal
        open={Boolean(suspending)}
        onClose={() => setSuspending(null)}
        title={`Suspend ${suspending?.name || 'Gym'}`}
        subtitle="Dashboard access and public member registration will be immediately blocked."
      >
        <form onSubmit={handleSuspendGym} className="space-y-4">
          <div>
            <label className="label-text">Reason *</label>
            <textarea
              required
              minLength={3}
              rows={3}
              className="input-field"
              placeholder="e.g. Subscription payment overdue"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSuspending(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-danger">
              {busy ? 'Suspending...' : 'Suspend Gym'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
