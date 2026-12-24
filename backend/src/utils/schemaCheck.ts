export const SCHEMA_CHECK_CACHE_TTL_MS = 60 * 1000; // 60 seconds

export interface SchemaCheckItem {
  label: string;
  table: string;
  select: string;
}

export const REQUIRED_SCHEMA_CHECKS: readonly SchemaCheckItem[] = [
  { label: 'members.photo_path', table: 'members', select: 'photo_path' },
  { label: 'gym_settings.logo_url', table: 'gym_settings', select: 'logo_url' },
  { label: 'gym_settings.cover_photo_url', table: 'gym_settings', select: 'cover_photo_url' },
  { label: 'access_logs.scan_type', table: 'access_logs', select: 'scan_type' },
  { label: 'access_qr_tokens', table: 'access_qr_tokens', select: 'id' },
  { label: 'access_devices', table: 'access_devices', select: 'id' },
];

export interface SchemaCheckClient {
  from(table: string): {
    select(columns: string): {
      limit(count: number): PromiseLike<{ error: { message?: string; code?: string } | null }>;
    };
  };
}

export interface SchemaCheckerOptions {
  ttlMs?: number;
  now?: () => number;
  warn?: (message: string) => void;
  checks?: readonly SchemaCheckItem[];
}

/**
 * Creates a cached database schema readiness checker using limit(0) selects.
 * Logs missing column/table names server-side only and returns a boolean.
 */
export function createSchemaChecker(
  client: SchemaCheckClient,
  options: SchemaCheckerOptions = {}
): () => Promise<boolean> {
  const ttlMs = options.ttlMs ?? SCHEMA_CHECK_CACHE_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const warn = options.warn ?? ((msg: string) => console.warn(msg));
  const checks = options.checks ?? REQUIRED_SCHEMA_CHECKS;

  let cachedValue: boolean | null = null;
  let expiresAtMs = 0;

  return async function checkSchema(): Promise<boolean> {
    const currentMs = now();
    if (cachedValue !== null && currentMs < expiresAtMs) {
      return cachedValue;
    }

    const results = await Promise.all(
      checks.map(async (item) => {
        try {
          const { error } = await client.from(item.table).select(item.select).limit(0);
          return error ? item.label : null;
        } catch {
          return item.label;
        }
      })
    );

    const missing = results.filter((label): label is string => label !== null);
    const ok = missing.length === 0;

    if (!ok) {
      warn(`[health] Missing database schema items: ${missing.join(', ')}`);
    }

    cachedValue = ok;
    expiresAtMs = currentMs + ttlMs;
    return ok;
  };
}
