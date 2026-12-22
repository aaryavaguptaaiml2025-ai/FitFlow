export const UTR_HELPER_TEXT =
  "12-digit UTR / UPI reference number (not the app's own transaction ID)";

export function normalizeIndianPhone(phone: string): string {
  const stripped = phone.replace(/[\s\-()]/g, '').trim();
  if (stripped.startsWith('+91')) {
    return stripped.slice(3);
  }
  if (/^91\d{10}$/.test(stripped)) {
    return stripped.slice(2);
  }
  if (/^0\d{10}$/.test(stripped)) {
    return stripped.slice(1);
  }
  return stripped;
}

export function getIndianMobileError(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const core = normalizeIndianPhone(trimmed);
  if (!/^[6-9]\d{9}$/.test(core)) {
    return 'Enter a valid 10-digit Indian mobile number starting with 6–9 (optional +91, 91, or 0).';
  }
  return '';
}

export function isValidIndianMobile(phone: string): boolean {
  return Boolean(phone.trim()) && getIndianMobileError(phone) === '';
}

export function getUtrError(utr: string, required = true): string {
  const trimmed = utr.trim();
  if (!trimmed) {
    return required ? 'Enter the 12-digit UTR / UPI reference number.' : '';
  }
  if (!/^\d{12}$/.test(trimmed)) {
    return "UTR must be exactly 12 digits (not the app's own transaction ID).";
  }
  return '';
}

export function isValidUtr(utr: string, required = true): boolean {
  const trimmed = utr.trim();
  if (!trimmed) return !required;
  return /^\d{12}$/.test(trimmed);
}
