import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const emptyToUndefined = (val: unknown): unknown =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

const envSchema = z.object({
  PORT: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().max(65535).default(5000)
  ),
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'production', 'test']).default('development')
  ),
  FRONTEND_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default('http://localhost:5173')
  ),
  EXPIRY_SWEEP_INTERVAL_MINUTES: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60)
  ),
  SUPABASE_URL: z
    .string({ required_error: 'SUPABASE_URL is required' })
    .trim()
    .url('SUPABASE_URL must be a valid URL'),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string({ required_error: 'SUPABASE_SERVICE_ROLE_KEY is required' })
    .trim()
    .min(10, 'SUPABASE_SERVICE_ROLE_KEY must be a valid Supabase secret / service_role key'),
  SUPABASE_ANON_KEY: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(10).optional()
  ),
  ACCESS_SESSION_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(16, 'ACCESS_SESSION_SECRET must be at least 16 characters').optional()
  ),
  SENTRY_DSN: z.preprocess(
    emptyToUndefined,
    z.string().trim().url('SENTRY_DSN must be a valid URL').optional()
  ),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const details = Object.entries(fieldErrors)
      .map(([key, msgs]) => `${key}: ${(msgs ?? []).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid backend environment configuration: ${details}`);
  }

  return parsed.data;
}

export const env: EnvConfig = validateEnv();

// Never allow wildcard '*' in CORS allowlist when credentials/auth headers are enabled.
export const allowedOrigins: string[] = env.FRONTEND_URL.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter((o) => Boolean(o) && o !== '*');
