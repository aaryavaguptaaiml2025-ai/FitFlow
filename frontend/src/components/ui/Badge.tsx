import type { MemberStatus, PaymentStatus } from '../../types';

const STATUS_STYLES: Record<string, { label: string; dot: string; className: string }> = {
  active: {
    label: 'Active',
    dot: 'bg-[#16A34A]',
    className: 'bg-green-50 text-[#16A34A] ring-green-600/20',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    dot: 'bg-[#D97706]',
    className: 'bg-amber-50 text-[#D97706] ring-amber-600/25',
  },
  expired: {
    label: 'Expired',
    dot: 'bg-[#DC2626]',
    className: 'bg-red-50 text-[#DC2626] ring-red-600/20',
  },
  pending_payment: {
    label: 'Pending Payment',
    dot: 'bg-[#D97706]',
    className: 'bg-amber-50 text-[#D97706] ring-amber-600/25',
  },
  suspended: {
    label: 'Suspended',
    dot: 'bg-[#68756B]',
    className: 'bg-[#F4F7F2] text-[#68756B] ring-[#E5EBE3]',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-[#68756B]',
    className: 'bg-[#F4F7F2] text-[#68756B] ring-[#E5EBE3]',
  },
  pending: {
    label: 'Pending',
    dot: 'bg-[#68756B]',
    className: 'bg-[#F4F7F2] text-[#68756B] ring-[#E5EBE3]',
  },
  pending_verification: {
    label: 'Pending Verification',
    dot: 'bg-[#D97706]',
    className: 'bg-amber-50 text-[#D97706] ring-amber-600/25',
  },
  paid: {
    label: 'Paid',
    dot: 'bg-[#16A34A]',
    className: 'bg-green-50 text-[#16A34A] ring-green-600/20',
  },
  rejected: {
    label: 'Rejected',
    dot: 'bg-[#DC2626]',
    className: 'bg-red-50 text-[#DC2626] ring-red-600/20',
  },
  pending_approval: {
    label: 'Pending Approval',
    dot: 'bg-[#D97706]',
    className: 'bg-amber-50 text-[#D97706] ring-amber-600/25',
  },
  unused: {
    label: 'Unused',
    dot: 'bg-[#16A34A]',
    className: 'bg-[#A6D957]/25 text-[#17251D] ring-[#A6D957]/60',
  },
  used: {
    label: 'Used',
    dot: 'bg-[#17251D]',
    className: 'bg-[#F4F7F2] text-[#17251D] ring-[#E5EBE3]',
  },
  revoked: {
    label: 'Revoked',
    dot: 'bg-[#DC2626]',
    className: 'bg-red-50 text-[#DC2626] ring-red-600/20',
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
