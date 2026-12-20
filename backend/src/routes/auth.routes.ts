import { Router } from 'express';
import crypto from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { authWriteLimiter } from '../middleware/rateLimit.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import { normalizeSlug, registerOwnerSchema } from '../utils/validation.js';

const router = Router();

/**
 * POST /api/auth/register-owner
 * Creates a new gym owner account, gym tenant, and default gym_settings row.
 */
router.post('/register-owner', authWriteLimiter, async (req, res, next) => {
  try {
    const input = registerOwnerSchema.parse(req.body);
    let slug = input.gym_slug ? normalizeSlug(input.gym_slug) : normalizeSlug(input.gym_name);
    if (!slug || slug.length < 2) {
      slug = `gym-${crypto.randomBytes(3).toString('hex')}`;
    }

    // Ensure slug uniqueness (append short suffix if auto-generated slug collided)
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

    // 1. Create Supabase Auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: input.email.toLowerCase(),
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

    const userId = authData.user.id;

    // 2. Create Gym record (rollback auth user if this fails)
    const { data: gym, error: gymError } = await supabaseAdmin
      .from('gyms')
      .insert({
        name: input.gym_name,
        slug,
        owner_email: input.email.toLowerCase(),
        phone: input.phone || null,
        address: input.address || null,
      })
      .select('*')
      .single();

    if (gymError || !gym) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw mapPostgresError(gymError);
    }

    // 3. Create users profile row + default gym_settings
    const prefix = input.gym_name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'GYM';

    const { error: profileError } = await supabaseAdmin.from('users').insert({
      id: userId,
      gym_id: gym.id,
      full_name: input.full_name,
      email: input.email.toLowerCase(),
      role: 'owner',
    });

    if (profileError) {
      await supabaseAdmin.from('gyms').delete().eq('id', gym.id);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw mapPostgresError(profileError);
    }

    const { error: settingsError } = await supabaseAdmin.from('gym_settings').insert({
      gym_id: gym.id,
      member_id_prefix: prefix,
    });

    if (settingsError) {
      await supabaseAdmin.from('users').delete().eq('id', userId);
      await supabaseAdmin.from('gyms').delete().eq('id', gym.id);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw mapPostgresError(settingsError);
    }

    res.status(201).json({
      message: 'Gym account created successfully. You can now log in.',
      gym: {
        id: gym.id,
        name: gym.name,
        slug: gym.slug,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the authenticated owner's profile, gym details, and settings.
 */
router.get('/me', requireOwner, async (req, res, next) => {
  try {
    const authUser = req.authUser!;

    const [{ data: gym, error: gymErr }, { data: settings, error: settingsErr }] = await Promise.all([
      supabaseAdmin.from('gyms').select('*').eq('id', authUser.gymId).single(),
      supabaseAdmin.from('gym_settings').select('*').eq('gym_id', authUser.gymId).single(),
    ]);

    if (gymErr) throw mapPostgresError(gymErr);
    if (settingsErr && settingsErr.code !== 'PGRST116') throw mapPostgresError(settingsErr);

    res.json({
      user: authUser,
      gym,
      settings,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
