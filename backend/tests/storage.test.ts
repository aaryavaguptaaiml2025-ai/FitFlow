import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRANDING_BUCKET,
  buildGymScopedImagePath,
  isAllowedImageMime,
  MAX_IMAGE_FILE_SIZE_BYTES,
  MEMBER_PHOTOS_BUCKET,
  PROOF_BUCKET,
  QR_BUCKET,
} from '../src/utils/storageRules.js';

describe('storage upload security rules', () => {
  it('allows only JPEG, PNG, and WebP images and rejects SVG', () => {
    assert.equal(isAllowedImageMime('image/jpeg'), true);
    assert.equal(isAllowedImageMime('image/png'), true);
    assert.equal(isAllowedImageMime('image/webp'), true);
    assert.equal(isAllowedImageMime('image/svg+xml'), false);
    assert.equal(isAllowedImageMime('application/pdf'), false);
    assert.equal(MAX_IMAGE_FILE_SIZE_BYTES, 5 * 1024 * 1024);
  });

  it('stores uploaded files under the gym ID folder with safe extensions', () => {
    const gymId = '550e8400-e29b-41d4-a716-446655440000';
    assert.equal(
      buildGymScopedImagePath(gymId, 'logo', 'image/png', 'abcd1234', 1700000000000),
      `${gymId}/logo-1700000000000-abcd1234.png`
    );
    assert.equal(
      buildGymScopedImagePath(gymId, 'cover', 'image/webp', 'ef567890', 1700000000000),
      `${gymId}/cover-1700000000000-ef567890.webp`
    );
    assert.equal(
      buildGymScopedImagePath(gymId, 'member-1', 'image/jpeg', '11223344', 1700000000000),
      `${gymId}/member-1-1700000000000-11223344.jpg`
    );
  });

  it('defines expected bucket names', () => {
    assert.equal(QR_BUCKET, 'gym-qr-codes');
    assert.equal(PROOF_BUCKET, 'payment-proofs');
    assert.equal(BRANDING_BUCKET, 'gym-branding');
    assert.equal(MEMBER_PHOTOS_BUCKET, 'member-photos');
  });
});
