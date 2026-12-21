import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, mapPostgresError } from '../src/utils/errors.js';

describe('Postgres error mapping for multi-tenant and payment safety', () => {
  it('maps missing cross-tenant records (P0002) to 404', () => {
    const err = mapPostgresError({ code: 'P0002', message: 'Payment not found' });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 404);
    assert.equal(err.message, 'Payment not found');
  });

  it('maps duplicate/already-approved payment error (23505) to 409', () => {
    const err = mapPostgresError({ code: '23505', message: 'Payment is already approved' });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 409);
  });

  it('maps duplicate UTR constraint violation (23505) to 409', () => {
    const err = mapPostgresError({
      code: '23505',
      message: 'duplicate key value violates unique constraint "idx_payments_unique_active_utr"',
    });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 409);
    assert.match(err.message, /UTR/);
  });

  it('maps invalid state transition (22023) to 400', () => {
    const err = mapPostgresError({
      code: '22023',
      message: 'Cannot reject an already approved payment',
    });
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 400);
  });
});
