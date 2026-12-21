import { Router } from 'express';
import crypto from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { requireAuthenticated } from '../middleware/auth.js';
import { authWriteLimiter, codeValidationLimiter } from '../middleware/rateLimit.js';
import { hashAccessCode } from '../utils/accessCodes.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import {
  normalizeSlug,
  registerOwnerSchema,
  validateAccessCodeSchema,
} from '../utils/validation.js';

const router = Router();

interface ValidationRpcResult {
  valid: boolean;
  reason: 'ok' | 'invalid' | 'used' | 'revoked' | 'expired';
  message?: string;
  expires_at?: string;
}

/**
 * POST /api/auth/validate-access-code
 * Rate-limited server-side check of a private access code before registration.
 * Never exposes code hashes or administrative records.
 */
router.post('/validate-access-code', codeValidationLimiter, async (req, res, next) => {
  try {
    const input = validateAccessCodeSchema.parse(req.body);
    const codeHash = hashAccessCode(input.access_code);

    const { data, error } = await supabaseAdmin.rpc('validate_access_code_status', {
      p_code_hash: codeHash,
    });

    if (error) throw mapPostgresError(error);

    const result = data as ValidationRpcResult | null;
    if (!result || !result.valid) {
      const statusCode =
        result?.reason === 'used'
          ? 409
          : result?.reason === 'expired' || result?.reason === 'revoked'
            ? 410
            : 400;
      throw new AppError(result?.message || 'Invalid registration access code.', statusCode, {
        reason: result?.reason || 'invalid',
      });
    }

    res.json({
      valid: true,
      expires_at: result.expires_at,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/register-owner
 * Private gym owner registration gated by a single-use access code.
 * Atomically redeems the code and creates the gym in pending_approval state.
 * Failed validations or auth errors never consume the access code.
 */
router.post('/register-owner', authWriteLimiter, async (req, res, next) => {
  let createdAuthUserId: string | null = null;

  try {
    const input = registerOwnerSchema.parse(req.body);
    const normalizedEmail = input.email.toLowerCase();
    const codeHash = hashAccessCode(input.access_code);

    // 1. Validate code state BEFORE creating Auth user (fast fail, non-consuming)
    const { data: codeCheck, error: checkErr } = await supabaseAdmin.rpc(
      'validate_access_code_status',
      { p_code_hash: codeHash }
    );
    if (checkErr) throw mapPostgresError(checkErr);

    const checkResult = codeCheck as ValidationRpcResult | null;
    if (!checkResult || !checkResult.valid) {
      const statusCode =
        checkResult?.reason === 'used'
          ? 409
          : checkResult?.reason === 'expired' || checkResult?.reason === 'revoked'
            ? 410
            : 400;
      throw new AppError(
        checkResult?.message || 'Invalid registration access code.',
        statusCode
      );
    }

    // 2. Check email and gym slug availability BEFORE creating Auth user
    const { data: existingUser } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existingUser) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    let slug = input.gym_slug ? normalizeSlug(input.gym_slug) : normalizeSlug(input.gym_name);
    if (!slug || slug.length < 2) {
      slug = `gym-${crypto.randomBytes(3).toString('hex')}`;
    }

    const { data: existingSlug } = await supabaseAdmin
      .from('gyms')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (existingSlug) {
      if (input.gym_slug) {
        throw new AppError('This registration URL slug is already taken. Choose another.', 409);
      }
      slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    // 3. Create Supabase Auth user (role forced to 'owner', never accepted from request)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name,
        role: 'owner',
      },
    });

    if (authError || !authData.user) {
      const msg = authError?.message || 'Could not create owner account.';
      throw new AppError(msg, authError?.message?.toLowerCase().includes('already') ? 409 : 400);
    }

    createdAuthUserId = authData.user.id;

    // 4. Atomically lock & redeem access code + insert pending_approval gym, owner user, and settings
    const prefix =
      input.gym_name
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4) || 'GYM';

    const { data: redeemed, error: redeemErr } = await supabaseAdmin.rpc(
      'redeem_code_and_create_gym_atomic',
      {
        p_code_hash: codeHash,
        p_user_id: createdAuthUserId,
        p_full_name: input.full_name,
        p_email: normalizedEmail,
        p_gym_name: input.gym_name,
        p_gym_slug: slug,
        p_phone: input.phone || null,
        p_address: input.address || null,
        p_id_prefix: prefix,
      }
    );

    if (redeemErr || !redeemed) {
      // Rollback Auth user so no orphan user remains and the code wasn't consumed by a failed registration
      await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
      createdAuthUserId = null;
      throw mapPostgresError(redeemErr);
    }

    const gymResult = redeemed as {
      gym_id: string;
      name: string;
      slug: string;
      status: string;
      is_active: boolean;
    };

    res.status(201).json({
      message:
        'Gym account registered and pending Super Admin approval. You will be able to access your dashboard once activated.',
      gym: {
        id: gymResult.gym_id,
        name: gymResult.name,
        slug: gymResult.slug,
        status: gymResult.status,
        is_active: gymResult.is_active,
      },
    });
  } catch (err) {
    if (createdAuthUserId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
      } catch (cleanupErr) {
        console.error('Failed to rollback auth user after registration error:', cleanupErr);
      }
    }
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile, plus gym & settings for owners.
 * Works for super_admin (gym: null) and pending/suspended owners so UI can show exact status.
 */
router.get('/me', requireAuthenticated, async (req, res, next) => {
  try {
    const authUser = req.authUser!;

    if (authUser.role === 'super_admin' || !authUser.gymId) {
      res.json({
        user: authUser,
        gym: null,
        settings: null,
      });
      return;
    }

    const [{ data: gym, error: gymErr }, { data: settings, error: settingsErr }] =
      await Promise.all([
        supabaseAdmin.from('gyms').select('*').eq('id', authUser.gymId).single(),
        supabaseAdmin.from('gym_settings').select('*').eq('gym_id', authUser.gymId).single(),
      ]);

    if (gymErr) throw mapPostgresError(gymErr);
    if (settingsErr && settingsErr.code !== 'PGRST116') throw mapPostgresError(settingsErr);

    res.json({
      user: authUser,
      gym,
      settings: settings ?? null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
