import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  QrCode,
  MonitorCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Plus,
  Copy,
  RefreshCw,
  ShieldBan,
  ExternalLink,
  Check,
  Download,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiRequest } from '../../lib/api';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/ui/StatCard';
import { Modal } from '../../components/ui/Modal';
import { PageTransition } from '../../components/ui/Motion';
import type { AccessDeviceRecord, AccessLogsResponse } from '../../types';

export function AccessControlPage() {
  const { gym } = useAuth();
  const { notify } = useToast();

  const [logsData, setLogsData] = useState<AccessLogsResponse | null>(null);
  const [devices, setDevices] = useState<AccessDeviceRecord[]>([]);
  const [resultFilter, setResultFilter] = useState<'all' | 'granted' | 'denied'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pair new device modal
  const [pairModalOpen, setPairModalOpen] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [creatingDevice, setCreatingDevice] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState<{
    device_name: string;
    device_id: string;
    device_secret: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [logsRes, devRes] = await Promise.all([
        apiRequest<AccessLogsResponse>(`/api/access/logs?result=${resultFilter}&limit=80`),
        apiRequest<{ devices: AccessDeviceRecord[] }>('/api/access/devices'),
      ]);
      setLogsData(logsRes);
      setDevices(devRes.devices ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load QR access data.');
    } finally {
      setLoading(false);
    }
  }, [resultFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyText = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify(`${label} copied to clipboard.`, 'success');
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      notify('Could not copy automatically. Please copy manually.', 'error');
    }
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim()) return;
    setCreatingDevice(true);
    try {
      const res = await apiRequest<{
        device: AccessDeviceRecord;
        credentials: { device_id: string; device_secret: string };
      }>('/api/access/devices', {
        method: 'POST',
        body: { device_name: newDeviceName.trim() },
      });
      setIssuedCredentials({
        device_name: res.device.device_name,
        device_id: res.credentials.device_id,
        device_secret: res.credentials.device_secret,
      });
      setNewDeviceName('');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create scanner device.', 'error');
    } finally {
      setCreatingDevice(false);
    }
  };

  const handleRevokeDevice = async (device: AccessDeviceRecord) => {
    try {
      await apiRequest(`/api/access/devices/${device.id}/revoke`, { method: 'POST' });
      notify(`${device.device_name} revoked.`, 'success');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to revoke device.', 'error');
    }
  };

  const memberAccessUrl = `${window.location.origin}/access/${gym?.slug || ''}`;
  const [portalQrDataUrl, setPortalQrDataUrl] = useState('');

  useEffect(() => {
    if (!gym?.slug) return;
    let active = true;
    QRCode.toDataURL(memberAccessUrl, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#17251D', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setPortalQrDataUrl(url);
      })
      .catch(() => {
        if (active) setPortalQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [gym?.slug, memberAccessUrl]);

  const handleDownloadPortalQr = () => {
    if (!portalQrDataUrl) return;
    const a = document.createElement('a');
    a.href = portalQrDataUrl;
    a.download = `${gym?.slug || 'fitflow'}-member-access-qr.png`;
    a.click();
  };

  const stats = logsData?.stats;

  return (
    <PageTransition className="space-y-6">
      <div className="page-header-accent">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">Smart QR Access</h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Rotating 30-second member entry passes, reception terminal pairing, and live scan logs
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyText(memberAccessUrl, 'member-link', 'Member QR link')}
            className="btn-secondary text-xs"
          >
            {copiedKey === 'member-link' ? (
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            Copy Member Pass Link
          </button>
          <Link to="/access-terminal" className="btn-primary text-xs">
            <MonitorCheck className="h-4 w-4 text-[#A6D957]" />
            Launch Terminal
            <ExternalLink className="h-3 w-3 opacity-70" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Today's Access Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total Scans Today"
          value={stats?.entries_today ?? 0}
          icon={QrCode}
          tone="slate"
        />
        <StatCard
          label="Successful Entries"
          value={stats?.granted_today ?? 0}
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Rejected Attempts"
          value={stats?.denied_today ?? 0}
          icon={XCircle}
          tone="red"
        />
        <StatCard
          label="Expired Attempts"
          value={stats?.expired_attempts_today ?? 0}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Payment Pending"
          value={stats?.payment_pending_attempts_today ?? 0}
          icon={AlertTriangle}
          tone="amber"
        />
      </div>

      {SMART_ACCESS_ENABLED && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#68756B]">
          <p>
            {stats?.exit_tracking_enabled
              ? `Exit tracking active • ${stats.exits_today ?? 0} exits today • ~${stats.currently_inside_estimate ?? 0} currently inside`
              : 'Entry scans are logged per IST day. Switch a terminal to Exit mode (after running Migration 007) to track live occupancy.'}
          </p>
        </div>
      )}

      {/* Member Access Portal QR */}
      <div className="card flex flex-col items-start justify-between gap-5 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="shrink-0 rounded-2xl border border-[#E5EBE3] bg-white p-2 shadow-sm">
            {portalQrDataUrl ? (
              <img
                src={portalQrDataUrl}
                alt="Member Access Portal QR"
                className="h-28 w-28 rounded-lg"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center text-xs text-[#68756B]">
                Loading QR...
              </div>
            )}
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#17251D]">
              Member Access Portal QR
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#68756B]">
              Print or display this QR at reception. Members scan it with their phone camera to open
              their rotating 30-second entry pass, profile, and payments.
            </p>
            <p className="mt-2 truncate font-mono text-[11px] text-[#68756B]">{memberAccessUrl}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={memberAccessUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Page
          </a>
          <button
            type="button"
            onClick={handleDownloadPortalQr}
            disabled={!portalQrDataUrl}
            className="btn-primary text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[#A6D957]" />
            Download PNG
          </button>
        </div>
      </div>

      {/* Peak-Hour Analytics (Last 30 Days) */}
      {SMART_ACCESS_ENABLED && (logsData?.peak_hours ?? []).length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#17251D]">
                <BarChart3 className="h-4 w-4 text-[#65A30D]" />
                Peak Hours (Last 30 Days)
              </h2>
              <p className="text-xs text-[#68756B]">
                Successful member entry scans by hour (IST, 5 AM – 10 PM)
              </p>
            </div>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={logsData?.peak_hours ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#68756B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#68756B' }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  formatter={(value: number) => [`${value} entries`, 'Check-ins']}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E5EBE3',
                    fontSize: 12,
                    color: '#17251D',
                  }}
                />
                <Bar dataKey="count" fill="#89C734" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Paired Scanner Terminals */}
      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#17251D]">
              Authorized Scanner Terminals
            </h2>
            <p className="text-xs text-[#68756B]">
              Pair reception laptops securely. Device secrets are hashed and never stored in plaintext.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIssuedCredentials(null);
              setPairModalOpen(true);
            }}
            className="btn-primary text-xs"
          >
            <Plus className="h-3.5 w-3.5 text-[#A6D957]" />
            Pair New Terminal
          </button>
        </div>

        {devices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5EBE3] bg-[#F4F7F2]/60 px-4 py-8 text-center">
            <MonitorCheck className="mx-auto h-7 w-7 text-[#68756B]/60" />
            <p className="mt-2 text-sm font-semibold text-[#17251D]">No terminals paired yet</p>
            <p className="mt-0.5 text-xs text-[#68756B]">
              Pair your front-desk laptop to start scanning rotating member QR passes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {devices.map((dev) => (
              <div
                key={dev.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2]/50 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-[#17251D]">{dev.device_name}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        dev.status === 'active'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {dev.status}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#68756B]">{dev.id}</p>
                  <p className="mt-1.5 text-[11px] text-[#68756B]">
                    Last seen: {dev.last_seen_at ? formatDateTime(dev.last_seen_at) : 'Never'}
                  </p>
                </div>
                {dev.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeDevice(dev)}
                    className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] transition hover:bg-red-50"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    Revoke Access
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Access Logs */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBE3] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#17251D]">Access Audit Log</h2>
            <p className="text-xs text-[#68756B]">Every scan attempt verified by the backend</p>
          </div>
          <div className="flex items-center gap-2">
            {(['all', 'granted', 'denied'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setResultFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  resultFilter === tab
                    ? 'bg-[#17251D] text-white'
                    : 'bg-[#F4F7F2] text-[#68756B] hover:text-[#17251D]'
                }`}
              >
                {tab}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="rounded-lg border border-[#E5EBE3] p-1.5 text-[#68756B] hover:bg-[#F4F7F2]"
              title="Refresh logs"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[#E5EBE3] bg-[#F4F7F2]/60 text-[11px] font-semibold uppercase tracking-wide text-[#68756B]">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Result</th>
                <th className="px-5 py-3">Reason</th>
                <th className="px-5 py-3">Terminal</th>
                <th className="px-5 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE3]">
              {(logsData?.logs ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-[#68756B]">
                    No access logs found for this filter.
                  </td>
                </tr>
              ) : (
                (logsData?.logs ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F4F7F2]/40">
                    <td className="px-5 py-3">
                      {log.member ? (
                        <div>
                          <Link
                            to={`/members/${log.member.id}`}
                            className="font-semibold text-[#17251D] hover:underline"
                          >
                            {log.member.full_name}
                          </Link>
                          <p className="font-mono text-[11px] text-[#68756B]">
                            {log.member.member_code}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs italic text-[#68756B]">Unrecognized QR</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          log.result === 'granted'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {log.result}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs capitalize text-[#68756B]">
                      {log.reason.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#68756B]">
                      {log.device?.device_name || '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#68756B]">
                      {formatDateTime(log.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pair Device Modal */}
      <Modal
        open={pairModalOpen}
        onClose={() => setPairModalOpen(false)}
        title={issuedCredentials ? 'Terminal Paired Successfully' : 'Pair New Scanner Terminal'}
      >
        {issuedCredentials ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-[#B45309]">
              Save this secret now. For security, it will never be shown again.
            </div>
            <div>
              <p className="label-text">Device ID</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3 py-2 text-xs text-[#17251D]">
                  {issuedCredentials.device_id}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(issuedCredentials.device_id, 'id', 'Device ID')}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  Copy
                </button>
              </div>
            </div>
            <div>
              <p className="label-text">Device Secret</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3 py-2 text-xs text-[#17251D]">
                  {issuedCredentials.device_secret}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(issuedCredentials.device_secret, 'secret', 'Device Secret')
                  }
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  Copy
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPairModalOpen(false)}
              className="btn-primary w-full"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateDevice(e)} className="space-y-4">
            <div>
              <label className="label-text" htmlFor="terminal-name">
                Terminal Name
              </label>
              <input
                id="terminal-name"
                type="text"
                value={newDeviceName}
                onChange={(e) => setNewDeviceName(e.target.value)}
                placeholder="e.g. Reception Laptop"
                className="input-field"
                required
              />
            </div>
            <button type="submit" disabled={creatingDevice} className="btn-primary w-full">
              {creatingDevice ? 'Generating Credentials...' : 'Generate Pairing Credentials'}
            </button>
          </form>
        )}
      </Modal>
    </PageTransition>
  );
}
