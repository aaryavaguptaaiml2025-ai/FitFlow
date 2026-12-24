/**
 * Opt-in frontend error-tracking hook behind VITE_SENTRY_DSN.
 * Never throws or blocks rendering when DSN is unset.
 */
const SENTRY_DSN = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim() || '';

export const isErrorTrackingConfigured = Boolean(SENTRY_DSN);

function redactClientMessage(msg: string): string {
  return msg
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/(\/pay\/)[A-Za-z0-9_-]{8,}/gi, '$1[REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED]')
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED]');
}

export function captureFrontendException(
  error: unknown,
  context: { source?: string; componentStack?: string } = {}
): void {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const safeMessage = redactClientMessage(rawMessage);

  console.error('[FitFlow Error]', {
    message: safeMessage,
    source: context.source || 'app',
    trackingEnabled: isErrorTrackingConfigured,
  });

  if (!isErrorTrackingConfigured) return;

  const hook = (
    globalThis as unknown as {
      __FITFLOW_CAPTURE_ERROR__?: (payload: {
        message: string;
        source: string;
        url: string;
        timestamp: string;
      }) => void;
    }
  ).__FITFLOW_CAPTURE_ERROR__;

  if (typeof hook === 'function') {
    try {
      hook({
        message: safeMessage,
        source: context.source || 'app',
        url: redactClientMessage(window.location.pathname),
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Never let telemetry errors break the UI
    }
  }
}
