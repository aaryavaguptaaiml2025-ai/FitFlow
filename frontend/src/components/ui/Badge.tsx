import type { MemberStatus, PaymentStatus } from '../../types';

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  active: {
    label: 'Active',
    className: 'bg-green-50 text-green-700 ring-green-600/20',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  },
  expired: {
    label: 'Expired',
    className: 'bg-red-50 text-red-700 ring-red-600/20',
  },
  pending_payment: {
    label: 'Pending Payment',
    className: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  },
  suspended: {
    label: 'Suspended',
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-100 text-slate-600 ring-slate-400/20',
  },
  pending: {
    label: 'Pending',
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  },
  pending_verification: {
    label: 'Pending Verification',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  },
  paid: {
    label: 'Paid',
    className: 'bg-green-50 text-green-700 ring-green-600/20',
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-red-50 text-red-700 ring-red-600/20',
  },
  pending_approval: {
    label: 'Pending Approval',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  },
  unused: {
    label: 'Unused',
    className: 'bg-green-50 text-green-700 ring-green-600/20',
  },
  used: {
    label: 'Used',
    className: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  },
  revoked: {
    label: 'Revoked',
    className: 'bg-red-50 text-red-700 ring-red-600/20',
  },
};

export function StatusBadge({
  status,
}: {
  status: MemberStatus | PaymentStatus | 'cancelled' | string;
}) {
  const style = STATUS_STYLES[status] ?? {
    label: status.replace(/_/g, ' '),
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style.className}`}
    >
      {style.label}
    </span>
  );
}
