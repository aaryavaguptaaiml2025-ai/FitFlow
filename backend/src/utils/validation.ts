import { z } from 'zod';
import { validatePublicStartDate } from './dates.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function normalizeUtr(utr: string): string {
  return utr.trim();
}

export function isValidUtr(utr: string): boolean {
  return /^\d{12}$/.test(normalizeUtr(utr));
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').trim();
}

/**
 * Normalizes an Indian mobile number by stripping spaces/dashes/parentheses
 * and an optional +91 / 91 / 0 prefix, returning the 10-digit core when matched.
 */
export function normalizeIndianPhone(phone: string): string {
  const stripped = normalizePhone(phone);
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

export function isValidIndianMobile(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizeIndianPhone(phone));
}

export const INDIAN_MOBILE_ERROR =
  'Enter a valid 10-digit Indian mobile number starting with 6–9 (optional +91, 91, or 0 prefix).';
export const UTR_12_DIGIT_ERROR =
  'Enter an exact 12-digit UTR / UPI reference number (not the app transaction ID).';

export function normalizeMemberName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function canonicalizePhoneForMatch(phone: string): string {
  const stripped = normalizePhone(phone);
  if (/^\+91(\d{10})$/.test(stripped)) return stripped.slice(3);
  if (/^91(\d{10})$/.test(stripped)) return stripped.slice(2);
  if (/^0(\d{10})$/.test(stripped)) return stripped.slice(1);
  return stripped;
}

export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export const validateAccessCodeSchema = z.object({
  access_code: z
    .string()
    .trim()
    .min(6, 'Access code is required')
    .max(64, 'Invalid access code format'),
});

export const createAccessCodeSchema = z.object({
  expires_in_hours: z.coerce
    .number()
    .int()
    .refine((v): v is 24 | 72 | 168 => v === 24 || v === 72 || v === 168, {
      message: 'Expiration must be 24 hours, 3 days (72h), or 7 days (168h)',
    }),
  note: z.string().trim().max(150).optional().nullable(),
});

export const suspendGymSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a suspension reason (min 3 characters)').max(300),
});

export const registerOwnerSchema = z.object({
  access_code: z
    .string({ required_error: 'Private access code is required' })
    .trim()
    .min(6, 'Private access code is required')
    .max(64, 'Invalid access code format'),
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  gym_name: z.string().trim().min(2, 'Gym name must be at least 2 characters').max(120),
  gym_slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(60)
    .optional(),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  phone: z.string().trim().min(7, 'Valid phone number is required').max(20),
  address: z.string().trim().max(250).optional(),
});

export const createPlanSchema = z
  .object({
    name: z.string().trim().min(2, 'Plan name is required').max(80),
    description: z.string().trim().max(300).optional().nullable(),
    plan_type: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom']),
    duration_months: z.coerce.number().int().positive().max(120).optional().nullable(),
    duration_days: z.coerce.number().int().positive().max(3650).optional().nullable(),
    price: z.coerce.number().min(0, 'Price must be 0 or greater').max(10_000_000),
    is_active: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.plan_type === 'custom' && (!data.duration_days || data.duration_days < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['duration_days'],
        message: 'Custom plans require a valid number of days',
      });
    }
  });

export const updatePlanSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  plan_type: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom']).optional(),
  duration_months: z.coerce.number().int().positive().max(120).optional().nullable(),
  duration_days: z.coerce.number().int().positive().max(3650).optional().nullable(),
  price: z.coerce.number().min(0).max(10_000_000).optional(),
  is_active: z.boolean().optional(),
});

export const publicRegisterMemberSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Full name is required').max(120),
    phone: z
      .string()
      .transform(normalizeIndianPhone)
      .refine((v) => /^[6-9]\d{9}$/.test(v), INDIAN_MOBILE_ERROR),
    plan_id: z.string().uuid('Select a valid membership plan'),
    start_date: z.string().regex(isoDateRegex, 'Select a valid start date (YYYY-MM-DD)'),
  })
  .superRefine((data, ctx) => {
    const check = validatePublicStartDate(data.start_date);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['start_date'],
        message: check.error || 'Invalid start date',
      });
    }
  });

export const submitPaymentProofSchema = z.object({
  utr_number: z
    .string()
    .transform(normalizeUtr)
    .refine((v) => /^\d{12}$/.test(v), UTR_12_DIGIT_ERROR),
});

const optionalUtrSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = normalizeUtr(val);
    return trimmed === '' ? null : trimmed;
  })
  .refine((v) => v === null || /^\d{12}$/.test(v), UTR_12_DIGIT_ERROR);

export const createMemberOwnerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z
    .string()
    .transform(normalizeIndianPhone)
    .refine((v) => /^[6-9]\d{9}$/.test(v), INDIAN_MOBILE_ERROR),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')).nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  plan_id: z.string().uuid('Select a valid membership plan'),
  start_date: z.string().regex(isoDateRegex, 'Select a valid start date'),
  initial_payment_status: z.enum(['pending', 'paid']).default('pending'),
  payment_method: z.enum(['upi_qr', 'cash', 'bank_transfer', 'other']).default('upi_qr'),
  utr_number: optionalUtrSchema.optional(),
  payment_notes: z.string().trim().max(300).optional().nullable(),
});

export const updateMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .transform(normalizeIndianPhone)
    .refine((v) => /^[6-9]\d{9}$/.test(v), INDIAN_MOBILE_ERROR)
    .optional(),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')).nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  is_active: z.boolean().optional(),
});

export const renewMembershipSchema = z.object({
  plan_id: z.string().uuid('Select a valid membership plan'),
  start_date: z.string().regex(isoDateRegex, 'Select a valid start date'),
  payment_status: z.enum(['pending', 'paid']).default('pending'),
  payment_method: z.enum(['upi_qr', 'cash', 'bank_transfer', 'other']).default('upi_qr'),
  utr_number: optionalUtrSchema.optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const approvePaymentSchema = z.object({
  notes: z.string().trim().max(300).optional().nullable(),
});

export const rejectPaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a rejection reason (min 3 characters)').max(300),
});

export const updateSettingsSchema = z.object({
  gym_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(250).optional().nullable(),
  upi_id: z
    .string()
    .trim()
    .max(100)
    .refine((v) => v === '' || /^[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+$/.test(v), 'Invalid UPI ID format (e.g. gymname@upi)')
    .optional()
    .nullable(),
  payment_instructions: z.string().trim().max(1000).optional(),
  member_id_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,8}$/, 'Prefix must be 1–8 uppercase letters or digits')
    .optional(),
  expiring_soon_days: z.coerce.number().int().min(1).max(30).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
});

export const dateRangeQuerySchema = z.object({
  from: z.string().regex(isoDateRegex).optional(),
  to: z.string().regex(isoDateRegex).optional(),
});

export const csvImportSchema = z.object({
  csv: z
    .string({ required_error: 'CSV content is required' })
    .min(1, 'CSV content is required')
    .max(900_000, 'CSV file is too large (max ~900 KB)'),
});
