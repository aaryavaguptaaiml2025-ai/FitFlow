import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMemberAccessEligibility,
  generateDeviceSecret,
  generateOpaqueQrToken,
  getAccessReasonMessage,
  hashSecret,
  QR_TOKEN_TTL_SECONDS,
  signMemberSessionToken,
  verifyMemberSessionToken,
  verifySecretHash,
} from '../src/utils/qrAccess.js';

describe('Smart QR Access token security', () => {
  it('generates opaque, high-entropy QR tokens with no PII and hashes via SHA-256', () => {
    const t1 = generateOpaqueQrToken();
    const t2 = generateOpaqueQrToken();
    assert.notEqual(t1, t2);
    assert.ok(t1.length >= 40, 'Token should carry 256-bit base64url entropy');
    assert.equal(QR_TOKEN_TTL_SECONDS, 30);

    const h1 = hashSecret(t1);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, t1);
    assert.equal(verifySecretHash(t1, h1), true);
    assert.equal(verifySecretHash(t2, h1), false);
  });

  it('signs and verifies member access session tokens and rejects tampered or expired tokens', () => {
    const secret = 'test-signing-secret-with-good-entropy-1234';
    const nowMs = Date.UTC(2026, 11, 23, 10, 0, 0);
    const token = signMemberSessionToken('member-1', 'gym-1', secret, 60, nowMs);

    const valid = verifyMemberSessionToken(token, secret, nowMs + 30_000);
    assert.ok(valid);
    assert.equal(valid.sub, 'member-1');
    assert.equal(valid.gymId, 'gym-1');

    // Tampered token rejected
    assert.equal(verifyMemberSessionToken(`${token}x`, secret, nowMs + 1000), null);
    // Wrong secret rejected
    assert.equal(verifyMemberSessionToken(token, 'wrong-secret', nowMs + 1000), null);
    // Expired token rejected
    assert.equal(verifyMemberSessionToken(token, secret, nowMs + 61_000), null);
    // Missing/empty token rejected
    assert.equal(verifyMemberSessionToken('', secret, nowMs), null);
  });

  it('verifies device secrets using constant-time SHA-256 comparison', () => {
    const raw = generateDeviceSecret();
    assert.ok(raw.startsWith('ffd_'));
    const storedHash = hashSecret(raw);
    assert.equal(verifySecretHash(raw, storedHash), true);
    assert.equal(verifySecretHash('ffd_wrong_secret', storedHash), false);
  });
});

describe('Smart QR Access membership eligibility rules', () => {
  const today = '2026-12-23';

  it('grants access for active paid membership', () => {
    const res = evaluateMemberAccessEligibility({
      memberIsActive: true,
      memberCurrentStatus: 'active',
      membership: { status: 'active', endDate: '2027-01-22' },
      latestPaymentStatus: 'paid',
      todayIst: today,
    });
    assert.deepEqual(res, { result: 'granted', reason: 'ok' });
  });

  it('grants access for expiring_soon paid membership still valid today', () => {
    const res = evaluateMemberAccessEligibility({
      memberIsActive: true,
      memberCurrentStatus: 'expiring_soon',
      membership: { status: 'expiring_soon', endDate: today },
      latestPaymentStatus: 'paid',
      todayIst: today,
    });
    assert.deepEqual(res, { result: 'granted', reason: 'ok' });
  });

  it('grants access for CSV-imported active membership with no payment row', () => {
    const res = evaluateMemberAccessEligibility({
      memberIsActive: true,
      memberCurrentStatus: 'active',
      membership: { status: 'active', endDate: '2027-02-01' },
      latestPaymentStatus: null,
      todayIst: today,
    });
    assert.deepEqual(res, { result: 'granted', reason: 'ok' });
  });

  it('denies expired membership', () => {
    const res = evaluateMemberAccessEligibility({
      memberIsActive: true,
      memberCurrentStatus: 'expired',
      membership: { status: 'expired', endDate: '2026-12-22' },
      latestPaymentStatus: 'paid',
      todayIst: today,
    });
    assert.deepEqual(res, { result: 'denied', reason: 'membership_expired' });
  });

  it('denies payment pending membership', () => {
    const res = evaluateMemberAccessEligibility({
      memberIsActive: true,
      memberCurrentStatus: 'pending_payment',
      membership: { status: 'pending_payment', endDate: '2027-01-22' },
      latestPaymentStatus: 'pending_verification',
      todayIst: today,
    });
    assert.deepEqual(res, { result: 'denied', reason: 'payment_pending' });
  });

  it('denies inactive or suspended member', () => {
    assert.deepEqual(
      evaluateMemberAccessEligibility({
        memberIsActive: false,
        memberCurrentStatus: 'active',
        membership: { status: 'active', endDate: '2027-01-22' },
        latestPaymentStatus: 'paid',
        todayIst: today,
      }),
      { result: 'denied', reason: 'member_inactive' }
    );

    assert.deepEqual(
      evaluateMemberAccessEligibility({
        memberIsActive: true,
        memberCurrentStatus: 'suspended',
        membership: { status: 'suspended', endDate: '2027-01-22' },
        latestPaymentStatus: 'paid',
        todayIst: today,
      }),
      { result: 'denied', reason: 'membership_suspended' }
    );
  });

  it('simulates atomic single-use redemption so simultaneous scans let only one succeed', async () => {
    const rawToken = generateOpaqueQrToken();
    const tokenHash = hashSecret(rawToken);
    const expiresAt = Date.now() + 30_000;

    // Simulate PostgreSQL UPDATE ... WHERE token_hash = $1 AND redeemed_at IS NULL AND expires_at > now()
    let row: { tokenHash: string; redeemedAt: number | null; expiresAt: number } | null = {
      tokenHash,
      redeemedAt: null,
      expiresAt,
    };

    const atomicRedeem = async (hash: string) => {
      if (!row || row.tokenHash !== hash) return { result: 'denied', reason: 'invalid_token' };
      if (row.redeemedAt !== null) return { result: 'denied', reason: 'already_redeemed' };
      if (row.expiresAt <= Date.now()) return { result: 'denied', reason: 'expired_token' };
      row.redeemedAt = Date.now();
      return { result: 'granted', reason: 'ok' };
    };

    const [first, second, third] = await Promise.all([
      atomicRedeem(tokenHash),
      atomicRedeem(tokenHash),
      atomicRedeem(tokenHash),
    ]);

    const outcomes = [first, second, third];
    assert.equal(outcomes.filter((o) => o.result === 'granted').length, 1);
    assert.equal(outcomes.filter((o) => o.reason === 'already_redeemed').length, 2);

    // Invalid token denied
    assert.deepEqual(await atomicRedeem(hashSecret('invalid')), {
      result: 'denied',
      reason: 'invalid_token',
    });

    // Expired token denied
    row = { tokenHash: hashSecret('expired'), redeemedAt: null, expiresAt: Date.now() - 1000 };
    assert.deepEqual(await atomicRedeem(hashSecret('expired')), {
      result: 'denied',
      reason: 'expired_token',
    });

    assert.ok(getAccessReasonMessage('already_redeemed').toLowerCase().includes('already'));
  });
});
