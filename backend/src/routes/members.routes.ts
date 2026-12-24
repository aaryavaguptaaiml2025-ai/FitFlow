import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { createSupabaseRenewalRepo } from '../services/renewal.service.js';
import {
  createMemberPhotoSignedUrl,
  createProofSignedUrl,
  imageUpload,
  MEMBER_PHOTOS_BUCKET,
  removeStorageObject,
  uploadMemberPhoto,
} from '../services/storage.service.js';
import {
  calculateMembershipEndDate,
  computeMembershipStatus,
  getTodayDateString,
  type PlanType,
} from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import {
  deleteMemberSafely,
  PROTECTED_PAYMENT_STATUSES,
} from '../utils/memberDeletion.js';
import {
  buildCsvImportPreview,
  executeCsvImport,
  type CsvImportRepo,
} from '../utils/memberImport.js';
import { createMemberRenewal } from '../utils/memberRenewal.js';
import {
  createMemberOwnerSchema,
  csvImportSchema,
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
        id, member_code, full_name, phone, email, notes, photo_path, is_active, current_status, created_at, updated_at,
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

    // Attach latest/primary membership and short-lived signed photo URL
    const enriched = await Promise.all(
      (data ?? []).map(async (member) => {
        const ms = [...(member.memberships ?? [])].sort((a, b) => {
          if (a.end_date !== b.end_date) return b.end_date.localeCompare(a.end_date);
          return b.created_at.localeCompare(a.created_at);
        });
        const currentMembership =
          ms.find((x) => x.status === 'active' || x.status === 'expiring_soon') ?? ms[0] ?? null;
        const photo_url = await createMemberPhotoSignedUrl(member.photo_path);

        return {
          ...member,
          photo_url,
          current_membership: currentMembership,
        };
      })
    );

    res.json({ members: enriched });
  } catch (err) {
    next(err);
  }
});

async function loadGymImportContext(gymId: string) {
  const [{ data: plans, error: plansErr }, { data: existingMembers, error: memErr }, { data: settings }] =
    await Promise.all([
      supabaseAdmin
        .from('membership_plans')
        .select('id, name, price, is_active')
        .eq('gym_id', gymId),
      supabaseAdmin
        .from('members')
        .select('id, full_name, phone')
        .eq('gym_id', gymId),
      supabaseAdmin
        .from('gym_settings')
        .select('expiring_soon_days')
        .eq('gym_id', gymId)
        .maybeSingle(),
    ]);

  if (plansErr) throw mapPostgresError(plansErr);
  if (memErr) throw mapPostgresError(memErr);

  return {
    plans: (plans ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      is_active: Boolean(p.is_active),
    })),
    existingMembers: existingMembers ?? [],
    expiringSoonDays: settings?.expiring_soon_days ?? 3,
  };
}

/**
 * POST /api/members/import/preview
 * Parses and validates CSV member import rows without saving anything.
 */
