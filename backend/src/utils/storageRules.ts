import crypto from 'node:crypto';

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export const QR_BUCKET = 'gym-qr-codes';
export const PROOF_BUCKET = 'payment-proofs';
export const BRANDING_BUCKET = 'gym-branding';
export const MEMBER_PHOTOS_BUCKET = 'member-photos';

export function isAllowedImageMime(mimetype: string): boolean {
  return ALLOWED_IMAGE_MIME_TYPES.has(mimetype);
}

export function buildGymScopedImagePath(
  gymId: string,
  prefix: string,
  mimetype: string,
  randomHex = crypto.randomBytes(4).toString('hex'),
  timestamp = Date.now()
): string {
  const ext = EXT_BY_MIME[mimetype] || 'jpg';
  return `${gymId}/${prefix}-${timestamp}-${randomHex}.${ext}`;
}
