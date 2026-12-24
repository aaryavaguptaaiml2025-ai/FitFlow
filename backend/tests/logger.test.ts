import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { redactLogString, redactObject } from '../src/utils/logger.js';

describe('structured logger redaction', () => {
  it('redacts bearer tokens, payment tokens, invite codes, emails, and phones', () => {
    const raw =
      'Bearer eyJhbGciOiJIUzI1NiJ9.secret /api/public/payments/abcd1234efgh5678ijkl FIT-AB12-CD34-EF56 owner@example.com 9876543210';
    const redacted = redactLogString(raw);
    assert.ok(!redacted.includes('eyJhbGciOiJIUzI1NiJ9'));
    assert.ok(!redacted.includes('abcd1234efgh5678ijkl'));
    assert.ok(!redacted.includes('FIT-AB12-CD34-EF56'));
    assert.ok(!redacted.includes('owner@example.com'));
    assert.ok(!redacted.includes('9876543210'));
    assert.ok(redacted.includes('[REDACTED]'));
  });

  it('recursively redacts sensitive object keys', () => {
    const obj = redactObject({
      method: 'POST',
      password: 'super-secret-password',
      nested: {
        authorization: 'Bearer abc123',
        utr_number: '123456789012',
        safe: 'ok',
      },
    }) as Record<string, unknown>;
    assert.equal(obj.method, 'POST');
    assert.equal(obj.password, '[REDACTED]');
    const nested = obj.nested as Record<string, unknown>;
    assert.equal(nested.authorization, '[REDACTED]');
    assert.equal(nested.utr_number, '[REDACTED]');
    assert.equal(nested.safe, 'ok');
  });
});
