import { supabase } from './supabase';

const RAW_API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
// All endpoint paths already start with /api, so strip trailing slashes and any accidental /api suffix.
const API_BASE = RAW_API_BASE.replace(/\/+$/, '').replace(/\/api$/i, '');
const DEFAULT_TIMEOUT_MS = 35_000;

function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    formData,
    auth = true,
    headers: customHeaders,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;
  const headers: Record<string, string> = {};

  if (auth) {
    Object.assign(headers, await getAuthHeaders());
  }
  if (customHeaders) {
    Object.assign(headers, customHeaders);
  }

  let fetchBody: BodyInit | undefined;
  if (formData) {
    fetchBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: fetchBody,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'The server is taking longer than expected to respond (it may be waking up). Please wait a few seconds and try again.',
        504
      );
    }
    throw new ApiError(
      'Unable to reach the server. Please check your internet connection and try again.',
      0
    );
  } finally {
    window.clearTimeout(timer);
  }

  const contentType = res.headers.get('content-type') || '';
  let data: unknown = null;

  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errMessage =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : res.status === 502 || res.status === 503
          ? 'The server is waking up or temporarily unavailable. Please retry in a few seconds.'
          : `Request failed with status ${res.status}`;
    const errDetails =
      data && typeof data === 'object' && 'details' in data ? data.details : undefined;
    throw new ApiError(errMessage, res.status, errDetails);
  }

  if (!contentType.includes('application/json') || data === null) {
    throw new ApiError(
      'Unexpected non-JSON response from API server. Please check VITE_API_URL configuration.',
      res.status || 502
    );
  }

  return data as T;
}

export async function downloadAuthenticatedCsv(path: string, filename: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl(path), { headers });
  if (!res.ok) {
    throw new ApiError('Failed to export CSV report.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
