import type { MemberStatus, PaymentStatus } from '../../types';

const STATUS_STYLES: Record<string, { label: string; dot: string; className: string }> = {
  active: {
    label: 'Active',
    dot: 'bg-tone-green-text',
    className: 'bg-tone-green-chip text-tone-green-text ring-tone-green-border',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    dot: 'bg-tone-amber-text',
    className: 'bg-tone-amber-chip text-tone-amber-text ring-tone-amber-border',
  },
  expired: {
    label: 'Expired',
    dot: 'bg-tone-red-text',
    className: 'bg-tone-red-chip text-tone-red-text ring-tone-red-border',
  },
  pending_payment: {
    label: 'Pending Payment',
    dot: 'bg-tone-blue-text',
    className: 'bg-tone-blue-chip text-tone-blue-text ring-tone-blue-border',
  },
  suspended: {
    label: 'Suspended',
    dot: 'bg-tone-slate-text',
    className: 'bg-tone-slate-bg text-tone-slate-text ring-tone-slate-border',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-tone-slate-text',
    className: 'bg-tone-slate-bg text-tone-slate-text ring-tone-slate-border',
  },
  pending: {
    label: 'Pending',
    dot: 'bg-tone-violet-text',
    className: 'bg-tone-violet-chip text-tone-violet-text ring-tone-violet-border',
  },
  pending_verification: {
    label: 'Pending Verification',
    dot: 'bg-tone-amber-text',
    className: 'bg-tone-amber-chip text-tone-amber-text ring-tone-amber-border',
  },
  paid: {
    label: 'Paid',
    dot: 'bg-tone-green-text',
    className: 'bg-tone-green-chip text-tone-green-text ring-tone-green-border',
  },
  rejected: {
    label: 'Rejected',
    dot: 'bg-tone-red-text',
    className: 'bg-tone-red-chip text-tone-red-text ring-tone-red-border',
  },
  pending_approval: {
    label: 'Pending Approval',
    dot: 'bg-tone-amber-text',
    className: 'bg-tone-amber-chip text-tone-amber-text ring-tone-amber-border',
  },
  unused: {
    label: 'Unused',
    dot: 'bg-tone-green-text',
    className: 'bg-brand-200/60 text-primary ring-brand-500/40',
  },
  used: {
    label: 'Used',
    dot: 'bg-tone-blue-text',
    className: 'bg-tone-blue-bg text-tone-blue-text ring-tone-blue-border',
  },
  revoked: {
    label: 'Revoked',
    dot: 'bg-tone-red-text',
    className: 'bg-tone-red-chip text-tone-red-text ring-tone-red-border',
  },
};

export function StatusBadge({
  status,
}: {
  status: MemberStatus | PaymentStatus | 'cancelled' | string;
}) {
  const style = STATUS_STYLES[status] ?? {
    label: status.replace(/_/g, ' '),
    dot: 'bg-[#68756B]',
    className: 'bg-[#F4F7F2] text-[#68756B] ring-[#E5EBE3]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${style.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
