import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeMemberLoginKey,
  maskUtr,
  MEMBER_LOGIN_BLOCK_MS,
  MEMBER_LOGIN_MAX_ATTEMPTS,
  MEMBER_LOGIN_WINDOW_MS,
  MemberLoginGuard,
  shouldExposeSubmissionToken,
} from '../src/utils/memberLoginGuard.js';

describe('Member portal login brute-force guard', () => {
  it('normalizes gym slug and phone into the same lockout key', () => {
    const k1 = makeMemberLoginKey('FitFlow-Gym', '+91 98765-43210');
    const k2 = makeMemberLoginKey('fitflow-gym', '9876543210');
    const k3 = makeMemberLoginKey('fitflow-gym', '09876543210');
    const otherGym = makeMemberLoginKey('other-gym', '9876543210');

    assert.equal(k1, k2);
    assert.equal(k2, k3);
    assert.notEqual(k1, otherGym);
  });

  it('locks out after 8 failed attempts in 15 minutes and unblocks after 30 minutes', () => {
    const guard = new MemberLoginGuard();
    const key = makeMemberLoginKey('alpha', '9876543210');
    const t0 = Date.UTC(2026, 11, 24, 9, 0, 0);

    for (let i = 1; i < MEMBER_LOGIN_MAX_ATTEMPTS; i += 1) {
      const res = guard.recordFailure(key, t0 + i * 1000);
      assert.equal(res.blocked, false);
      assert.equal(res.attempts, i);
      assert.equal(guard.isBlocked(key, t0 + i * 1000), false);
    }

    const finalFailureTime = t0 + MEMBER_LOGIN_MAX_ATTEMPTS * 1000;
    const eighth = guard.recordFailure(key, finalFailureTime);
    assert.equal(eighth.blocked, true);
    assert.equal(eighth.attempts, MEMBER_LOGIN_MAX_ATTEMPTS);
    assert.equal(guard.isBlocked(key, finalFailureTime), true);
    assert.equal(guard.isBlocked(key, finalFailureTime + MEMBER_LOGIN_BLOCK_MS - 1), true);

    // Different gym/phone is not affected
    const otherKey = makeMemberLoginKey('alpha', '9123456789');
    assert.equal(guard.isBlocked(otherKey, finalFailureTime), false);

    // Unblocks after 30 minutes
    assert.equal(guard.isBlocked(key, finalFailureTime + MEMBER_LOGIN_BLOCK_MS), false);
  });

  it('resets the failure counter when the 15-minute window expires', () => {
    const guard = new MemberLoginGuard();
    const key = makeMemberLoginKey('alpha', '9876543210');
    const t0 = Date.UTC(2026, 11, 24, 9, 0, 0);

    for (let i = 0; i < MEMBER_LOGIN_MAX_ATTEMPTS - 1; i += 1) {
      guard.recordFailure(key, t0 + i * 1000);
    }

    const afterWindow = guard.recordFailure(key, t0 + MEMBER_LOGIN_WINDOW_MS);
    assert.equal(afterWindow.blocked, false);
    assert.equal(afterWindow.attempts, 1);
    assert.equal(guard.isBlocked(key, t0 + MEMBER_LOGIN_WINDOW_MS), false);
  });

  it('resets the failure counter on a successful login', () => {
    const guard = new MemberLoginGuard();
    const key = makeMemberLoginKey('alpha', '9876543210');
    const t0 = Date.UTC(2026, 11, 24, 9, 0, 0);

    for (let i = 0; i < MEMBER_LOGIN_MAX_ATTEMPTS - 1; i += 1) {
      guard.recordFailure(key, t0 + i * 1000);
    }

    guard.recordSuccess(key);

    const nextFailure = guard.recordFailure(key, t0 + 10_000);
    assert.equal(nextFailure.blocked, false);
    assert.equal(nextFailure.attempts, 1);
  });

  it('masks UTR numbers to the last 4 digits', () => {
    assert.equal(maskUtr('123456789012'), '••••9012');
    assert.equal(maskUtr('  456789  '), '••••6789');
    assert.equal(maskUtr('1234'), '1234');
    assert.equal(maskUtr(''), null);
    assert.equal(maskUtr(null), null);
  });

  it('exposes submission_token only for payments still awaiting payment', () => {
    assert.equal(shouldExposeSubmissionToken('pending'), true);
    assert.equal(shouldExposeSubmissionToken('pending_verification'), true);
    assert.equal(shouldExposeSubmissionToken('paid'), false);
    assert.equal(shouldExposeSubmissionToken('rejected'), false);
    assert.equal(shouldExposeSubmissionToken('cancelled'), false);
  });
});
