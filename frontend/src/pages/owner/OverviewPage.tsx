import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  AlertTriangle,
  UserX,
  Clock,
  IndianRupee,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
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
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import type { DashboardOverview } from '../../types';

export function OverviewPage() {
  const { settings, refreshPendingCount } = useAuth();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardOverview>('/api/dashboard/overview');
      setData(res);
      await refreshPendingCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <Spinner label="Loading dashboard..." />;
  if (error || !data) {
    return (
      <div className="card p-6 text-center">
        <p className="text-sm text-red-600">{error || 'Unable to load dashboard.'}</p>
        <button type="button" onClick={() => void load()} className="btn-secondary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const currency = settings?.currency || 'INR';
  const { stats } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Overview</h1>
          <p className="text-sm text-slate-500">
            Live snapshot of your gym memberships and fee collections
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Attention banners */}
      {stats.pending_verification > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-amber-700" />
            <p className="text-sm text-amber-900">
              <strong>{stats.pending_verification}</strong> UPI payment
              {stats.pending_verification === 1 ? '' : 's'} submitted and waiting for manual verification.
            </p>
          </div>
          <Link to="/pending-verification" className="inline-flex items-center gap-1 text-sm font-semibold text-amber-800 hover:underline">
            Verify now <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Primary stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Members"
          value={stats.total_members}
          subtext={`${stats.new_this_month} joined this month`}
          icon={Users}
          tone="slate"
        />
        <StatCard
          label="Active Members"
          value={stats.active_members}
          subtext="Paid & valid coverage"
          icon={UserCheck}
          tone="green"
        />
        <StatCard
          label="Expiring Soon"
          value={stats.expiring_soon}
          subtext={`Within next ${settings?.expiring_soon_days ?? 3} days`}
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="Expired Members"
          value={stats.expired_members}
          subtext="Needs renewal"
          icon={UserX}
          tone="red"
        />
        <StatCard
          label="Pending Payments"
          value={stats.pending_payments}
          subtext={`${formatCurrency(stats.pending_amount, currency)} awaiting clearance`}
          icon={Clock}
          tone="blue"
        />
        <StatCard
          label="Total Fees Collected"
          value={formatCurrency(stats.total_collected, currency)}
          subtext={`${formatCurrency(stats.monthly_collected, currency)} this month`}
          icon={IndianRupee}
          tone="green"
        />
      </div>

      {/* Chart + Expiring soon list */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Collections (Last 6 Months)</h2>
            <Link to="/reports" className="text-xs font-medium text-green-700 hover:underline">
              View reports
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly_chart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value, currency), 'Collected']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="collected" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Expiring Soon</h2>
            <Link to="/members?status=expiring_soon" className="text-xs font-medium text-green-700 hover:underline">
              See all
            </Link>
          </div>
          {data.expiring_soon_list.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No memberships expiring in the next {settings?.expiring_soon_days ?? 3} days.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.expiring_soon_list.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    {item.members ? (
                      <Link
                        to={`/members/${item.members.id}`}
                        className="block truncate text-sm font-medium text-slate-900 hover:text-green-700"
                      >
                        {item.members.full_name}
                      </Link>
                    ) : (
                      <span className="text-sm text-slate-500">Member</span>
                    )}
                    <p className="truncate text-xs text-slate-500">{item.plan_name_snapshot}</p>
                  </div>
                  <span className="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
                    {formatDate(item.end_date)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent payments */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Recent Payment Activity</h2>
          <Link to="/payments" className="text-xs font-medium text-green-700 hover:underline">
            View all payments
          </Link>
        </div>
        {data.recent_payments.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No payment records yet. Share your registration QR code or add a member manually.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">UTR / Ref</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {p.members?.full_name || '—'}
                      <span className="ml-1.5 text-xs font-normal text-slate-400">
                        {p.members?.member_code}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{p.membership_plans?.name || '—'}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      {p.utr_number || '—'}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(p.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
