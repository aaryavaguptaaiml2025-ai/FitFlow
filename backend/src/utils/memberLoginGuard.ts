import { canonicalizePhoneForMatch } from './validation.js';

export const MEMBER_LOGIN_MAX_ATTEMPTS = 8;
export const MEMBER_LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MEMBER_LOGIN_BLOCK_MS = 30 * 60 * 1000; // 30 minutes
export const MEMBER_LOGIN_LOCKOUT_MESSAGE =
  'Too many attempts. Try again later or ask the front desk.';
export const MEMBER_LOGIN_INVALID_MESSAGE =
  'No member found matching those details.';

interface AttemptEntry {
  failures: number;
  windowStartMs: number;
  blockedUntilMs: number;
}

export function makeMemberLoginKey(gymSlug: string, phone: string): string {
  const slug = gymSlug.trim().toLowerCase();
  const normalized = canonicalizePhoneForMatch(phone);
  return `${slug}::${normalized}`;
}

/**
 * In-memory brute-force guard for member portal sign-in keyed on gym slug + normalised phone.
 * After maxAttempts failures within windowMs, blocks logins for that key for blockMs.
 */
export class MemberLoginGuard {
  private readonly entries = new Map<string, AttemptEntry>();
  private opsSincePrune = 0;

  constructor(
    private readonly maxAttempts: number = MEMBER_LOGIN_MAX_ATTEMPTS,
    private readonly windowMs: number = MEMBER_LOGIN_WINDOW_MS,
    private readonly blockMs: number = MEMBER_LOGIN_BLOCK_MS
  ) {}

  isBlocked(key: string, nowMs: number = Date.now()): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    if (entry.blockedUntilMs > nowMs) {
      return true;
    }
    if (entry.blockedUntilMs > 0 || nowMs - entry.windowStartMs >= this.windowMs) {
      this.entries.delete(key);
    }
    return false;
  }

  recordFailure(key: string, nowMs: number = Date.now()): { blocked: boolean; attempts: number } {
    this.maybePrune(nowMs);
    const existing = this.entries.get(key);

    if (
      !existing ||
      (existing.blockedUntilMs > 0 && existing.blockedUntilMs <= nowMs) ||
      nowMs - existing.windowStartMs >= this.windowMs
    ) {
      const fresh: AttemptEntry = {
        failures: 1,
        windowStartMs: nowMs,
        blockedUntilMs: this.maxAttempts <= 1 ? nowMs + this.blockMs : 0,
      };
      this.entries.set(key, fresh);
      return { blocked: fresh.blockedUntilMs > nowMs, attempts: fresh.failures };
    }

    existing.failures += 1;
    if (existing.failures >= this.maxAttempts) {
      existing.blockedUntilMs = nowMs + this.blockMs;
    }
    return { blocked: existing.blockedUntilMs > nowMs, attempts: existing.failures };
  }

  recordSuccess(key: string): void {
    this.entries.delete(key);
  }

  private maybePrune(nowMs: number): void {
    this.opsSincePrune += 1;
    if (this.opsSincePrune < 100) return;
    this.opsSincePrune = 0;
    for (const [key, entry] of this.entries.entries()) {
      const blockExpired = entry.blockedUntilMs > 0 && entry.blockedUntilMs <= nowMs;
      const windowExpired = entry.blockedUntilMs === 0 && nowMs - entry.windowStartMs >= this.windowMs;
      if (blockExpired || windowExpired) {
        this.entries.delete(key);
      }
    }
  }
}

export const memberLoginGuard = new MemberLoginGuard();

/**
 * Masks a UTR number to its last 4 digits so full bank reference numbers are not exposed.
 */
export function maskUtr(utr: string | null | undefined): string | null {
  if (!utr) return null;
  const trimmed = utr.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) {
    return trimmed;
  }
  return `••••${trimmed.slice(-4)}`;
}

/**
 * Only expose payment submission_token when the payment is still awaiting payment/proof.
 */
export function shouldExposeSubmissionToken(status: string): boolean {
  return status === 'pending' || status === 'pending_verification';
}
