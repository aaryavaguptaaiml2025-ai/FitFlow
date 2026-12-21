import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveCodeStatus,
  generateRawAccessCode,
  hashAccessCode,
  normalizeAccessCode,
} from '../src/utils/accessCodes.js';

describe('private access code utilities', () => {
  it('generates cryptographically random codes in FIT-XXXX-XXXX-XXXX format', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const code = generateRawAccessCode();
      assert.match(code, /^FIT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      codes.add(code);
    }
    assert.equal(codes.size, 20);
  });

  it('normalizes whitespace, case, and hyphens identically before hashing', () => {
    const raw = 'FIT-ABCD-EFGH-2345';
    assert.equal(normalizeAccessCode('  fit abcd-efgh-2345 '), 'FITABCDEFGH2345');
    assert.equal(hashAccessCode(raw), hashAccessCode('  fit-abcd efgh 2345 '));
    assert.equal(hashAccessCode(raw).length, 64); // SHA-256 hex
    assert.notEqual(hashAccessCode(raw), raw);
  });

  it('computes effective status accurately for unused, used, revoked, and expired', () => {
    const now = new Date('2026-12-21T12:00:00Z').getTime();
    const future = '2026-12-22T12:00:00Z';
    const past = '2026-12-21T11:59:59Z';

    assert.equal(computeEffectiveCodeStatus('unused', future, now), 'unused');
    assert.equal(computeEffectiveCodeStatus('unused', past, now), 'expired');
    assert.equal(computeEffectiveCodeStatus('used', past, now), 'used');
    assert.equal(computeEffectiveCodeStatus('revoked', future, now), 'revoked');
  });
});