router.post('/import/preview', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const input = csvImportSchema.parse(req.body);
    const context = await loadGymImportContext(gymId);

    const preview = buildCsvImportPreview({
      csvText: input.csv,
      plans: context.plans,
      existingMembers: context.existingMembers,
      expiringSoonDays: context.expiringSoonDays,
    });

    res.json(preview);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/members/import
 * Imports validated CSV rows (skips phone+name duplicates & errored rows, creates no payment records).
 */
router.post('/import', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const input = csvImportSchema.parse(req.body);
    const context = await loadGymImportContext(gymId);

    const repo: CsvImportRepo = {
      async generateMemberCode(targetGymId) {
        const { data, error } = await supabaseAdmin.rpc('generate_member_code', {
          p_gym_id: targetGymId,
        });
        if (error || !data) throw mapPostgresError(error);
        return data as string;
      },
      async insertMember(payload) {
        const { data, error } = await supabaseAdmin
          .from('members')
          .insert(payload)
          .select('id, member_code, full_name, phone')
          .single();
        if (error || !data) throw mapPostgresError(error);
        return data;
      },
      async deleteMember(memberId) {
        await supabaseAdmin.from('members').delete().eq('id', memberId).eq('gym_id', gymId);
      },
      async insertMembership(payload) {
        const { data, error } = await supabaseAdmin
          .from('memberships')
          .insert(payload)
          .select('id')
          .single();
        if (error || !data) throw mapPostgresError(error);
        return data;
      },
      async syncGymStatuses(targetGymId) {
        await syncGymStatuses(targetGymId);
      },
    };

    const result = await executeCsvImport(repo, {
      gymId,
      csvText: input.csv,
      plans: context.plans,
      existingMembers: context.existingMembers,
      expiringSoonDays: context.expiringSoonDays,
    });

    res.status(201).json({
      ...result,
      message: `Imported ${result.imported_count} member(s)${
        result.skipped_duplicates > 0
          ? `, skipped ${result.skipped_duplicates} duplicate(s)`
          : ''
      }.`,
    });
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

    const [paymentsWithUrls, photoUrl] = await Promise.all([
      Promise.all(
        (payments ?? []).map(async (p) => ({
          ...p,
          screenshot_url: await createProofSignedUrl(p.screenshot_path),
        }))
      ),
      createMemberPhotoSignedUrl(member.photo_path),
    ]);

    res.json({
      member: {
        ...member,
        photo_url: photoUrl,
      },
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
      await supabaseAdmin.from('members').delete().eq('id', member.id).eq('gym_id', gymId);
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
      await supabaseAdmin.from('members').delete().eq('id', member.id).eq('gym_id', gymId);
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

    const { membership, payment, startDate, isEarlyRenewal } = await createMemberRenewal(
      createSupabaseRenewalRepo(),
      {
        gymId,
        memberId: member.id,
        plan: {
          id: plan.id,
          name: plan.name,
          plan_type: plan.plan_type as PlanType,
          duration_months: plan.duration_months,
          duration_days: plan.duration_days,
          price: Number(plan.price),
        },
        requestedStartDate: input.start_date,
        expiringSoonDays: settings?.expiring_soon_days ?? 3,
        paymentStatus: input.payment_status,
        paymentMethod: input.payment_method,
        utrNumber: normalizedUtr,
        notes: input.notes || null,
        verifiedBy: ownerId,
      }
    );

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
 * POST /api/members/:id/photo
 * Owner uploads or replaces a member's private photo (PNG/JPG/WebP, max 5 MB).
 */
router.post('/:id/photo', imageUpload.single('photo'), async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;
    if (!req.file) {
      throw new AppError('Please select a photo image file to upload.', 400);
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('members')
      .select('id, photo_path')
      .eq('id', id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (fetchErr) throw mapPostgresError(fetchErr);
    if (!existing) throw new AppError('Member not found.', 404);

    const photoPath = await uploadMemberPhoto(gymId, id, req.file, existing.photo_path);

    const { error: updateErr } = await supabaseAdmin
      .from('members')
      .update({ photo_path: photoPath })
      .eq('id', id)
      .eq('gym_id', gymId);

    if (updateErr) throw mapPostgresError(updateErr);

    const photo_url = await createMemberPhotoSignedUrl(photoPath);
    res.json({ message: 'Member photo updated.', photo_url });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/members/:id/photo
 * Owner removes a member's private photo.
 */
router.delete('/:id/photo', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('members')
      .select('id, photo_path')
      .eq('id', id)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (fetchErr) throw mapPostgresError(fetchErr);
    if (!existing) throw new AppError('Member not found.', 404);

    if (existing.photo_path) {
      await removeStorageObject(MEMBER_PHOTOS_BUCKET, existing.photo_path);
    }

    const { error: updateErr } = await supabaseAdmin
      .from('members')
      .update({ photo_path: null })
      .eq('id', id)
      .eq('gym_id', gymId);

    if (updateErr) throw mapPostgresError(updateErr);

    res.json({ message: 'Member photo removed.' });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/members/:id
 * Permanently deletes a member only if they have no paid or pending_verification payments.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { id } = req.params;

    await deleteMemberSafely(
      {
        async findMemberById(targetGymId, memberId) {
          const { data, error } = await supabaseAdmin
            .from('members')
            .select('id, photo_path')
            .eq('id', memberId)
            .eq('gym_id', targetGymId)
            .maybeSingle();
          if (error) throw mapPostgresError(error);
          return data;
        },
        async countProtectedPayments(targetGymId, memberId) {
          const { count, error } = await supabaseAdmin
            .from('payments')
            .select('id', { count: 'exact', head: true })
            .eq('member_id', memberId)
            .eq('gym_id', targetGymId)
            .in('status', [...PROTECTED_PAYMENT_STATUSES]);
          if (error) throw mapPostgresError(error);
          return count ?? 0;
        },
        async deleteMember(targetGymId, memberId) {
          const { error } = await supabaseAdmin
            .from('members')
            .delete()
            .eq('id', memberId)
            .eq('gym_id', targetGymId);
          if (error) throw mapPostgresError(error);
        },
        async deleteMemberPhoto(photoPath) {
          await removeStorageObject(MEMBER_PHOTOS_BUCKET, photoPath);
        },
      },
      gymId,
      id
    );

    res.json({ deleted: true, message: 'Member deleted permanently.' });
  } catch (err) {
    next(err);
  }
});

export default router;
