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
  Shield,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import type { AccessCodeRecord, AccessCodeStatus, Gym } from '../../types';

export function SuperAdminPage() {
  const { user, signOut } = useAuth();
  const [tab, setTab] = useState<'codes' | 'gyms'>('codes');

  const [codes, setCodes] = useState<AccessCodeRecord[]>([]);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Generate code form
  const [expiresHours, setExpiresHours] = useState<'24' | '72' | '168'>('24');
  const [note, setNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [freshCode, setFreshCode] = useState<string | null>(null);
  const [copiedFresh, setCopiedFresh] = useState(false);
  const [codeFilter, setCodeFilter] = useState<'all' | AccessCodeStatus>('all');

  // Revoke / Suspend modals
  const [revoking, setRevoking] = useState<AccessCodeRecord | null>(null);
  const [suspending, setSuspending] = useState<Gym | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [busy, setBusy] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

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
      showToast('Access code revoked.');
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not revoke code.');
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
      showToast(res.message);
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to activate gym.');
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
      showToast(res.message);
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update gym.');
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
      showToast(res.message);
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to suspend gym.');
    } finally {
      setBusy(false);
    }
  };

  const filteredCodes =
    codeFilter === 'all' ? codes : codes.filter((c) => c.status === codeFilter);

  const pendingGymsCount = gyms.filter(
    (g) => g.status === 'pending_approval' || g.status === 'pending_payment'
  ).length;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-600 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">FitFlow Super Admin</h1>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void loadAll()} className="btn-secondary text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button type="button" onClick={() => void signOut()} className="btn-secondary text-xs">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('codes')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === 'codes'
                ? 'bg-green-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Access Codes
          </button>

          <button
            type="button"
            onClick={() => setTab('gyms')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === 'gyms'
                ? 'bg-green-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Gyms & Activation
            {pendingGymsCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">
                {pendingGymsCount}
              </span>
            )}
          </button>
        </div>

        {toast && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {toast}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <Spinner label="Loading platform records..." />
        ) : tab === 'codes' ? (
          <div className="space-y-6">
            {/* Generate Access Code Card */}
            <div className="card p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Generate Private Access Code</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Codes are single-use and stored hashed. Share the generated code privately with a
                selected gym owner.
              </p>

              <form onSubmit={handleGenerateCode} className="mt-4 grid gap-3 sm:grid-cols-4 sm:items-end">
                <div>
                  <label className="label-text text-xs">Expiration</label>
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
                  <label className="label-text text-xs">Note / Gym label (optional)</label>
                  <input
                    className="input-field"
                    maxLength={150}
                    placeholder="e.g. Invited Apex Fitness Pune"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <button type="submit" disabled={generating} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {generating ? 'Generating...' : 'Generate Code'}
                </button>
              </form>

              {freshCode && (
                <div className="mt-5 rounded-xl border border-green-300 bg-green-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                        New Access Code (Shown Once)
                      </p>
                      <p className="mt-1 font-mono text-lg font-bold tracking-wider text-green-950">
                        {freshCode}
                      </p>
                      <p className="mt-1 text-xs text-green-800">
                        Copy this code now — only its cryptographic hash is stored in the database.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(freshCode);
                        setCopiedFresh(true);
                      }}
                      className="btn-primary"
                    >
                      {copiedFresh ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedFresh ? 'Copied' : 'Copy Code'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Code Filter + Table */}
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Access Codes ({filteredCodes.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'unused', 'used', 'expired', 'revoked'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCodeFilter(st)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                        codeFilter === st
                          ? 'bg-green-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCodes.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  No access codes match this filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Note / Window</th>
                        <th className="px-4 py-3">Created</th>
                        <th className="px-4 py-3">Expires</th>
                        <th className="px-4 py-3">Redeemed By</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCodes.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <StatusBadge status={c.status} />
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{c.note || '—'}</p>
                            <p className="text-xs text-slate-500">
                              Valid for {c.expires_in_hours === 24 ? '24 hours' : `${c.expires_in_hours / 24} days`}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateTime(c.created_at)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateTime(c.expires_at)}
                          </td>
                          <td className="px-4 py-3">
                            {c.redeemed_gym || c.redeemed_owner ? (
                              <div>
                                <p className="font-medium text-slate-900">
                                  {c.redeemed_gym?.name || 'Gym'}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {c.redeemed_owner?.full_name} ({c.redeemed_owner?.email})
                                </p>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Not redeemed</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {c.status === 'unused' ? (
                              <button
                                type="button"
                                onClick={() => setRevoking(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                              >
                                <Ban className="h-3.5 w-3.5" /> Revoke
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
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
          /* Gyms & Activation Tab */
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Registered Gyms ({gyms.length})
              </h2>
            </div>

            {gyms.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No gyms registered yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Gym & Slug</th>
                      <th className="px-4 py-3">Owner Contact</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Created</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gyms.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{g.name}</p>
                          <p className="font-mono text-xs text-slate-500">/join/{g.slug}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800">{g.owner_email}</p>
                          <p className="text-xs text-slate-500">{g.phone || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={g.status} />
                          {g.suspended_reason && (
                            <p className="mt-1 text-xs text-red-600">{g.suspended_reason}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatDateTime(g.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {g.status !== 'active' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleActivateGym(g)}
                                className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Activate
                              </button>
                            )}
                            {g.status === 'pending_approval' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePendingPaymentGym(g)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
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
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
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
