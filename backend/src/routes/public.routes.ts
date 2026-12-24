import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { publicReadLimiter, publicWriteLimiter } from '../middleware/rateLimit.js';
import { createSupabaseRenewalRepo } from '../services/renewal.service.js';
import { imageUpload, uploadMemberPhoto, uploadPaymentProof } from '../services/storage.service.js';
import { calculateMembershipEndDate, type PlanType } from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import {
  findMatchingMember,
  handlePublicMemberRenewal,
  type MemberMatchCandidate,
} from '../utils/memberRenewal.js';
import {
  escapeIlikePattern,
  publicRegisterMemberSchema,
  submitPaymentProofSchema,
} from '../utils/validation.js';

const router = Router();

/**
 * GET /api/public/gyms/:slug
 * Public registration page metadata (only non-sensitive gym info + active plans).
 */
router.get('/gyms/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, name, slug, phone, address, is_active, status')
      .eq('slug', slug)
      .maybeSingle();

    if (gymErr) throw mapPostgresError(gymErr);
    if (!gym || !gym.is_active || gym.status !== 'active') {
      throw new AppError('Gym registration page not found.', 404);
    }

    const [{ data: plans, error: plansErr }, { data: settings }] = await Promise.all([
      supabaseAdmin
        .from('membership_plans')
        .select('id, name, description, plan_type, duration_months, duration_days, price')
        .eq('gym_id', gym.id)
        .eq('is_active', true)
        .order('price', { ascending: true }),
      supabaseAdmin
        .from('gym_settings')
        .select('currency, upi_id, upi_qr_url, payment_instructions, logo_url, cover_photo_url')
        .eq('gym_id', gym.id)
        .maybeSingle(),
    ]);

    if (plansErr) throw mapPostgresError(plansErr);

    res.json({
      gym: {
        name: gym.name,
        slug: gym.slug,
        phone: gym.phone,
        address: gym.address,
        logo_url: settings?.logo_url || null,
        cover_photo_url: settings?.cover_photo_url || null,
      },
      currency: settings?.currency || 'INR',
      has_upi_qr: Boolean(settings?.upi_qr_url || settings?.upi_id),
      plans: plans ?? [],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/public/gyms/:slug/register
 * Member registers via gym QR code.
 * Fee is ALWAYS read from membership_plans server-side (never trusted from client).
 * Initial payment status is ALWAYS 'pending'.
 */
router.post('/gyms/:slug/register', publicWriteLimiter, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const input = publicRegisterMemberSchema.parse(req.body);

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, name, slug, is_active, status')
      .eq('slug', slug)
      .maybeSingle();

    if (gymErr) throw mapPostgresError(gymErr);
    if (!gym || !gym.is_active || gym.status !== 'active') {
      throw new AppError('Gym registration page not found.', 404);
    }

    // Look up plan inside THIS gym only, plus gym settings for renewal status window
    const [{ data: plan, error: planErr }, { data: settings }] = await Promise.all([
      supabaseAdmin
        .from('membership_plans')
        .select('id, name, plan_type, duration_months, duration_days, price, is_active')
        .eq('id', input.plan_id)
        .eq('gym_id', gym.id)
        .eq('is_active', true)
        .maybeSingle(),
      supabaseAdmin
        .from('gym_settings')
        .select('expiring_soon_days')
        .eq('gym_id', gym.id)
        .maybeSingle(),
    ]);

    if (planErr) throw mapPostgresError(planErr);
    if (!plan) {
      throw new AppError('Selected membership plan is unavailable.', 400);
    }

    // Match existing member inside THIS gym ONLY when both normalized phone AND name match.
    // Phone alone is never a match (families share phone numbers).
    const digitsOnly = input.phone.replace(/\D/g, '');
    const phoneTail = digitsOnly.slice(-4);
    const collapsedName = input.full_name.trim().replace(/\s+/g, ' ');

    const [{ data: phoneCandidates, error: phoneErr }, { data: nameCandidates, error: nameErr }] =
      await Promise.all([
        phoneTail.length === 4
          ? supabaseAdmin
              .from('members')
              .select('id, member_code, full_name, phone, is_active, current_status, created_at')
              .eq('gym_id', gym.id)
              .ilike('phone', `%${phoneTail}`)
          : Promise.resolve({ data: [] as MemberMatchCandidate[], error: null }),
        supabaseAdmin
          .from('members')
          .select('id, member_code, full_name, phone, is_active, current_status, created_at')
          .eq('gym_id', gym.id)
          .ilike('full_name', escapeIlikePattern(collapsedName)),
      ]);

    if (phoneErr) throw mapPostgresError(phoneErr);
    if (nameErr) throw mapPostgresError(nameErr);

    const candidateMap = new Map<string, MemberMatchCandidate>();
    for (const row of [...(phoneCandidates ?? []), ...(nameCandidates ?? [])]) {
      candidateMap.set(row.id, row);
    }

    const matchedMember = findMatchingMember(
      Array.from(candidateMap.values()),
      input.full_name,
      input.phone
    );

    if (matchedMember) {
      const renewalResult = await handlePublicMemberRenewal(createSupabaseRenewalRepo(), {
        gymId: gym.id,
        member: matchedMember,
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
      });

      if (renewalResult.existingOpenPayment) {
        res.status(200).json({
          message: 'You already have an open payment. Redirecting to your payment page.',
          is_renewal: true,
          existing_open_payment: true,
          submission_token: renewalResult.submissionToken,
          member: {
            id: matchedMember.id,
            member_code: matchedMember.member_code,
            full_name: matchedMember.full_name,
            phone: matchedMember.phone,
            current_status: matchedMember.current_status,
          },
          membership: renewalResult.membership,
          payment: renewalResult.payment,
        });
        return;
      }

      res.status(201).json({
        message:
          renewalResult.isEarlyRenewal && renewalResult.startDate !== input.start_date
            ? `Welcome back! Your renewal starts on ${renewalResult.startDate} after your current plan ends. Please complete UPI payment.`
            : 'Renewal created! Please complete payment using the gym UPI QR code.',
        is_renewal: true,
        existing_open_payment: false,
        submission_token: renewalResult.submissionToken,
        member: {
          id: matchedMember.id,
          member_code: matchedMember.member_code,
          full_name: matchedMember.full_name,
          phone: matchedMember.phone,
          current_status: matchedMember.current_status,
        },
        membership: renewalResult.membership,
        payment: {
          id: renewalResult.payment.id,
          amount: renewalResult.payment.amount,
          status: renewalResult.payment.status,
        },
      });
      return;
    }

    const endDate = calculateMembershipEndDate(
      input.start_date,
      plan.plan_type as PlanType,
      plan.duration_months,
      plan.duration_days
    );

    const { data: memberCode, error: codeErr } = await supabaseAdmin.rpc('generate_member_code', {
      p_gym_id: gym.id,
    });
    if (codeErr || !memberCode) throw mapPostgresError(codeErr);

    const { data: member, error: memErr } = await supabaseAdmin
      .from('members')
      .insert({
        gym_id: gym.id,
        member_code: memberCode,
        full_name: input.full_name,
        phone: input.phone,
        is_active: true,
        current_status: 'pending_payment',
      })
      .select('id, member_code, full_name, phone, current_status')
      .single();

    if (memErr || !member) throw mapPostgresError(memErr);

    const { data: membership, error: msErr } = await supabaseAdmin
      .from('memberships')
      .insert({
        gym_id: gym.id,
        member_id: member.id,
        plan_id: plan.id,
        plan_name_snapshot: plan.name,
        fee_snapshot: plan.price,
        start_date: input.start_date,
        end_date: endDate,
        status: 'pending_payment',
        is_renewal: false,
      })
      .select('id, plan_name_snapshot, fee_snapshot, start_date, end_date, status')
      .single();

    if (msErr || !membership) {
      await supabaseAdmin.from('members').delete().eq('id', member.id).eq('gym_id', gym.id);
      throw mapPostgresError(msErr);
    }

    const { data: payment, error: payErr } = await supabaseAdmin
      .from('payments')
      .insert({
        gym_id: gym.id,
        member_id: member.id,
        membership_id: membership.id,
        plan_id: plan.id,
        amount: plan.price,
        payment_method: 'upi_qr',
        status: 'pending',
      })
      .select('id, amount, status, submission_token')
      .single();

    if (payErr || !payment) {
      await supabaseAdmin.from('members').delete().eq('id', member.id).eq('gym_id', gym.id);
      throw mapPostgresError(payErr);
    }

    res.status(201).json({
      message: 'Registration successful! Please complete payment using the gym UPI QR code.',
      is_renewal: false,
      existing_open_payment: false,
      submission_token: payment.submission_token,
      member,
      membership,
      payment: {
        id: payment.id,
        amount: payment.amount,
        status: payment.status,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/public/payments/:token
 * Member views their own registration confirmation, UPI QR code, and payment verification status.
 * Uses unguessable opaque submission_token — never exposes other members' data.
 */
router.get('/payments/:token', publicReadLimiter, async (req, res, next) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 16) {
      throw new AppError('Invalid payment link.', 404);
    }

    const { data: payment, error } = await supabaseAdmin
      .from('payments')
      .select(`
        id, gym_id, amount, status, utr_number, screenshot_path, submitted_at, verified_at, rejection_reason, created_at,
        members ( member_code, full_name, phone, current_status ),
        memberships ( plan_name_snapshot, start_date, end_date, status )
      `)
      .eq('submission_token', token)
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!payment) {
      throw new AppError('Payment record not found.', 404);
    }

    const [{ data: gym }, { data: settings }] = await Promise.all([
      supabaseAdmin.from('gyms').select('name, slug, phone, address').eq('id', payment.gym_id).single(),
      supabaseAdmin
        .from('gym_settings')
        .select('upi_id, upi_qr_url, payment_instructions, currency, logo_url')
        .eq('gym_id', payment.gym_id)
        .single(),
    ]);

    res.json({
      gym: {
        ...gym,
        logo_url: settings?.logo_url || null,
      },
      payment_info: {
        upi_id: settings?.upi_id || null,
        upi_qr_url: settings?.upi_qr_url || null,
        payment_instructions: settings?.payment_instructions || '',
        currency: settings?.currency || 'INR',
      },
      member: Array.isArray(payment.members) ? payment.members[0] : payment.members,
      membership: Array.isArray(payment.memberships) ? payment.memberships[0] : payment.memberships,
      payment: {
        id: payment.id,
        amount: payment.amount,
        status: payment.status,
        utr_number: payment.utr_number,
        has_screenshot: Boolean(payment.screenshot_path),
        submitted_at: payment.submitted_at,
        verified_at: payment.verified_at,
        rejection_reason: payment.rejection_reason,
        created_at: payment.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/public/payments/:token/submit
 * Member submits (or resubmits after rejection) UTR/reference number and optional screenshot.
 * NEVER auto-approves — status always becomes 'pending_verification'.
 */
router.post(
  '/payments/:token/submit',
  publicWriteLimiter,
  imageUpload.single('screenshot'),
  async (req, res, next) => {
    try {
      const token = String(req.params.token || '').trim();
      if (!token || token.length < 16) {
        throw new AppError('Invalid payment link.', 404);
      }

      const input = submitPaymentProofSchema.parse(req.body);

      const { data: payment, error: fetchErr } = await supabaseAdmin
        .from('payments')
        .select('id, gym_id, status')
        .eq('submission_token', token)
        .maybeSingle();

      if (fetchErr) throw mapPostgresError(fetchErr);
      if (!payment) {
        throw new AppError('Payment record not found.', 404);
      }

      if (payment.status === 'paid') {
        throw new AppError('This payment has already been verified and approved.', 400);
      }

      if (payment.status === 'pending_verification') {
        throw new AppError(
          'Your payment reference is already submitted and awaiting gym owner verification.',
          409
        );
      }

      // Check for duplicate active/paid UTR inside the same gym
      const { data: duplicate } = await supabaseAdmin
        .from('payments')
        .select('id')
        .eq('gym_id', payment.gym_id)
        .neq('id', payment.id)
        .ilike('utr_number', input.utr_number)
        .in('status', ['pending_verification', 'paid'])
        .maybeSingle();

      if (duplicate) {
        throw new AppError(
          'This UTR / reference number has already been submitted. Please verify your transaction reference.',
          409
        );
      }

      let screenshotPath: string | undefined;
      if (req.file) {
        screenshotPath = await uploadPaymentProof(payment.gym_id, payment.id, req.file);
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('payments')
        .update({
          utr_number: input.utr_number,
          ...(screenshotPath ? { screenshot_path: screenshotPath } : {}),
          status: 'pending_verification',
          submitted_at: new Date().toISOString(),
          rejection_reason: null,
        })
        .eq('id', payment.id)
        .eq('gym_id', payment.gym_id)
        .select('id, amount, status, utr_number, submitted_at')
        .single();

      if (updateErr) throw mapPostgresError(updateErr);

      res.json({
        message: 'Payment reference submitted! Status is now Pending Verification by the gym owner.',
        payment: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/public/payments/:token/photo
 * Token-protected, rate-limited optional member selfie upload.
 * Stored in the private member-photos bucket under gym_id; never exposed publicly.
 */
router.post(
  '/payments/:token/photo',
  publicWriteLimiter,
  imageUpload.single('photo'),
  async (req, res, next) => {
    try {
      const token = String(req.params.token || '').trim();
      if (!token || token.length < 16) {
        throw new AppError('Invalid payment link.', 404);
      }

      if (!req.file) {
        throw new AppError('Please select or take a photo to upload.', 400);
      }

      const { data: payment, error: fetchErr } = await supabaseAdmin
        .from('payments')
        .select('id, gym_id, member_id')
        .eq('submission_token', token)
        .maybeSingle();

      if (fetchErr) throw mapPostgresError(fetchErr);
      if (!payment) {
        throw new AppError('Payment record not found.', 404);
      }

      const { data: member, error: memErr } = await supabaseAdmin
        .from('members')
        .select('id, photo_path')
        .eq('id', payment.member_id)
        .eq('gym_id', payment.gym_id)
        .maybeSingle();

      if (memErr) throw mapPostgresError(memErr);
      if (!member) {
        throw new AppError('Member record not found.', 404);
      }

      const photoPath = await uploadMemberPhoto(
        payment.gym_id,
        member.id,
        req.file,
        member.photo_path
      );

      const { error: updateErr } = await supabaseAdmin
        .from('members')
        .update({ photo_path: photoPath })
        .eq('id', member.id)
        .eq('gym_id', payment.gym_id);

      if (updateErr) throw mapPostgresError(updateErr);

      res.json({
        uploaded: true,
        message: 'Photo saved for your gym front desk.',
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
