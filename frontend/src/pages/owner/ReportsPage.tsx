import { useEffect, useState } from 'react';
import {
  Download,
  IndianRupee,
  Clock,
  UserCheck,
  UserPlus,
  UserX,
  Filter,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiRequest, downloadAuthenticatedCsv } from '../../lib/api';
import { formatCurrency, formatDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import type { PaymentRecord } from '../../types';

interface ReportResponse {
  summary: {
    total_collections: number;
    range_collections: number;
    monthly_collections: number;
    pending_payments_count: number;
    pending_payments_amount: number;
    active_members: number;
    expiring_soon_members: number;
    expired_members: number;
    new_registrations: number;
  };
  monthly_breakdown: Array<{ month: string; label: string; total: number }>;
  payments: PaymentRecord[];
}

export function ReportsPage() {
  const { settings } = useAuth();
  const currency = settings?.currency || 'INR';

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = async (f = from, t = to) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (f) qs.set('from', f);
      if (t) qs.set('to', t);
      const res = await apiRequest<ReportResponse>(`/api/reports/summary?${qs.toString()}`);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load('', '');
  }, []);

  const handleExportPayments = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      await downloadAuthenticatedCsv(
        `/api/reports/export/payments.csv?${qs.toString()}`,
        'gym-payments-report.csv'
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportMembers = async () => {
    setExporting(true);
    try {
      await downloadAuthenticatedCsv('/api/reports/export/members.csv', 'gym-members-report.csv');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports</h1>
          <p className="text-sm text-slate-500">Live financial collections and membership analytics</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportMembers()}
            className="btn-secondary"
          >
            <Download className="h-4 w-4" /> Export Members CSV
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPayments()}
            className="btn-primary"
          >
            <Download className="h-4 w-4" /> Export Payments CSV
          </button>
        </div>
      </div>

      {/* Date Filter */}
      <div className="card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label-text text-xs">From date</label>
            <input
              type="date"
              className="input-field"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="label-text text-xs">To date</label>
            <input
              type="date"
              className="input-field"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <button type="button" onClick={() => void load(from, to)} className="btn-primary">
            <Filter className="h-4 w-4" /> Apply Filter
          </button>
          {(from || to) && (
            <button
              type="button"
              onClick={() => {
                setFrom('');
                setTo('');
                void load('', '');
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {loading || !data ? (
        <Spinner label="Generating report..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label={from || to ? 'Collections (Filtered)' : 'Total Collections'}
              value={formatCurrency(
                from || to ? data.summary.range_collections : data.summary.total_collections,
                currency
              )}
              subtext={`All-time: ${formatCurrency(data.summary.total_collections, currency)}`}
              icon={IndianRupee}
              tone="green"
            />
            <StatCard
              label="This Month's Collections"
              value={formatCurrency(data.summary.monthly_collections, currency)}
              icon={IndianRupee}
              tone="green"
            />
            <StatCard
              label="Pending Payments"
              value={formatCurrency(data.summary.pending_payments_amount, currency)}
              subtext={`${data.summary.pending_payments_count} unpaid / awaiting verification`}
              icon={Clock}
              tone="amber"
            />
            <StatCard
              label="Active Members"
              value={data.summary.active_members}
              subtext={`${data.summary.expiring_soon_members} expiring soon`}
              icon={UserCheck}
              tone="green"
            />
            <StatCard
              label="New Registrations"
              value={data.summary.new_registrations}
              subtext={from || to ? 'In selected date range' : 'All time'}
              icon={UserPlus}
              tone="blue"
            />
            <StatCard
              label="Expired Memberships"
              value={data.summary.expired_members}
              icon={UserX}
              tone="red"
            />
          </div>

          {data.monthly_breakdown.length > 0 && (
            <div className="card p-5">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">Monthly Collections Breakdown</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly_breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value, currency), 'Collected']}
                      contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                    />
                    <Bar dataKey="total" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={52} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Payment History ({data.payments.length})
              </h2>
            </div>
            {data.payments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No payment records match the selected dates.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">UTR / Ref</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 text-slate-600">{formatDate(p.created_at)}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {p.members?.full_name || '—'}
                          <span className="ml-1.5 font-mono text-xs font-normal text-slate-400">
                            {p.members?.member_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{p.membership_plans?.name || '—'}</td>
                        <td className="px-4 py-3 font-medium">{formatCurrency(p.amount, currency)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {p.utr_number || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={p.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
