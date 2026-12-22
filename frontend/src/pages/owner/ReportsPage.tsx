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
  Cell,
} from 'recharts';
import { apiRequest, downloadAuthenticatedCsv } from '../../lib/api';
import { formatCurrency, formatDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/Badge';
import { DashboardSkeleton, PageTransition } from '../../components/ui/Motion';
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

const REPORT_BAR_COLORS = ['#3B82F6', '#0EA5E9', '#10B981', '#16A34A', '#7C3AED', '#89C734'];

export function ReportsPage() {
  const { settings } = useAuth();
  const { notify } = useToast();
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
      notify(err instanceof Error ? err.message : 'Failed to load reports.', 'error');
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
      notify('Payments CSV downloaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportMembers = async () => {
    setExporting(true);
    try {
      await downloadAuthenticatedCsv('/api/reports/export/members.csv', 'gym-members-report.csv');
      notify('Members CSV downloaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="page-header-accent">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">Reports</h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Live financial collections, membership counts, and CSV exports
          </p>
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
            <Download className="h-4 w-4 text-[#A6D957]" /> Export Payments CSV
          </button>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label-text">From date</label>
            <input
              type="date"
              className="input-field"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="label-text">To date</label>
            <input
              type="date"
              className="input-field"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <button type="button" onClick={() => void load(from, to)} className="btn-primary">
            <Filter className="h-4 w-4 text-[#A6D957]" /> Apply Filter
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
        <DashboardSkeleton />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label={from || to ? 'Collections (Filtered)' : 'Total Collections'}
              value={formatCurrency(
                from || to ? data.summary.range_collections : data.summary.total_collections,
                currency
              )}
              numericValue={
                from || to ? data.summary.range_collections : data.summary.total_collections
              }
              formatter={(n) => formatCurrency(n, currency)}
              subtext={`All-time: ${formatCurrency(data.summary.total_collections, currency)}`}
              icon={IndianRupee}
              tone="violet"
            />
            <StatCard
              label="This Month's Collections"
              value={formatCurrency(data.summary.monthly_collections, currency)}
              numericValue={data.summary.monthly_collections}
              formatter={(n) => formatCurrency(n, currency)}
              icon={IndianRupee}
              tone="green"
              delay={0.04}
            />
            <StatCard
              label="Pending Payments"
              value={formatCurrency(data.summary.pending_payments_amount, currency)}
              numericValue={data.summary.pending_payments_amount}
              formatter={(n) => formatCurrency(n, currency)}
              subtext={`${data.summary.pending_payments_count} unpaid / awaiting verification`}
              icon={Clock}
              tone="amber"
              delay={0.08}
            />
            <StatCard
              label="Active Members"
              value={data.summary.active_members}
              numericValue={data.summary.active_members}
              subtext={`${data.summary.expiring_soon_members} expiring soon`}
              icon={UserCheck}
              tone="green"
              delay={0.12}
            />
            <StatCard
              label="New Registrations"
              value={data.summary.new_registrations}
              numericValue={data.summary.new_registrations}
              subtext={from || to ? 'In selected date range' : 'All time'}
              icon={UserPlus}
              tone="blue"
              delay={0.16}
            />
            <StatCard
              label="Expired Memberships"
              value={data.summary.expired_members}
              numericValue={data.summary.expired_members}
              icon={UserX}
              tone="red"
              delay={0.2}
            />
          </div>

          {data.monthly_breakdown.length > 0 && (
            <div className="card p-5">
              <h2 className="mb-4 font-display text-sm font-bold text-[#17251D]">
                Monthly Collections Breakdown
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly_breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#68756B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#68756B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value, currency), 'Collected']}
                      contentStyle={{ borderRadius: 12, border: '1px solid #E5EBE3', fontSize: 12 }}
                    />
                    <Bar dataKey="total" radius={[8, 8, 0, 0]} maxBarSize={52}>
                      {data.monthly_breakdown.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            idx === data.monthly_breakdown.length - 1
                              ? '#16A34A'
                              : REPORT_BAR_COLORS[idx % REPORT_BAR_COLORS.length]
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="border-b border-[#E5EBE3] px-5 py-4">
              <h2 className="font-display text-sm font-bold text-[#17251D]">
                Payment History ({data.payments.length})
              </h2>
            </div>
            {data.payments.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#68756B]">
                No payment records match the selected dates.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">UTR / Ref</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EBE3]">
                    {data.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F4F7F2]/50">
                        <td className="px-4 py-3.5 text-[#68756B]">{formatDate(p.created_at)}</td>
                        <td className="px-4 py-3.5 font-semibold text-[#17251D]">
                          {p.members?.full_name || '—'}
                          <span className="ml-1.5 font-mono text-xs font-normal text-[#68756B]">
                            {p.members?.member_code}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#68756B]">
                          {p.membership_plans?.name || '—'}
                        </td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums">
                          {formatCurrency(p.amount, currency)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#68756B]">
                          {p.utr_number || '—'}
                        </td>
                        <td className="px-4 py-3.5">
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
    </PageTransition>
  );
}
