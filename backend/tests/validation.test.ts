import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, getTodayDateString } from '../src/utils/dates.js';
import {
  createAccessCodeSchema,
  createMemberOwnerSchema,
  createPlanSchema,
  isValidIndianMobile,
  isValidUtr,
  normalizeIndianPhone,
  publicRegisterMemberSchema,
  registerOwnerSchema,
  rejectPaymentSchema,
  renewMembershipSchema,
  submitPaymentProofSchema,
  updateMemberSchema,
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

  it('normalizes Indian mobile numbers to 10 digits and rejects invalid formats', () => {
    const todayIst = getTodayDateString();
    const cases = [
      ['+91 98765-43210', '9876543210'],
      ['91 98765 43210', '9876543210'],
      ['09876543210', '9876543210'],
      ['9123456789', '9123456789'],
      ['6000000001', '6000000001'],
    ] as const;

    for (const [input, expected] of cases) {
      assert.equal(normalizeIndianPhone(input), expected);
      assert.equal(isValidIndianMobile(input), true);
      const parsed = publicRegisterMemberSchema.parse({
        full_name: 'Rahul Sharma',
        phone: input,
        plan_id: '550e8400-e29b-41d4-a716-446655440000',
        start_date: todayIst,
      });
      assert.equal(parsed.phone, expected);
    }

    for (const bad of ['5987654321', '1234567890', '987654321', '98765432101', '+915123456789']) {
      assert.equal(isValidIndianMobile(bad), false);
      assert.throws(() =>
        publicRegisterMemberSchema.parse({
          full_name: 'Rahul Sharma',
          phone: bad,
          plan_id: '550e8400-e29b-41d4-a716-446655440000',
          start_date: todayIst,
        })
      );
    }
  });

  it('enforces Indian mobile and optional 12-digit UTR on owner add, edit, and renew schemas', () => {
    const todayIst = getTodayDateString();
    const added = createMemberOwnerSchema.parse({
      full_name: 'Anita Verma',
      phone: '+91 81234-56789',
      plan_id: '550e8400-e29b-41d4-a716-446655440000',
      start_date: todayIst,
      utr_number: ' 412345678901 ',
    });
    assert.equal(added.phone, '8123456789');
    assert.equal(added.utr_number, '412345678901');

    assert.throws(() =>
      createMemberOwnerSchema.parse({
        full_name: 'Anita Verma',
        phone: '5123456789',
        plan_id: '550e8400-e29b-41d4-a716-446655440000',
        start_date: todayIst,
      })
    );

    assert.throws(() =>
      createMemberOwnerSchema.parse({
        full_name: 'Anita Verma',
        phone: '8123456789',
        plan_id: '550e8400-e29b-41d4-a716-446655440000',
        start_date: todayIst,
        utr_number: '12345',
      })
    );

    const edited = updateMemberSchema.parse({ phone: '07890123456' });
    assert.equal(edited.phone, '7890123456');

    const renewed = renewMembershipSchema.parse({
      plan_id: '550e8400-e29b-41d4-a716-446655440000',
      start_date: todayIst,
      utr_number: '',
    });
    assert.equal(renewed.utr_number, null);
  });

  it('rejects public registration start dates before today IST or >30 days ahead', () => {
    const todayIst = getTodayDateString();
    assert.throws(() =>
      publicRegisterMemberSchema.parse({
        full_name: 'Rahul Sharma',
        phone: '+919876543210',
        plan_id: '550e8400-e29b-41d4-a716-446655440000',
        start_date: addDays(todayIst, -1),
      })
    );
    assert.throws(() =>
      publicRegisterMemberSchema.parse({
        full_name: 'Rahul Sharma',
        phone: '+919876543210',
        plan_id: '550e8400-e29b-41d4-a716-446655440000',
        start_date: addDays(todayIst, 31),
      })
    );
    const maxAllowed = publicRegisterMemberSchema.parse({
      full_name: 'Rahul Sharma',
      phone: '+919876543210',
      plan_id: '550e8400-e29b-41d4-a716-446655440000',
      start_date: addDays(todayIst, 30),
    });
    assert.equal(maxAllowed.start_date, addDays(todayIst, 30));
  });

  it('requires exact 12-digit UTR reference numbers', () => {
    const parsed = submitPaymentProofSchema.parse({ utr_number: '  412345678901  ' });
    assert.equal(parsed.utr_number, '412345678901');
    assert.equal(isValidUtr('412345678901'), true);
    assert.equal(isValidUtr('4123456789AB'), false);
    assert.throws(() => submitPaymentProofSchema.parse({ utr_number: '4123456789AB' }));
    assert.throws(() => submitPaymentProofSchema.parse({ utr_number: '12345678901' }));
    assert.throws(() => submitPaymentProofSchema.parse({ utr_number: '1234567890123' }));
  });

  it('requires rejection reason of at least 3 chars', () => {
    assert.throws(() => rejectPaymentSchema.parse({ reason: 'no' }));
    const ok = rejectPaymentSchema.parse({ reason: 'UTR not found in bank statement' });
    assert.equal(ok.reason, 'UTR not found in bank statement');
  });

  it('requires private access_code and phone on gym owner registration', () => {
    assert.throws(() =>
      registerOwnerSchema.parse({
        full_name: 'Owner Name',
        gym_name: 'Iron Gym',
        email: 'owner@irongym.com',
        password: 'Password123',
        phone: '9876543210',
      })
    );

    const parsed = registerOwnerSchema.parse({
      access_code: 'FIT-ABCD-EFGH-2345',
      full_name: 'Owner Name',
      gym_name: 'Iron Gym',
      email: 'owner@irongym.com',
      password: 'Password123',
      phone: '9876543210',
    });
    assert.equal(parsed.access_code, 'FIT-ABCD-EFGH-2345');
  });

  it('restricts access code expiration to 24h, 72h, or 168h', () => {
    assert.equal(createAccessCodeSchema.parse({ expires_in_hours: 24 }).expires_in_hours, 24);
    assert.equal(createAccessCodeSchema.parse({ expires_in_hours: 72 }).expires_in_hours, 72);
    assert.equal(createAccessCodeSchema.parse({ expires_in_hours: 168 }).expires_in_hours, 168);
    assert.throws(() => createAccessCodeSchema.parse({ expires_in_hours: 48 }));
  });
});
