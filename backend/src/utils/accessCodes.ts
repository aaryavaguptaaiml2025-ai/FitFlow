import crypto from 'node:crypto';

// Unambiguous uppercase alphabet (excludes 0, O, 1, I)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_GROUPS = 3;
const GROUP_LENGTH = 4;

/**
 * Generates a cryptographically secure single-use registration access code
 * formatted as FIT-XXXX-XXXX-XXXX (~60 bits of entropy).
 */
export function generateRawAccessCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < CODE_GROUPS; g++) {
    let part = '';
    for (let i = 0; i < GROUP_LENGTH; i++) {
      part += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    }
    groups.push(part);
  }
  return `FIT-${groups.join('-')}`;
}

/**
 * Normalizes a user-entered code (ignores whitespace, hyphens, and case).
 */
export function normalizeAccessCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Computes the SHA-256 hex digest of a normalized access code.
 * Only this hash is ever stored in or queried against the database.
 */
export function hashAccessCode(raw: string): string {
  const normalized = normalizeAccessCode(raw);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export type EffectiveCodeStatus = 'unused' | 'used' | 'expired' | 'revoked';

export function computeEffectiveCodeStatus(
  dbStatus: 'unused' | 'used' | 'revoked',
  expiresAtIso: string,
  nowMs = Date.now()
): EffectiveCodeStatus {
  if (dbStatus === 'used') return 'used';
  if (dbStatus === 'revoked') return 'revoked';
  if (new Date(expiresAtIso).getTime() <= nowMs) return 'expired';
  return 'unused';
}
