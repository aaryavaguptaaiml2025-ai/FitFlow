import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { DEFAULT_PLAN_MONTHS, type PlanType } from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import { createPlanSchema, updatePlanSchema } from '../utils/validation.js';

const router = Router();
router.use(requireOwner);

router.get('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const { data, error } = await supabaseAdmin
      .from('membership_plans')
      .select('*')
      .eq('gym_id', gymId)
      .order('is_active', { ascending: false })
      .order('price', { ascending: true });

    if (error) throw mapPostgresError(error);
    res.json({ plans: data ?? [] });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const input = createPlanSchema.parse(req.body);

    const durationMonths =
      input.plan_type === 'custom'
        ? null
        : input.duration_months ?? DEFAULT_PLAN_MONTHS[input.plan_type];
    const durationDays = input.plan_type === 'custom' ? input.duration_days ?? 1 : null;

    const { data, error } = await supabaseAdmin
      .from('membership_plans')
      .insert({
        gym_id: gymId,
        name: input.name,
        description: input.description || null,
        plan_type: input.plan_type,
        duration_months: durationMonths,
        duration_days: durationDays,
        price: input.price,
        is_active: input.is_active,
      })
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    res.status(201).json({ plan: data });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const { id } = req.params;
    const input = updatePlanSchema.parse(req.body);

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('membership_plans')
      .select('*')
      .eq('id', id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (fetchErr) throw mapPostgresError(fetchErr);
    if (!existing) throw new AppError('Membership plan not found.', 404);

    const planType = (input.plan_type ?? existing.plan_type) as PlanType;
    let durationMonths: number | null = existing.duration_months;
    let durationDays: number | null = existing.duration_days;

    if (planType === 'custom') {
      durationMonths = null;
      durationDays = input.duration_days ?? existing.duration_days ?? 30;
    } else {
      durationDays = null;
      durationMonths =
        input.duration_months ?? DEFAULT_PLAN_MONTHS[planType];
    }

    const { data, error } = await supabaseAdmin
      .from('membership_plans')
      .update({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        plan_type: planType,
        duration_months: durationMonths,
        duration_days: durationDays,
        ...(input.price !== undefined ? { price: input.price } : {}),
        ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
      })
      .eq('id', id)
      .eq('gym_id', gymId)
      .select('*')
      .single();

    if (error) throw mapPostgresError(error);
    res.json({ plan: data });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId;
    const { id } = req.params;

    const { count, error: refErr } = await supabaseAdmin
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('gym_id', gymId)
      .eq('plan_id', id);

    if (refErr) throw mapPostgresError(refErr);

    if ((count ?? 0) > 0) {
      // Soft-deactivate so historical memberships remain intact
      const { data, error } = await supabaseAdmin
        .from('membership_plans')
        .update({ is_active: false })
        .eq('id', id)
        .eq('gym_id', gymId)
        .select('*')
        .single();
      if (error) throw mapPostgresError(error);
      res.json({
        plan: data,
        deactivated: true,
        message: 'Plan is used by existing memberships, so it was deactivated instead of deleted.',
      });
      return;
    }

    const { data: deletedRows, error } = await supabaseAdmin
      .from('membership_plans')
      .delete()
      .eq('id', id)
      .eq('gym_id', gymId)
      .select('id');

    if (error) throw mapPostgresError(error);
    if (!deletedRows || deletedRows.length === 0) {
      throw new AppError('Membership plan not found.', 404);
    }
    res.json({ deleted: true, message: 'Membership plan deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
