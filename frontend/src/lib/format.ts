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
