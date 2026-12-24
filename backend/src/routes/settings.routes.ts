import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import {
  BRANDING_BUCKET,
  imageUpload,
  removeStorageObject,
  uploadGymBrandingImage,
  uploadGymQrImage,
} from '../services/storage.service.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import { updateSettingsSchema } from '../utils/validation.js';

const router = Router();
router.use(requireOwner);

router.get('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;

    const [{ data: gym, error: gymErr }, { data: settings, error: setErr }] = await Promise.all([
      supabaseAdmin.from('gyms').select('*').eq('id', gymId).single(),
      supabaseAdmin.from('gym_settings').select('*').eq('gym_id', gymId).single(),
    ]);

    if (gymErr) throw mapPostgresError(gymErr);
    if (setErr) throw mapPostgresError(setErr);

    res.json({ gym, settings });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const input = updateSettingsSchema.parse(req.body);

    const gymUpdates: Record<string, unknown> = {};
    if (input.gym_name !== undefined) gymUpdates.name = input.gym_name;
    if (input.phone !== undefined) gymUpdates.phone = input.phone || null;
    if (input.address !== undefined) gymUpdates.address = input.address || null;

    if (Object.keys(gymUpdates).length > 0) {
      const { error: gymErr } = await supabaseAdmin
        .from('gyms')
        .update(gymUpdates)
        .eq('id', gymId);
      if (gymErr) throw mapPostgresError(gymErr);
    }

    const settingsUpdates: Record<string, unknown> = {};
    if (input.upi_id !== undefined) settingsUpdates.upi_id = input.upi_id || null;
    if (input.payment_instructions !== undefined) {
      settingsUpdates.payment_instructions = input.payment_instructions;
    }
    if (input.member_id_prefix !== undefined) {
      settingsUpdates.member_id_prefix = input.member_id_prefix;
    }
    if (input.expiring_soon_days !== undefined) {
      settingsUpdates.expiring_soon_days = input.expiring_soon_days;
    }
    if (input.currency !== undefined) {
      settingsUpdates.currency = input.currency;
    }

    if (Object.keys(settingsUpdates).length > 0) {
      const { error: setErr } = await supabaseAdmin
        .from('gym_settings')
        .update(settingsUpdates)
        .eq('gym_id', gymId);
      if (setErr) throw mapPostgresError(setErr);
    }

    const [{ data: gym }, { data: settings }] = await Promise.all([
      supabaseAdmin.from('gyms').select('*').eq('id', gymId).single(),
      supabaseAdmin.from('gym_settings').select('*').eq('gym_id', gymId).single(),
    ]);

    res.json({
      message: 'Settings saved successfully.',
      gym,
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/settings/upi-qr
 * Upload the gym owner's existing UPI QR code image (PNG/JPG/WebP, max 5MB).
 */
router.post('/upi-qr', imageUpload.single('qr_image'), async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    if (!req.file) {
      throw new AppError('Please select a QR code image file to upload.', 400);
    }

    const { data: current } = await supabaseAdmin
      .from('gym_settings')
      .select('upi_qr_path')
      .eq('gym_id', gymId)
      .single();

    const { path, publicUrl } = await uploadGymQrImage(gymId, req.file, current?.upi_qr_path);

    const { data: settings, error } = await supabaseAdmin
      .from('gym_settings')
      .update({
        upi_qr_path: path,
        upi_qr_url: publicUrl,
      })
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'UPI QR code uploaded successfully.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/settings/logo
 * Upload or replace the gym logo (PNG/JPG/WebP, max 5MB).
 */
router.post('/logo', imageUpload.single('logo'), async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    if (!req.file) {
      throw new AppError('Please select a logo image file to upload.', 400);
    }

    const { data: current } = await supabaseAdmin
      .from('gym_settings')
      .select('logo_path')
      .eq('gym_id', gymId)
      .single();

    const { path, publicUrl } = await uploadGymBrandingImage(
      gymId,
      'logo',
      req.file,
      current?.logo_path
    );

    const { data: settings, error } = await supabaseAdmin
      .from('gym_settings')
      .update({
        logo_path: path,
        logo_url: publicUrl,
      })
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Gym logo uploaded successfully.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/settings/logo
 * Remove the gym logo.
 */
router.delete('/logo', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { data: current } = await supabaseAdmin
      .from('gym_settings')
      .select('logo_path')
      .eq('gym_id', gymId)
      .single();

    if (current?.logo_path) {
      await removeStorageObject(BRANDING_BUCKET, current.logo_path);
    }

    const { data: settings, error } = await supabaseAdmin
      .from('gym_settings')
      .update({
        logo_path: null,
        logo_url: null,
      })
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Gym logo removed.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/settings/cover-photo
 * Upload or replace the optional gym cover photo (PNG/JPG/WebP, max 5MB).
 */
router.post('/cover-photo', imageUpload.single('cover_photo'), async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    if (!req.file) {
      throw new AppError('Please select a cover photo file to upload.', 400);
    }

    const { data: current } = await supabaseAdmin
      .from('gym_settings')
      .select('cover_photo_path')
      .eq('gym_id', gymId)
      .single();

    const { path, publicUrl } = await uploadGymBrandingImage(
      gymId,
      'cover',
      req.file,
      current?.cover_photo_path
    );

    const { data: settings, error } = await supabaseAdmin
      .from('gym_settings')
      .update({
        cover_photo_path: path,
        cover_photo_url: publicUrl,
      })
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Cover photo uploaded successfully.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/settings/cover-photo
 * Remove the optional gym cover photo.
 */
router.delete('/cover-photo', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { data: current } = await supabaseAdmin
      .from('gym_settings')
      .select('cover_photo_path')
      .eq('gym_id', gymId)
      .single();

    if (current?.cover_photo_path) {
      await removeStorageObject(BRANDING_BUCKET, current.cover_photo_path);
    }

    const { data: settings, error } = await supabaseAdmin
      .from('gym_settings')
      .update({
        cover_photo_path: null,
        cover_photo_url: null,
      })
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Cover photo removed.',
      settings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/settings/account
 * Permanently deletes the owner's gym, associated records (via DB cascade),
 * uploaded branding/member/proof storage objects, and Supabase Auth account.
 * Requires explicit confirmation matching the gym's slug.
 */
router.delete('/account', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const ownerId = req.authUser!.id;
    const confirmSlug = String(req.body?.confirm_slug || '').trim().toLowerCase();

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, slug')
      .eq('id', gymId)
      .single();

    if (gymErr || !gym) {
      throw new AppError('Gym account not found.', 404);
    }

    if (!confirmSlug || confirmSlug !== gym.slug.toLowerCase()) {
      throw new AppError(
        `Please type your exact gym URL slug ("${gym.slug}") to confirm permanent deletion.`,
        400
      );
    }

    // Best-effort cleanup of stored branding, member photos, and payment proofs scoped to gymId
    const [{ data: settings }, { data: members }, { data: proofs }] = await Promise.all([
      supabaseAdmin
        .from('gym_settings')
        .select('logo_path, cover_photo_path, upi_qr_path')
        .eq('gym_id', gymId)
        .maybeSingle(),
      supabaseAdmin
        .from('members')
        .select('photo_path')
        .eq('gym_id', gymId)
        .not('photo_path', 'is', null),
      supabaseAdmin
        .from('payments')
        .select('screenshot_path')
        .eq('gym_id', gymId)
        .not('screenshot_path', 'is', null),
    ]);

    const removals: Promise<unknown>[] = [];
    if (settings?.logo_path) removals.push(removeStorageObject(BRANDING_BUCKET, settings.logo_path));
    if (settings?.cover_photo_path) {
      removals.push(removeStorageObject(BRANDING_BUCKET, settings.cover_photo_path));
    }
    if (settings?.upi_qr_path) {
      removals.push(removeStorageObject('upi-qr-codes', settings.upi_qr_path));
    }
    for (const m of members ?? []) {
      if (m.photo_path) removals.push(removeStorageObject('member-photos', m.photo_path));
    }
    for (const p of proofs ?? []) {
      if (p.screenshot_path) removals.push(removeStorageObject('payment-proofs', p.screenshot_path));
    }
    await Promise.allSettled(removals);

    // Delete gym (DB foreign keys cascade to settings, plans, members, memberships, payments, access logs/devices/tokens)
    const { error: deleteGymErr } = await supabaseAdmin
      .from('gyms')
      .delete()
      .eq('id', gymId);

    if (deleteGymErr) throw mapPostgresError(deleteGymErr);

    // Delete public user profile row & Supabase Auth account
    await supabaseAdmin.from('users').delete().eq('id', ownerId);
    const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(ownerId);
    if (authDelErr) {
      console.error('Auth user deletion warning after gym delete:', authDelErr.message);
    }

    res.json({
      deleted: true,
      message: 'Your gym account and associated data have been permanently deleted.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
