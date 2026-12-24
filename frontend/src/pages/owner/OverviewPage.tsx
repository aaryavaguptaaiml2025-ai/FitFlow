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
  MessageCircle,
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
import { apiRequest } from '../../lib/api';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { buildWhatsAppReminderUrl, formatCurrency, formatDate } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/Badge';
import { DashboardSkeleton, MotionCard, PageTransition } from '../../components/ui/Motion';
import type { DashboardOverview } from '../../types';

const CHART_SERIES_COLORS = [
  '#3B82F6',
  '#0EA5E9',
  '#10B981',
  '#16A34A',
  '#7C3AED',
  '#89C734',
];

export function OverviewPage() {
  const { gym, settings, refreshPendingCount } = useAuth();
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

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-medium text-[#DC2626]">
          {error || 'Unable to load dashboard.'}
        </p>
        <button type="button" onClick={() => void load()} className="btn-secondary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const currency = settings?.currency || 'INR';
  const { stats } = data;

  return (
    <PageTransition className="space-y-6">
      <div className="page-header-accent">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">Overview</h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Live snapshot of your gym memberships, expiries, and fee collections
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {stats.pending_verification > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#D97706]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#17251D]">
                {stats.pending_verification} UPI payment
                {stats.pending_verification === 1 ? '' : 's'} waiting for review
              </p>
              <p className="text-xs text-[#68756B]">
                Confirm the UTR credit in your bank or UPI app before approving.
              </p>
            </div>
          </div>
          <Link to="/pending-verification" className="btn-primary text-xs">
            Review Queue <ArrowRight className="h-3.5 w-3.5 text-[#A6D957]" />
          </Link>
        </div>
      )}

      {/* Primary stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Members"
          value={stats.total_members}
          numericValue={stats.total_members}
          subtext={`${stats.new_this_month} joined this month`}
          icon={Users}
          tone="slate"
          delay={0}
        />
        <StatCard
          label="Active Members"
          value={stats.active_members}
          numericValue={stats.active_members}
          subtext="Paid & valid coverage"
          icon={UserCheck}
          tone="green"
          delay={0.04}
        />
        <StatCard
          label="Expiring Soon"
          value={stats.expiring_soon}
          numericValue={stats.expiring_soon}
          subtext={`Within next ${settings?.expiring_soon_days ?? 3} days`}
          icon={AlertTriangle}
          tone="amber"
          delay={0.08}
        />
        <StatCard
          label="Expired Members"
          value={stats.expired_members}
          numericValue={stats.expired_members}
          subtext="Needs renewal"
          icon={UserX}
          tone="red"
          delay={0.12}
        />
        <StatCard
          label="Pending Payments"
          value={stats.pending_payments}
          numericValue={stats.pending_payments}
          subtext={`${formatCurrency(stats.pending_amount, currency)} awaiting clearance`}
          icon={Clock}
          tone="blue"
          delay={0.16}
        />
        <StatCard
          label="Total Fees Collected"
          value={formatCurrency(stats.total_collected, currency)}
          numericValue={stats.total_collected}
          formatter={(n) => formatCurrency(n, currency)}
          subtext={`${formatCurrency(stats.monthly_collected, currency)} this month`}
          icon={IndianRupee}
          tone="violet"
          delay={0.2}
        />
      </div>

      {/* Chart + Expiring soon list */}
      <div className="grid gap-6 lg:grid-cols-3">
        <MotionCard delay={0.12} className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[#17251D]">
                Collections (Last 6 Months)
              </h2>
              <p className="text-xs text-[#68756B]">Verified paid fees by month</p>
            </div>
            <Link
              to="/reports"
              className="text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
            >
              Full reports
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly_chart}>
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
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E5EBE3',
                    fontSize: 12,
                    color: '#17251D',
                  }}
                />
                <Bar dataKey="collected" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {data.monthly_chart.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        idx === data.monthly_chart.length - 1
                          ? '#16A34A'
                          : CHART_SERIES_COLORS[idx % CHART_SERIES_COLORS.length]
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </MotionCard>

        <MotionCard delay={0.16} className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#17251D]">Expiring Soon</h2>
            <Link
              to="/members?status=expiring_soon"
              className="text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
            >
              See all
            </Link>
          </div>
          {data.expiring_soon_list.length === 0 ? (
            <div className="rounded-xl bg-[#F4F7F2] px-4 py-8 text-center">
              <p className="text-sm font-medium text-[#17251D]">All memberships healthy</p>
              <p className="mt-1 text-xs text-[#68756B]">
                No plans expiring in the next {settings?.expiring_soon_days ?? 3} days.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5EBE3]">
              {data.expiring_soon_list.map((item) => {
                const waUrl = item.members
                  ? buildWhatsAppReminderUrl({
                      phone: item.members.phone,
                      memberName: item.members.full_name,
                      gymName: gym?.name || 'our gym',
                      endDate: item.end_date,
                      status: 'expiring_soon',
                      portalUrl:
                        SMART_ACCESS_ENABLED && gym?.slug
                          ? `${window.location.origin}/access/${gym.slug}?code=${encodeURIComponent(item.members.member_code)}`
                          : null,
                    })
                  : null;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      {item.members ? (
                        <Link
                          to={`/members/${item.members.id}`}
                          className="block truncate text-sm font-semibold text-[#17251D] hover:underline"
                        >
                          {item.members.full_name}
                        </Link>
                      ) : (
                        <span className="text-sm text-[#68756B]">Member</span>
                      )}
                      <p className="truncate text-xs text-[#68756B]">{item.plan_name_snapshot}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#D97706] ring-1 ring-amber-200">
                        {formatDate(item.end_date)}
                      </span>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Send WhatsApp reminder"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-[#15803D] transition hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </MotionCard>
      </div>

      {/* Recent payments */}
      <MotionCard delay={0.2} className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5EBE3] px-5 py-4">
          <h2 className="font-display text-sm font-bold text-[#17251D]">Recent Transactions</h2>
          <Link
            to="/payments"
            className="text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
          >
            View all payments
          </Link>
        </div>
        {data.recent_payments.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[#68756B]">
            No payment records yet. Share your registration QR code or add a member manually.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F7F2] text-[11px] font-bold uppercase tracking-wider text-[#68756B]">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">UTR / Ref</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE3]">
                {data.recent_payments.map((p) => (
                  <tr key={p.id} className="transition hover:bg-[#F4F7F2]/60">
                    <td className="px-5 py-3.5 font-semibold text-[#17251D]">
                      {p.members?.full_name || '—'}
                      <span className="ml-1.5 font-mono text-xs font-normal text-[#68756B]">
                        {p.members?.member_code}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[#68756B]">{p.membership_plans?.name || '—'}</td>
                    <td className="px-5 py-3.5 font-semibold text-[#17251D] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#68756B]">
                      {p.utr_number || '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#68756B]">
                      {formatDate(p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MotionCard>
    </PageTransition>
  );
}
