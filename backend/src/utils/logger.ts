import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const REDACTED = '[REDACTED]';

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|key|utr|phone|email|upi/i;

/**
 * Redacts likely tokens, secrets, and PII from log strings.
 */
export function redactLogString(value: string): string {
  return value
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, `$1${REDACTED}`)
    .replace(/(\/pay\/)[A-Za-z0-9_-]{8,}/gi, `$1${REDACTED}`)
    .replace(/(\/payments\/)[A-Za-z0-9_-]{16,}/gi, `$1${REDACTED}`)
    .replace(/FIT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/gi, `FIT-${REDACTED}`)
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi, REDACTED)
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, REDACTED);
}

/**
 * Recursively redacts sensitive object keys before structured logging.
 */
export function redactObject(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string') return redactLogString(value);
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactObject(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : redactObject(val, depth + 1);
  }
  return out;
}

/**
 * Structured request logger that omits headers, bodies, cookies, and tokens/PII.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const requestId =
    (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].slice(0, 64)) ||
    crypto.randomUUID();

  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const durationMs = Date.now() - start;
    const entry = {
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      type: 'http_request',
      request_id: requestId,
      method: req.method,
      path: redactLogString(req.originalUrl.split('?')[0] || req.path),
      status: res.statusCode,
      duration_ms: durationMs,
      timestamp: new Date().toISOString(),
    };
    console.log(JSON.stringify(entry));
  });

  next();
}

/**
 * Clean opt-in error-tracking hook behind SENTRY_DSN.
 * Never throws or fails startup if SENTRY_DSN is unset.
 */
export function captureBackendException(
  err: unknown,
  context: { path?: string; method?: string; status?: number } = {}
): void {
  const dsn = process.env.SENTRY_DSN?.trim();
  const safeMessage = err instanceof Error ? redactLogString(err.message) : redactLogString(String(err));

  if (process.env.NODE_ENV !== 'test') {
    console.error(
      JSON.stringify({
        level: 'error',
        type: 'unhandled_api_error',
        method: context.method,
        path: context.path ? redactLogString(context.path) : undefined,
        status: context.status ?? 500,
        error_name: err instanceof Error ? err.name : 'UnknownError',
        message: safeMessage,
        sentry_configured: Boolean(dsn),
        timestamp: new Date().toISOString(),
      })
    );
  }

  // Hook point: when @sentry/node is installed and SENTRY_DSN is configured,
  // forward sanitized exception details without breaking the app if unset.
  if (dsn && typeof (globalThis as { __FITFLOW_CAPTURE_ERROR__?: unknown }).__FITFLOW_CAPTURE_ERROR__ === 'function') {
    try {
      const capture = (
        globalThis as unknown as {
          __FITFLOW_CAPTURE_ERROR__: (payload: unknown) => void;
        }
      ).__FITFLOW_CAPTURE_ERROR__;
      capture({
        message: safeMessage,
        path: context.path ? redactLogString(context.path) : undefined,
        method: context.method,
        status: context.status ?? 500,
      });
    } catch {
      // Never let telemetry failures impact API responses
    }
  }
}
