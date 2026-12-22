import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { createMemberPhotoSignedUrl, createProofSignedUrl } from '../services/storage.service.js';
import { mapPostgresError } from '../utils/errors.js';
import { approvePaymentSchema, rejectPaymentSchema } from '../utils/validation.js';

const router = Router();
router.use(requireOwner);

/**
 * GET /api/payments
 * Lists all payments for the gym with optional ?status= and ?search= filters.
 */
router.get('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const status = String(req.query.status || '').trim();
    const from = String(req.query.from || '').trim();
    const to = String(req.query.to || '').trim();

    let query = supabaseAdmin
      .from('payments')
      .select(`
        id, member_id, membership_id, plan_id, amount, payment_method, utr_number,
        screenshot_path, status, submitted_at, verified_by, verified_at, rejection_reason,
        notes, submission_token, created_at, updated_at,
        members ( id, member_code, full_name, phone ),
        membership_plans ( id, name, plan_type ),
        memberships ( id, start_date, end_date, status, is_renewal )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      query = query.gte('created_at', `${from}T00:00:00.000Z`);
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      query = query.lte('created_at', `${to}T23:59:59.999Z`);
    }

    const { data, error } = await query;
    if (error) throw mapPostgresError(error);

    const payments = await Promise.all(
      (data ?? []).map(async (p) => ({
        ...p,
        screenshot_url: await createProofSignedUrl(p.screenshot_path),
      }))
    );

    res.json({ payments });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/payments/pending-verification
 * Dedicated queue for manual gym owner verification.
 */
router.get('/pending-verification', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;

    const { data, error } = await supabaseAdmin
      .from('payments')
      .select(`
        id, member_id, membership_id, plan_id, amount, payment_method, utr_number,
        screenshot_path, status, submitted_at, notes, created_at,
        members ( id, member_code, full_name, phone, photo_path ),
        membership_plans ( id, name, plan_type, duration_months, duration_days ),
        memberships ( id, start_date, end_date, status, is_renewal )
      `)
      .eq('gym_id', gymId)
      .eq('status', 'pending_verification')
      .order('submitted_at', { ascending: true });

    if (error) throw mapPostgresError(error);

    const payments = await Promise.all(
      (data ?? []).map(async (p) => {
        const rawMember = Array.isArray(p.members) ? p.members[0] : p.members;
        const memberPhotoUrl = rawMember
          ? await createMemberPhotoSignedUrl((rawMember as { photo_path?: string | null }).photo_path)
          : null;
        return {
          ...p,
          members: rawMember
            ? {
                id: rawMember.id,
                member_code: rawMember.member_code,
                full_name: rawMember.full_name,
                phone: rawMember.phone,
                photo_url: memberPhotoUrl,
              }
            : null,
          screenshot_url: await createProofSignedUrl(p.screenshot_path),
        };
      })
    );

    res.json({ payments });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/payments/:id/approve
 * Atomic owner-only approval via Postgres RPC with row locking (prevents double approval).
 */
router.post('/:id/approve', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const ownerId = req.authUser!.id;
    const { id } = req.params;
    const input = approvePaymentSchema.parse(req.body ?? {});

    const { data, error } = await supabaseAdmin.rpc('approve_payment_atomic', {
      p_payment_id: id,
      p_gym_id: gymId,
      p_verified_by: ownerId,
      p_notes: input.notes ?? null,
    });

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Payment approved and membership activated.',
      result: data,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/payments/:id/reject
 * Atomic owner-only rejection storing reason so the member can resubmit corrected details.
 */
router.post('/:id/reject', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const ownerId = req.authUser!.id;
    const { id } = req.params;
    const input = rejectPaymentSchema.parse(req.body);

    const { data, error } = await supabaseAdmin.rpc('reject_payment_atomic', {
      p_payment_id: id,
      p_gym_id: gymId,
      p_verified_by: ownerId,
      p_reason: input.reason,
    });

    if (error) throw mapPostgresError(error);

    res.json({
      message: 'Payment rejected. The member can now submit corrected payment details.',
      result: data,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
