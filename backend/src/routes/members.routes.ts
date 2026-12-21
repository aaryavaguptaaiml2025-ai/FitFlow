import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { createProofSignedUrl } from '../services/storage.service.js';
import {
  calculateMembershipEndDate,
  computeMembershipStatus,
  getTodayDateString,
  resolveRenewalStartDate,
  type PlanType,
} from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import {
  createMemberOwnerSchema,
  normalizeUtr,
  renewMembershipSchema,
  updateMemberSchema,
} from '../utils/validation.js';

const router = Router();
router.use(requireOwner);

/**
 * GET /api/members
 * Supports ?search=... and ?status=...
 */
router.get('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    await syncGymStatuses(gymId);

    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();

    let query = supabaseAdmin
      .from('members')
      .select(`
        id, member_code, full_name, phone, email, notes, is_active, current_status, created_at, updated_at,
        memberships (
          id, plan_id, plan_name_snapshot, fee_snapshot, start_date, end_date, status, is_renewal, created_at
        )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('current_status', status);
    }

    if (search) {
      const safe = search.replace(/[%_,()]/g, '');
      if (safe) {
        query = query.or(
          `full_name.ilike.%${safe}%,phone.ilike.%${safe}%,member_code.ilike.%${safe}%`
        );
      }
    }

    const { data, error } = await query;
    if (error) throw mapPostgresError(error);

    // Attach latest/primary membership for quick table display
    const enriched = (data ?? []).map((member) => {
      const ms = [...(member.memberships ?? [])].sort((a, b) => {
        if (a.end_date !== b.end_date) return b.end_date.localeCompare(a.end_date);
        return b.created_at.localeCompare(a.created_at);
      });
      const currentMembership =
        ms.find((x) => x.status === 'active' || x.status === 'expiring_soon') ?? ms[0] ?? null;

      return {
        ...member,
        current_membership: currentMembership,
      };
    });

    res.json({ members: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/members/:id
 * Full member profile with membership history and payment history.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;
    await syncGymStatuses(gymId);

    const [{ data: member, error: memErr }, { data: memberships, error: msErr }, { data: payments, error: payErr }] =
      await Promise.all([
        supabaseAdmin
          .from('members')
          .select('*')
          .eq('id', id)
          .eq('gym_id', gymId)
          .maybeSingle(),
        supabaseAdmin
          .from('memberships')
          .select('*')
          .eq('member_id', id)
          .eq('gym_id', gymId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('payments')
          .select(`
            *,
            membership_plans ( name )
          `)
          .eq('member_id', id)
          .eq('gym_id', gymId)
          .order('created_at', { ascending: false }),
      ]);

    if (memErr) throw mapPostgresError(memErr);
    if (!member) throw new AppError('Member not found.', 404);
    if (msErr) throw mapPostgresError(msErr);
    if (payErr) throw mapPostgresError(payErr);

    const paymentsWithUrls = await Promise.all(
      (payments ?? []).map(async (p) => ({
        ...p,
        screenshot_url: await createProofSignedUrl(p.screenshot_path),
      }))
    );

    res.json({
      member,
      memberships: memberships ?? [],
      payments: paymentsWithUrls,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/members
 * Owner manually adds a member (with optional immediate verified payment or pending payment).
 */
router.post('/', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const ownerId = req.authUser!.id;
    const input = createMemberOwnerSchema.parse(req.body);

    const { data: plan, error: planErr } = await supabaseAdmin
      .from('membership_plans')
      .select('*')
      .eq('id', input.plan_id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (planErr) throw mapPostgresError(planErr);
    if (!plan) throw new AppError('Selected membership plan not found.', 404);

    const normalizedUtr = input.utr_number ? normalizeUtr(input.utr_number) : null;

    if (normalizedUtr) {
      const { data: dup } = await supabaseAdmin
        .from('payments')
        .select('id')
        .eq('gym_id', gymId)
        .ilike('utr_number', normalizedUtr)
        .in('status', ['pending_verification', 'paid'])
        .maybeSingle();

      if (dup) {
        throw new AppError('This UTR / reference number already exists for another payment.', 409);
      }
    }

    const { data: memberCode, error: codeErr } = await supabaseAdmin.rpc('generate_member_code', {
      p_gym_id: gymId,
    });
    if (codeErr || !memberCode) throw mapPostgresError(codeErr);

    const { data: settings } = await supabaseAdmin
      .from('gym_settings')
      .select('expiring_soon_days')
      .eq('gym_id', gymId)
      .single();

    const endDate = calculateMembershipEndDate(
      input.start_date,
      plan.plan_type as PlanType,
      plan.duration_months,
      plan.duration_days
    );

    const isPaid = input.initial_payment_status === 'paid';
    const membershipStatus = isPaid
      ? computeMembershipStatus(endDate, getTodayDateString(), settings?.expiring_soon_days ?? 3)
      : 'pending_payment';

    const { data: member, error: memErr } = await supabaseAdmin
      .from('members')
      .insert({
        gym_id: gymId,
        member_code: memberCode,
        full_name: input.full_name,
        phone: input.phone,
        email: input.email || null,
        notes: input.notes || null,
        is_active: true,
        current_status: membershipStatus,
      })
      .select('*')
      .single();

    if (memErr || !member) throw mapPostgresError(memErr);

    const { data: membership, error: msErr } = await supabaseAdmin
      .from('memberships')
      .insert({
        gym_id: gymId,
        member_id: member.id,
        plan_id: plan.id,
        plan_name_snapshot: plan.name,
        fee_snapshot: plan.price,
        start_date: input.start_date,
        end_date: endDate,
        status: membershipStatus,
        is_renewal: false,
      })
      .select('*')
      .single();

    if (msErr || !membership) {
      await supabaseAdmin.from('members').delete().eq('id', member.id);
      throw mapPostgresError(msErr);
    }

    const { data: payment, error: payErr } = await supabaseAdmin
      .from('payments')
      .insert({
        gym_id: gymId,
        member_id: member.id,
        membership_id: membership.id,
        plan_id: plan.id,
        amount: plan.price,
        payment_method: input.payment_method,
        utr_number: normalizedUtr,
        status: isPaid ? 'paid' : 'pending',
        verified_by: isPaid ? ownerId : null,
        verified_at: isPaid ? new Date().toISOString() : null,
        notes: input.payment_notes || null,
      })
      .select('*')
      .single();

    if (payErr || !payment) {
      await supabaseAdmin.from('members').delete().eq('id', member.id);
      throw mapPostgresError(payErr);
    }

    await syncGymStatuses(gymId);

    res.status(201).json({ member, membership, payment });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/members/:id
 * Edit member details or suspend/reactivate member.
 */
router.patch('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;
    const input = updateMemberSchema.parse(req.body);

    const { data, error } = await supabaseAdmin
      .from('members')
      .update({
        ...(input.full_name !== undefined ? { full_name: input.full_name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
      })
      .eq('id', id)
      .eq('gym_id', gymId)
      .select('*')
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!data) throw new AppError('Member not found.', 404);

    await syncGymStatuses(gymId);

    const { data: refreshed } = await supabaseAdmin
      .from('members')
      .select('*')
      .eq('id', id)
      .eq('gym_id', gymId)
      .single();

    res.json({ member: refreshed ?? data });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/members/:id/renew
 * Renew membership or change plan. Correctly handles early renewals so remaining active days are NEVER lost.
 */
router.post('/:id/renew', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const ownerId = req.authUser!.id;
    const { id } = req.params;
    const input = renewMembershipSchema.parse(req.body);

    const [{ data: member, error: memErr }, { data: plan, error: planErr }, { data: settings }] =
      await Promise.all([
        supabaseAdmin.from('members').select('*').eq('id', id).eq('gym_id', gymId).maybeSingle(),
        supabaseAdmin
          .from('membership_plans')
          .select('*')
          .eq('id', input.plan_id)
          .eq('gym_id', gymId)
          .maybeSingle(),
        supabaseAdmin
          .from('gym_settings')
          .select('expiring_soon_days')
          .eq('gym_id', gymId)
          .single(),
      ]);

    if (memErr) throw mapPostgresError(memErr);
    if (!member) throw new AppError('Member not found.', 404);
    if (planErr) throw mapPostgresError(planErr);
    if (!plan) throw new AppError('Selected membership plan not found.', 404);

    const normalizedUtr = input.utr_number ? normalizeUtr(input.utr_number) : null;
    if (normalizedUtr) {
      const { data: dup } = await supabaseAdmin
        .from('payments')
        .select('id')
        .eq('gym_id', gymId)
        .ilike('utr_number', normalizedUtr)
        .in('status', ['pending_verification', 'paid'])
        .maybeSingle();

      if (dup) {
        throw new AppError('This UTR / reference number already exists for another payment.', 409);
      }
    }

    // Find latest active/expiring_soon membership so early renewals preserve remaining coverage
    const today = getTodayDateString();
    const { data: activeMs } = await supabaseAdmin
      .from('memberships')
      .select('id, end_date')
      .eq('gym_id', gymId)
      .eq('member_id', member.id)
      .in('status', ['active', 'expiring_soon'])
      .gte('end_date', today)
      .order('end_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { startDate, isEarlyRenewal } = resolveRenewalStartDate(
      input.start_date,
      activeMs?.end_date,
      today
    );

    const endDate = calculateMembershipEndDate(
      startDate,
      plan.plan_type as PlanType,
      plan.duration_months,
      plan.duration_days
    );

    const isPaid = input.payment_status === 'paid';
    const membershipStatus = isPaid
      ? computeMembershipStatus(endDate, today, settings?.expiring_soon_days ?? 3)
      : 'pending_payment';

    const { data: membership, error: msErr } = await supabaseAdmin
      .from('memberships')
      .insert({
        gym_id: gymId,
        member_id: member.id,
        plan_id: plan.id,
        plan_name_snapshot: plan.name,
        fee_snapshot: plan.price,
        start_date: startDate,
        end_date: endDate,
        status: membershipStatus,
        is_renewal: true,
        previous_membership_id: activeMs?.id ?? null,
      })
      .select('*')
      .single();

    if (msErr || !membership) throw mapPostgresError(msErr);

    const { data: payment, error: payErr } = await supabaseAdmin
      .from('payments')
      .insert({
        gym_id: gymId,
        member_id: member.id,
        membership_id: membership.id,
        plan_id: plan.id,
        amount: plan.price,
        payment_method: input.payment_method,
        utr_number: normalizedUtr,
        status: isPaid ? 'paid' : 'pending',
        verified_by: isPaid ? ownerId : null,
        verified_at: isPaid ? new Date().toISOString() : null,
        notes: input.notes || null,
      })
      .select('*')
      .single();

    if (payErr || !payment) {
      await supabaseAdmin.from('memberships').delete().eq('id', membership.id);
      throw mapPostgresError(payErr);
    }

    await syncGymStatuses(gymId);

    res.status(201).json({
      membership,
      payment,
      early_renewal_adjusted: isEarlyRenewal && startDate !== input.start_date,
      message:
        isEarlyRenewal && startDate !== input.start_date
          ? `Early renewal detected — new membership starts on ${startDate} after the existing plan ends.`
          : 'Membership renewal created successfully.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/members/:id
 * Permanently deletes a member and their cascaded memberships/payments.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('members')
      .select('id')
      .eq('id', id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (fetchErr) throw mapPostgresError(fetchErr);
    if (!existing) throw new AppError('Member not found.', 404);

    const { error } = await supabaseAdmin
      .from('members')
      .delete()
      .eq('id', id)
      .eq('gym_id', gymId);

    if (error) throw mapPostgresError(error);
    res.json({ deleted: true, message: 'Member deleted permanently.' });
  } catch (err) {
    next(err);
  }
});

export default router;
