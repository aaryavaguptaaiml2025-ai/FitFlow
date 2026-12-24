/**
 * Build-time feature flag for Smart QR Access (rotating QR pass, reception scanner,
 * attendance streaks, peak-hour analytics, and exit scans).
 * Defaults to false when VITE_ENABLE_SMART_ACCESS is unset.
 */
export const SMART_ACCESS_ENABLED =
  String(import.meta.env.VITE_ENABLE_SMART_ACCESS ?? 'false').trim().toLowerCase() === 'true';
