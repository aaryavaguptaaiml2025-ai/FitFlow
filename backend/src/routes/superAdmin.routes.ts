import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireSuperAdmin } from '../middleware/auth.js';
import {
  computeEffectiveCodeStatus,
  generateRawAccessCode,
  hashAccessCode,
} from '../utils/accessCodes.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import { createAccessCodeSchema, suspendGymSchema } from '../utils/validation.js';

const router = Router();
router.use(requireSuperAdmin);

interface AccessCodeRow {
  id: string;
  status: 'unused' | 'used' | 'revoked';
  expires_in_hours: number;
  note: string | null;
  created_by: string;
  created_at: string;
  expires_at: string;
  redeemed_by_user_id: string | null;
  redeemed_by_gym_id: string | null;
  redeemed_at: string | null;
  revoked_at: string | null;
}

/**
 * GET /api/super-admin/access-codes
 * Lists all access codes (without code_hash!) along with creator and redeemed gym/owner details.
 */
router.get('/access-codes', async (_req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('access_codes')
      .select(`
        id,
        status,
        expires_in_hours,
        note,
        created_by,
        created_at,
        expires_at,
        redeemed_by_user_id,
        redeemed_by_gym_id,
        redeemed_at,
        revoked_at
      `)
      .order('created_at', { ascending: false });

    if (error) throw mapPostgresError(error);

    const rows = (data ?? []) as AccessCodeRow[];
    const gymIds = Array.from(
      new Set(rows.map((r) => r.redeemed_by_gym_id).filter((id): id is string => Boolean(id)))
    );
    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.redeemed_by_user_id, r.created_by])
          .filter((id): id is string => Boolean(id))
      )
    );

    const [{ data: gyms }, { data: users }] = await Promise.all([
      gymIds.length > 0
        ? supabaseAdmin.from('gyms').select('id, name, slug, status, is_active').in('id', gymIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string; slug: string; status: string; is_active: boolean }> }),
      userIds.length > 0
        ? supabaseAdmin.from('users').select('id, full_name, email').in('id', userIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string; email: string }> }),
    ]);

    const gymMap = new Map((gyms ?? []).map((g) => [g.id, g]));
    const userMap = new Map((users ?? []).map((u) => [u.id, u]));

    const nowMs = Date.now();
    const accessCodes = rows.map((row) => ({
      id: row.id,
      status: computeEffectiveCodeStatus(row.status, row.expires_at, nowMs),
      raw_status: row.status,
      expires_in_hours: row.expires_in_hours,
      note: row.note,
      created_at: row.created_at,
      expires_at: row.expires_at,
      redeemed_at: row.redeemed_at,
      revoked_at: row.revoked_at,
      created_by_user: userMap.get(row.created_by) ?? null,
      redeemed_owner: row.redeemed_by_user_id ? userMap.get(row.redeemed_by_user_id) ?? null : null,
      redeemed_gym: row.redeemed_by_gym_id ? gymMap.get(row.redeemed_by_gym_id) ?? null : null,
    }));

    res.json({ access_codes: accessCodes });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/super-admin/access-codes
 * Generates a cryptographically random access code, stores only its SHA-256 hash,
 * and returns the plaintext code ONCE in this response. Never logs the raw code.
 */
router.post('/access-codes', async (req, res, next) => {
  try {
    const superAdminId = req.authUser!.id;
    const input = createAccessCodeSchema.parse(req.body);

    const rawCode = generateRawAccessCode();
    const codeHash = hashAccessCode(rawCode);
    const expiresAt = new Date(Date.now() + input.expires_in_hours * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabaseAdmin
      .from('access_codes')
      .insert({
        code_hash: codeHash,
        status: 'unused',
        expires_in_hours: input.expires_in_hours,
        note: input.note || null,
        created_by: superAdminId,
        expires_at: expiresAt,
      })
      .select('id, status, expires_in_hours, note, created_at, expires_at')
      .single();

    if (error || !data) throw mapPostgresError(error);

    res.status(201).json({
      message: 'Access code generated. Copy and share it securely — it will not be shown again.',
      plain_code: rawCode,
      access_code: {
        ...data,
        status: 'unused',
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/super-admin/access-codes/:id/revoke
 * Revokes an unused access code.
 */
router.post('/access-codes/:id/revoke', async (req, res, next) => {
  try {
    const superAdminId = req.authUser!.id;
    const id = String(req.params.id || '').trim();

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('access_codes')
      .select('id, status, expires_at')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw mapPostgresError(fetchErr);
    if (!existing) throw new AppError('Access code not found.', 404);

    if (existing.status === 'used') {
      throw new AppError('Cannot revoke an access code that has already been redeemed.', 409);
    }
    if (existing.status === 'revoked') {
      throw new AppError('This access code is already revoked.', 409);
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('access_codes')
      .update({
        status: 'revoked',
        revoked_by: superAdminId,
        revoked_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'unused')
      .select('id, status, expires_in_hours, note, created_at, expires_at, revoked_at')
      .single();

    if (updateErr) throw mapPostgresError(updateErr);

    res.json({
      message: 'Access code revoked.',
      access_code: updated,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/super-admin/gyms
 * Lists all gyms across the platform for Super Admin activation / payment / suspension management.
 */
router.get('/gyms', async (_req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('gyms')
      .select('id, name, slug, owner_email, phone, address, status, is_active, created_at, activated_at, suspended_reason')
      .order('created_at', { ascending: false });

    if (error) throw mapPostgresError(error);

    res.json({ gyms: data ?? [] });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/super-admin/gyms/:id/activate
 * Activates a pending_approval, pending_payment, or suspended gym.
 */
router.post('/gyms/:id/activate', async (req, res, next) => {
  try {
    const superAdminId = req.authUser!.id;
    const id = String(req.params.id || '').trim();

    const { data: gym, error } = await supabaseAdmin
      .from('gyms')
      .update({
        status: 'active',
        is_active: true,
        activated_at: new Date().toISOString(),
        activated_by: superAdminId,
        suspended_reason: null,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!gym) throw new AppError('Gym not found.', 404);

    res.json({
      message: `${gym.name} is now active.`,
      gym,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/super-admin/gyms/:id/pending-payment
 * Marks a gym as pending_payment (disables dashboard access until paid & activated).
 */
router.post('/gyms/:id/pending-payment', async (req, res, next) => {
  try {
    const id = String(req.params.id || '').trim();

    const { data: gym, error } = await supabaseAdmin
      .from('gyms')
      .update({
        status: 'pending_payment',
        is_active: false,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!gym) throw new AppError('Gym not found.', 404);

    res.json({
      message: `${gym.name} marked as Pending Payment.`,
      gym,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/super-admin/gyms/:id/suspend
 * Suspends a gym (backend immediately blocks owner dashboard & public member QR registration).
 */
router.post('/gyms/:id/suspend', async (req, res, next) => {
  try {
    const id = String(req.params.id || '').trim();
    const input = suspendGymSchema.parse(req.body);

    const { data: gym, error } = await supabaseAdmin
      .from('gyms')
      .update({
        status: 'suspended',
        is_active: false,
        suspended_reason: input.reason,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!gym) throw new AppError('Gym not found.', 404);

    res.json({
      message: `${gym.name} has been suspended.`,
      gym,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
