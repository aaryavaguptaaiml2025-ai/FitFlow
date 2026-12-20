import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlanSchema,
  publicRegisterMemberSchema,
  submitPaymentProofSchema,
  rejectPaymentSchema,
} from '../src/utils/validation.js';

describe('validation schemas', () => {
  it('accepts valid monthly and custom plans', () => {
    const monthly = createPlanSchema.parse({
      name: 'Monthly Plan',
      plan_type: 'monthly',
      price: 1200,
    });
    assert.equal(monthly.plan_type, 'monthly');

    const custom = createPlanSchema.parse({
      name: '15-Day Pass',
      plan_type: 'custom',
      duration_days: 15,
      price: 600,
    });
    assert.equal(custom.duration_days, 15);
  });

  it('rejects custom plan without duration_days', () => {
    assert.throws(() =>
      createPlanSchema.parse({
        name: 'Broken Custom',
        plan_type: 'custom',
        price: 500,
      })
    );
  });

  it('normalizes phone numbers on member registration', () => {
    const parsed = publicRegisterMemberSchema.parse({
      full_name: 'Rahul Sharma',
      phone: '+91 98765-43210',
      plan_id: '550e8400-e29b-41d4-a716-446655440000',
      start_date: '2026-05-01',
    });
    assert.equal(parsed.phone, '+919876543210');
  });

  it('normalizes and validates UTR reference numbers', () => {
    const parsed = submitPaymentProofSchema.parse({ utr_number: '  4123456789ab  ' });
    assert.equal(parsed.utr_number, '4123456789AB');
    assert.throws(() => submitPaymentProofSchema.parse({ utr_number: '123' }));
  });

  it('requires rejection reason of at least 3 chars', () => {
    assert.throws(() => rejectPaymentSchema.parse({ reason: 'no' }));
    const ok = rejectPaymentSchema.parse({ reason: 'UTR not found in bank statement' });
    assert.equal(ok.reason, 'UTR not found in bank statement');
  });
});
