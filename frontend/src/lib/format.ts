import type { PlanType } from '../types';

export function formatCurrency(amount: number | string | null | undefined, currency = 'INR'): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const raw = dateStr.slice(0, 10);
  const [y, m, d] = raw.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIST(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

export function formatPlanDuration(
  planType: PlanType,
  durationMonths: number | null,
  durationDays: number | null
): string {
  if (planType === 'custom') {
    return `${durationDays ?? 0} day${durationDays === 1 ? '' : 's'}`;
  }
  const months = durationMonths ?? 1;
  if (months === 1) return '1 Month';
  if (months === 12) return '1 Year';
  return `${months} Months`;
}

export function calculatePreviewEndDate(
  startDate: string,
  planType: PlanType,
  durationMonths: number | null,
  durationDays: number | null
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return '';
  const [y, m, d] = startDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  if (planType === 'custom') {
    date.setUTCDate(date.getUTCDate() + Math.max((durationDays ?? 1) - 1, 0));
  } else {
    const months = durationMonths ?? 1;
    const startDay = date.getUTCDate();
    const targetMonthIndex = date.getUTCMonth() + months;
    const targetYear = date.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const daysInMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    date.setUTCFullYear(targetYear, normalizedMonth, Math.min(startDay, daysInMonth));
    date.setUTCDate(date.getUTCDate() - 1);
  }

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

export function buildUpiUri(upiId: string, payeeName: string, amount: number, note: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: String(Number(amount).toFixed(2)),
    cu: 'INR',
    tn: note.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function formatWhatsAppPhone(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits.length >= 7 ? digits : null;
}

export function buildWhatsAppReminderUrl(params: {
  phone: string;
  memberName: string;
  gymName: string;
  endDate?: string | null;
  status: 'expiring_soon' | 'expired' | string;
  portalUrl?: string | null;
}): string | null {
  const waPhone = formatWhatsAppPhone(params.phone);
  if (!waPhone) return null;

  const formattedDate = params.endDate ? formatDate(params.endDate) : null;
  const gymLabel = params.gymName.trim() || 'our gym';
  const name = params.memberName.trim() || 'there';

  let message =
    params.status === 'expired'
      ? formattedDate
        ? `Hi ${name}, your membership at ${gymLabel} expired on ${formattedDate}. Please renew your plan to continue your workouts!`
        : `Hi ${name}, your membership at ${gymLabel} has expired. Please renew your plan to continue your workouts!`
      : formattedDate
        ? `Hi ${name}, your membership at ${gymLabel} is expiring on ${formattedDate}. Please renew soon to avoid any break in your workouts!`
        : `Hi ${name}, your membership at ${gymLabel} is expiring soon. Please renew soon to avoid any break in your workouts!`;

  if (params.portalUrl) {
    message += `\n\nRenew & open your QR pass here: ${params.portalUrl}`;
  }

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppAccessPassUrl(params: {
  phone: string;
  memberName: string;
  memberCode: string;
  gymName: string;
  portalUrl: string;
}): string | null {
  const waPhone = formatWhatsAppPhone(params.phone);
  if (!waPhone) return null;

  const name = params.memberName.trim() || 'there';
  const gymLabel = params.gymName.trim() || 'our gym';
  const message = `Hi ${name}! Welcome to ${gymLabel}. Your Member ID is ${params.memberCode}.\n\nOpen your live QR entry pass, profile & payments anytime here: ${params.portalUrl}`;

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}
