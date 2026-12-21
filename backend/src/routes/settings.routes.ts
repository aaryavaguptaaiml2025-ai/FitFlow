import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { imageUpload, uploadGymQrImage } from '../services/storage.service.js';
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

export default router;
