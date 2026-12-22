export type PlanType = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';

export const DEFAULT_PLAN_MONTHS: Record<Exclude<PlanType, 'custom'>, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  yearly: 12,
};

/**
 * Returns today's date in YYYY-MM-DD format for the configured timezone (default Asia/Kolkata).
 */
export function getTodayDateString(timeZone = 'Asia/Kolkata'): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function parseISODate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date format: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month, day));
}

export function formatISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const d = parseISODate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODate(d);
}

/**
 * Adds calendar months clamping to the last day of the target month
 * (e.g., Jan 31 + 1 month => Feb 28 in non-leap year, Feb 29 in leap year).
 */
export function addMonths(dateStr: string, months: number): string {
  const d = parseISODate(dateStr);
  const startDay = d.getUTCDate();
  const targetMonthIndex = d.getUTCMonth() + months;
  const targetYear = d.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const finalDay = Math.min(startDay, daysInTargetMonth);
  return formatISODate(new Date(Date.UTC(targetYear, normalizedMonth, finalDay)));
}

/**
 * Calculates inclusive membership end date.
 * Example: Jan 1 + monthly (1 month) => Jan 31 (so renewal begins Feb 1).
 * Example: Jan 1 + custom (15 days) => Jan 15.
 */
export function calculateMembershipEndDate(
  startDate: string,
  planType: PlanType,
  durationMonths?: number | null,
  durationDays?: number | null
): string {
  if (planType === 'custom') {
    const days = Math.max(durationDays ?? 1, 1);
    return addDays(startDate, days - 1);
  }
  const months = durationMonths ?? DEFAULT_PLAN_MONTHS[planType];
  return addDays(addMonths(startDate, months), -1);
}

/**
 * Determines the start date for a renewal without shortening any existing active membership.
 */
export function resolveRenewalStartDate(
  requestedStartDate: string,
  existingActiveEndDate: string | null | undefined,
  todayStr = getTodayDateString()
): { startDate: string; isEarlyRenewal: boolean } {
  if (existingActiveEndDate && existingActiveEndDate >= todayStr) {
    const dayAfterExisting = addDays(existingActiveEndDate, 1);
    if (requestedStartDate <= existingActiveEndDate) {
      return { startDate: dayAfterExisting, isEarlyRenewal: true };
    }
    return { startDate: requestedStartDate, isEarlyRenewal: true };
  }
  return { startDate: requestedStartDate, isEarlyRenewal: false };
}

/**
 * Computes membership display status based on end_date and expiringSoonDays window.
 */
export function computeMembershipStatus(
  endDate: string,
  todayStr = getTodayDateString(),
  expiringSoonDays = 3
): 'active' | 'expiring_soon' | 'expired' {
  if (endDate < todayStr) return 'expired';
  const threshold = addDays(todayStr, expiringSoonDays);
  if (endDate <= threshold) return 'expiring_soon';
  return 'active';
}

export function daysUntil(dateStr: string, todayStr = getTodayDateString()): number {
  const diffMs = parseISODate(dateStr).getTime() - parseISODate(todayStr).getTime();
  return Math.round(diffMs / 86_400_000);
}

export const MAX_PUBLIC_START_DAYS_AHEAD = 30;

export function isValidCalendarISODate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Validates that a public registration start date is a real calendar date
 * between today (Asia/Kolkata) and today + 30 days inclusive.
 */
export function validatePublicStartDate(
  startDate: string,
  todayStr = getTodayDateString()
): { valid: boolean; error?: string } {
  if (!isValidCalendarISODate(startDate)) {
    return { valid: false, error: 'Select a valid start date (YYYY-MM-DD)' };
  }
  if (startDate < todayStr) {
    return { valid: false, error: 'Start date cannot be in the past' };
  }
  const maxDate = addDays(todayStr, MAX_PUBLIC_START_DAYS_AHEAD);
  if (startDate > maxDate) {
    return {
      valid: false,
      error: `Start date cannot be more than ${MAX_PUBLIC_START_DAYS_AHEAD} days from today`,
    };
  }
  return { valid: true };
}
