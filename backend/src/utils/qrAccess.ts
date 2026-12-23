import crypto from 'node:crypto';

export const QR_TOKEN_TTL_SECONDS = 30;
export const MEMBER_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface MemberSessionPayload {
  sub: string; // member_id
  gymId: string;
  iat: number;
  exp: number;
  typ: 'member_access';
}

export type AccessDenialReason =
  | 'invalid_token'
  | 'expired_token'
  | 'already_redeemed'
  | 'wrong_gym'
  | 'unauthorized_device'
  | 'member_not_found'
  | 'member_inactive'
  | 'membership_suspended'
  | 'payment_pending'
  | 'membership_expired'
  | 'no_membership'
  | 'ok';

const REASON_MESSAGES: Record<string, string> = {
  ok: 'Access granted. Welcome to the gym!',
  exit_ok: 'Exit recorded. See you next workout!',
  invalid_token: 'Invalid QR code. Please ask the member to refresh their FitFlow pass.',
  expired_token: 'QR code expired. Please generate a new QR code and scan again.',
  already_redeemed: 'QR code has already been used. Screenshot or reused passes are not allowed.',
  wrong_gym: 'This QR code belongs to a different gym.',
  unauthorized_device: 'This scanner terminal is not authorized or has been revoked.',
  member_not_found: 'Member record not found.',
  member_inactive: 'Member account is inactive. Please contact the front desk.',
  membership_suspended: 'Membership is suspended. Please contact the gym owner.',
  payment_pending: 'Payment pending verification. Please clear dues at reception.',
  membership_expired: 'Membership expired. Please renew your plan to enter.',
  no_membership: 'No active membership found for this member.',
};

export function getAccessReasonMessage(reason: string): string {
  return REASON_MESSAGES[reason] ?? 'Access denied. Please contact the front desk.';
}

/**
 * Generates a cryptographically random opaque token (256-bit entropy).
 * Never encodes member IDs, payment data, or PII.
 */
export function generateOpaqueQrToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Generates a high-entropy device secret for pairing a reception terminal.
 */
export function generateDeviceSecret(): string {
  return `ffd_${crypto.randomBytes(32).toString('base64url')}`;
}

/**
 * Computes a SHA-256 hex digest of a raw QR token or device secret.
 * Only hashes are stored in PostgreSQL.
 */
export function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

/**
 * Constant-time hex hash comparison to mitigate timing attacks.
 */
export function verifySecretHash(raw: string, expectedHashHex: string): boolean {
  const actualHashHex = hashSecret(raw);
  const actual = Buffer.from(actualHashHex, 'utf8');
  const expected = Buffer.from(expectedHashHex, 'utf8');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Issues an HMAC-SHA256 signed session token bound to one member and one gym.
 */
export function signMemberSessionToken(
  memberId: string,
  gymId: string,
  secret: string,
  ttlSeconds: number = MEMBER_SESSION_TTL_SECONDS,
  nowMs: number = Date.now()
): string {
  const iat = Math.floor(nowMs / 1000);
  const payload: MemberSessionPayload = {
    sub: memberId,
    gymId,
    iat,
    exp: iat + ttlSeconds,
    typ: 'member_access',
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('base64url');
  return `m.${body}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed member session token.
 * Returns null if malformed, tampered, or expired.
 */
export function verifyMemberSessionToken(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): MemberSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'm') return null;

  const [, body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<MemberSessionPayload>;
    if (
      parsed.typ !== 'member_access' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.gymId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (parsed.exp <= nowSec) {
      return null;
    }
    return parsed as MemberSessionPayload;
  } catch {
    return null;
  }
}

export interface AccessEvaluationInput {
  memberIsActive: boolean;
  memberCurrentStatus: string;
  membership: {
    status: string;
    endDate: string; // YYYY-MM-DD (IST)
  } | null;
  latestPaymentStatus: string | null;
  todayIst: string; // YYYY-MM-DD (IST)
}

export interface AccessEvaluationResult {
  result: 'granted' | 'denied';
  reason: AccessDenialReason;
}

/**
 * Pure server-side membership eligibility check (mirrors verify_and_redeem_access_qr SQL RPC).
 * Never trusts frontend-supplied membership status.
 */
export function evaluateMemberAccessEligibility(input: AccessEvaluationInput): AccessEvaluationResult {
  if (!input.memberIsActive) {
    return { result: 'denied', reason: 'member_inactive' };
  }
  if (input.memberCurrentStatus === 'suspended') {
    return { result: 'denied', reason: 'membership_suspended' };
  }
  if (!input.membership) {
    return { result: 'denied', reason: 'no_membership' };
  }

  const { status, endDate } = input.membership;
  const payStatus = input.latestPaymentStatus;

  if (status === 'suspended') {
    return { result: 'denied', reason: 'membership_suspended' };
  }

  if (
    status === 'pending_payment' ||
    payStatus === 'pending' ||
    payStatus === 'pending_verification' ||
    payStatus === 'rejected'
  ) {
    if ((status === 'active' || status === 'expiring_soon') && endDate >= input.todayIst && payStatus === 'paid') {
      return { result: 'granted', reason: 'ok' };
    }
    if ((status === 'active' || status === 'expiring_soon') && endDate >= input.todayIst && payStatus === null) {
      return { result: 'granted', reason: 'ok' };
    }
    return { result: 'denied', reason: 'payment_pending' };
  }

  if (endDate < input.todayIst || status === 'expired') {
    return { result: 'denied', reason: 'membership_expired' };
  }

  if ((status === 'active' || status === 'expiring_soon') && endDate >= input.todayIst) {
    return { result: 'granted', reason: 'ok' };
  }

  return { result: 'denied', reason: 'membership_expired' };
}
