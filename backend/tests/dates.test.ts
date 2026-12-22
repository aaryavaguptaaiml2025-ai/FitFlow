import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonths,
  calculateMembershipEndDate,
  computeMembershipStatus,
  isValidCalendarISODate,
  resolveRenewalStartDate,
  validatePublicStartDate,
} from '../src/utils/dates.js';
import { escapeCsvCell, toCsv } from '../src/utils/csv.js';

describe('membership date and expiry calculations', () => {
  it('calculates inclusive end date for monthly plan', () => {
    assert.equal(calculateMembershipEndDate('2026-01-01', 'monthly', 1, null), '2026-01-31');
    assert.equal(calculateMembershipEndDate('2026-02-01', 'monthly', 1, null), '2026-02-28');
  });

  it('clamps month-end dates properly including leap years', () => {
    assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
    assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  });

  it('calculates quarterly, half-yearly, yearly, and custom plans', () => {
    assert.equal(calculateMembershipEndDate('2026-01-01', 'quarterly', 3, null), '2026-03-31');
    assert.equal(calculateMembershipEndDate('2026-01-01', 'half_yearly', 6, null), '2026-06-30');
    assert.equal(calculateMembershipEndDate('2026-01-01', 'yearly', 12, null), '2026-12-31');
    assert.equal(calculateMembershipEndDate('2026-01-01', 'custom', null, 15), '2026-01-15');
    assert.equal(calculateMembershipEndDate('2026-01-01', 'custom', null, 1), '2026-01-01');
  });

  it('handles early renewals without shortening active membership', () => {
    const res = resolveRenewalStartDate('2026-05-10', '2026-05-25', '2026-05-10');
    assert.equal(res.startDate, '2026-05-26');
    assert.equal(res.isEarlyRenewal, true);
  });

  it('respects future requested start date beyond existing membership', () => {
    const res = resolveRenewalStartDate('2026-06-01', '2026-05-25', '2026-05-10');
    assert.equal(res.startDate, '2026-06-01');
    assert.equal(res.isEarlyRenewal, true);
  });

  it('uses requested date for expired membership renewals', () => {
    const res = resolveRenewalStartDate('2026-05-10', '2026-05-01', '2026-05-10');
    assert.equal(res.startDate, '2026-05-10');
    assert.equal(res.isEarlyRenewal, false);
  });

  it('computes active, expiring_soon (<=3 days), and expired statuses', () => {
    assert.equal(computeMembershipStatus('2026-05-09', '2026-05-10', 3), 'expired');
    assert.equal(computeMembershipStatus('2026-05-10', '2026-05-10', 3), 'expiring_soon');
    assert.equal(computeMembershipStatus('2026-05-13', '2026-05-10', 3), 'expiring_soon');
    assert.equal(computeMembershipStatus('2026-05-14', '2026-05-10', 3), 'active');
  });

  it('validates public registration start dates against IST today and 30-day window', () => {
    const today = '2026-12-22';
    assert.equal(isValidCalendarISODate('2026-02-30'), false);
    assert.equal(isValidCalendarISODate('2024-02-29'), true);

    assert.equal(validatePublicStartDate(today, today).valid, true);
    assert.equal(validatePublicStartDate(addDays(today, 30), today).valid, true);

    const past = validatePublicStartDate(addDays(today, -1), today);
    assert.equal(past.valid, false);
    assert.match(past.error!, /past/i);

    const tooFar = validatePublicStartDate(addDays(today, 31), today);
    assert.equal(tooFar.valid, false);
    assert.match(tooFar.error!, /30 days/i);

    const badDate = validatePublicStartDate('2026-02-30', today);
    assert.equal(badDate.valid, false);
  });
});

describe('CSV export security', () => {
  it('neutralizes formula injection characters', () => {
    assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
    assert.equal(escapeCsvCell('+12345'), "'+12345");
    assert.equal(escapeCsvCell('Normal Name'), 'Normal Name');
  });

  it('serializes rows with proper escaping', () => {
    const csv = toCsv(['Name', 'Amount'], [{ name: 'Doe, John', amount: 1200 }], ['name', 'amount']);
    assert.equal(csv, 'Name,Amount\r\n"Doe, John",1200');
  });
});
