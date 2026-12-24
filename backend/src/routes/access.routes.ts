import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import {
  getMemberSessionSecret,
  requireAccessDevice,
  requireMemberAccessSession,
} from '../middleware/accessAuth.js';
import {
  memberAccessAuthLimiter,
  qrGenerateLimiter,
  qrVerifyLimiter,
} from '../middleware/rateLimit.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { createSupabaseRenewalRepo } from '../services/renewal.service.js';
import {
  createMemberPhotoSignedUrl,
  imageUpload,
  MEMBER_PHOTOS_BUCKET,
  removeStorageObject,
  uploadMemberPhoto,
} from '../services/storage.service.js';
import { getTodayDateString, type PlanType } from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import { handlePublicMemberRenewal } from '../utils/memberRenewal.js';
import {
  generateDeviceSecret,
  generateOpaqueQrToken,
  getAccessReasonMessage,
  hashSecret,
  QR_TOKEN_TTL_SECONDS,
  signMemberSessionToken,
} from '../utils/qrAccess.js';
import {
  makeMemberLoginKey,
  maskUtr,
  MEMBER_LOGIN_INVALID_MESSAGE,
  MEMBER_LOGIN_LOCKOUT_MESSAGE,
  memberLoginGuard,
  shouldExposeSubmissionToken,
} from '../utils/memberLoginGuard.js';
import { normalizePhone } from '../utils/validation.js';

const router = Router();

const memberSessionSchema = z.object({
  gym_slug: z
    .string({ required_error: 'Gym link code is required' })
    .trim()
    .toLowerCase()
    .min(2)
    .max(80),
  member_code: z
    .string({ required_error: 'Member code is required' })
    .trim()
    .toUpperCase()
    .min(3)
    .max(40),
  phone: z
    .string({ required_error: 'Registered mobile number is required' })
    .trim()
    .min(7)
    .max(20),
});

const verifyQrSchema = z.object({
  token: z
    .string({ required_error: 'QR token is required' })
    .trim()
    .min(16, 'Invalid QR token format')
    .max(256, 'Invalid QR token format'),
  scan_type: z.enum(['entry', 'exit']).optional().default('entry'),
});

const createDeviceSchema = z.object({
  device_name: z
    .string({ required_error: 'Device name is required' })
    .trim()
    .min(2, 'Device name must be at least 2 characters')
    .max(100, 'Device name is too long'),
});

interface MemberStatusRow {
  id: string;
  gym_id: string;
  member_code: string;
  full_name: string;
  phone: string;
  photo_path: string | null;
  is_active: boolean;
  current_status: string;
}

async function fetchMemberAccessSnapshot(gymId: string, memberId: string) {
  await syncGymStatuses(gymId);
  const todayIst = getTodayDateString();

  const { data: member, error: memberErr } = await supabaseAdmin
    .from('members')
    .select('id, gym_id, member_code, full_name, phone, photo_path, is_active, current_status')
    .eq('id', memberId)
    .eq('gym_id', gymId)
    .single<MemberStatusRow>();

  if (memberErr || !member) {
    throw new AppError('Member record not found.', 404);
  }

  const { data: gym } = await supabaseAdmin
    .from('gyms')
    .select('id, name, slug')
    .eq('id', gymId)
    .single();

  const { data: memberships } = await supabaseAdmin
    .from('memberships')
    .select('id, plan_name_snapshot, start_date, end_date, status, created_at')
    .eq('gym_id', gymId)
    .eq('member_id', memberId)
    .neq('status', 'cancelled')
    .order('end_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(10);

  const list = memberships ?? [];
  const activeMs = list.find(
    (m) => (m.status === 'active' || m.status === 'expiring_soon') && m.end_date >= todayIst
  );
  const primaryMs = activeMs ?? list[0] ?? null;

  let paymentStatus: string | null = null;
  if (primaryMs) {
    const { data: payment } = await supabaseAdmin
      .from('payments')
      .select('status')
      .eq('gym_id', gymId)
      .eq('membership_id', primaryMs.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    paymentStatus = payment?.status ?? null;
  }

  const photo_url = await createMemberPhotoSignedUrl(member.photo_path);

  return {
    gym: gym ? { id: gym.id, name: gym.name, slug: gym.slug } : null,
    member: {
      id: member.id,
      member_code: member.member_code,
      full_name: member.full_name,
      current_status: member.current_status,
      is_active: member.is_active,
      photo_url,
    },
    membership: primaryMs
      ? {
          id: primaryMs.id,
          plan_name: primaryMs.plan_name_snapshot,
          start_date: primaryMs.start_date,
          end_date: primaryMs.end_date,
          status: primaryMs.status,
          payment_status: paymentStatus ?? 'none',
        }
      : null,
  };
}

/**
 * POST /api/access/member/session
 * Authenticates a gym member via (gym_slug, member_code, registered phone)
 * and issues a short-lived HMAC-signed session token for QR pass generation.
 */
router.post('/member/session', memberAccessAuthLimiter, async (req, res, next) => {
  try {
    const parsed = memberSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message || 'Please provide valid gym, member code, and phone.',
        400
      );
    }

    const { gym_slug, member_code, phone } = parsed.data;
    const normalizedInputPhone = normalizePhone(phone);
    if (!normalizedInputPhone) {
      throw new AppError('Please enter a valid 10-digit mobile number.', 400);
    }

    const loginKey = makeMemberLoginKey(gym_slug, phone);
    if (memberLoginGuard.isBlocked(loginKey)) {
      throw new AppError(MEMBER_LOGIN_LOCKOUT_MESSAGE, 429);
    }

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, name, slug, status, is_active')
      .eq('slug', gym_slug)
      .maybeSingle();

    if (gymErr || !gym || gym.status !== 'active' || !gym.is_active) {
      const result = memberLoginGuard.recordFailure(loginKey);
      if (result.blocked) {
        throw new AppError(MEMBER_LOGIN_LOCKOUT_MESSAGE, 429);
      }
      throw new AppError(MEMBER_LOGIN_INVALID_MESSAGE, 401);
    }

    const { data: member, error: memberErr } = await supabaseAdmin
      .from('members')
      .select('id, gym_id, member_code, full_name, phone, is_active')
      .eq('gym_id', gym.id)
      .ilike('member_code', member_code)
      .maybeSingle();

    if (memberErr || !member) {
      const result = memberLoginGuard.recordFailure(loginKey);
      if (result.blocked) {
        throw new AppError(MEMBER_LOGIN_LOCKOUT_MESSAGE, 429);
      }
      throw new AppError(MEMBER_LOGIN_INVALID_MESSAGE, 401);
    }

    const storedNormalized = normalizePhone(member.phone) || member.phone.replace(/\D/g, '').slice(-10);
    if (storedNormalized !== normalizedInputPhone) {
      const result = memberLoginGuard.recordFailure(loginKey);
      if (result.blocked) {
        throw new AppError(MEMBER_LOGIN_LOCKOUT_MESSAGE, 429);
      }
      throw new AppError(MEMBER_LOGIN_INVALID_MESSAGE, 401);
    }

    memberLoginGuard.recordSuccess(loginKey);
    const sessionToken = signMemberSessionToken(member.id, gym.id, getMemberSessionSecret());
    const snapshot = await fetchMemberAccessSnapshot(gym.id, member.id);

    res.json({
      session_token: sessionToken,
      ...snapshot,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/access/status
 * Member-authenticated endpoint returning live server-verified membership status.
 */
router.get('/status', requireMemberAccessSession, async (req, res, next) => {
  try {
    const { sub: memberId, gymId } = req.memberSession!;
    const snapshot = await fetchMemberAccessSnapshot(gymId, memberId);
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/access/dashboard
 * Member-authenticated endpoint returning profile, payments, open payment link,
 * active renewal plans, attendance streak/summary, and recent QR check-in history.
 */
router.get('/dashboard', requireMemberAccessSession, async (req, res, next) => {
  try {
    const { sub: memberId, gymId } = req.memberSession!;
    const snapshot = await fetchMemberAccessSnapshot(gymId, memberId);
    const todayIst = getTodayDateString();
    const currentMonthPrefix = todayIst.slice(0, 7); // YYYY-MM
    const sixtyDaysAgoUtc = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();

    const [
      { data: memberDetails },
      { data: gymDetails },
      { data: payments },
      { data: plans },
      { data: checkins },
      { data: grantedHistory },
    ] = await Promise.all([
      supabaseAdmin
        .from('members')
        .select('phone, email, created_at')
        .eq('id', memberId)
        .eq('gym_id', gymId)
        .single(),
      supabaseAdmin
        .from('gyms')
        .select('phone, address')
        .eq('id', gymId)
        .single(),
      supabaseAdmin
        .from('payments')
        .select(`
          id, amount, status, payment_method, utr_number, submission_token,
          submitted_at, verified_at, rejection_reason, created_at,
          membership_plans ( name )
        `)
        .eq('gym_id', gymId)
        .eq('member_id', memberId)
        .order('created_at', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('membership_plans')
        .select('id, name, description, plan_type, duration_months, duration_days, price')
        .eq('gym_id', gymId)
        .eq('is_active', true)
        .order('price', { ascending: true }),
      supabaseAdmin
        .from('access_logs')
        .select('id, result, reason, created_at')
        .eq('gym_id', gymId)
        .eq('member_id', memberId)
        .order('created_at', { ascending: false })
        .limit(10),
      supabaseAdmin
        .from('access_logs')
        .select('created_at, reason')
        .eq('gym_id', gymId)
        .eq('member_id', memberId)
        .eq('result', 'granted')
        .gte('created_at', sixtyDaysAgoUtc)
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    // Compute IST attendance streak & monthly summary (ignoring exit scans)
    const entryRows = (grantedHistory ?? []).filter((r) => r.reason !== 'exit_ok');
    const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const toIstDate = (iso: string) => istDateFormatter.format(new Date(iso));

    const uniqueDays = new Set<string>();
    const monthDays = new Set<string>();
    for (const row of entryRows) {
      const d = toIstDate(row.created_at);
      uniqueDays.add(d);
      if (d.startsWith(currentMonthPrefix)) {
        monthDays.add(d);
      }
    }

    const addDaysUtc = (isoDate: string, delta: number) => {
      const [y, m, d] = isoDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d + delta));
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    };

    let currentStreak = 0;
    let cursor = uniqueDays.has(todayIst) ? todayIst : addDaysUtc(todayIst, -1);
    while (uniqueDays.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysUtc(cursor, -1);
    }

    const paymentList = (payments ?? []).map((p) => {
      const planRel = p.membership_plans as { name?: string } | Array<{ name?: string }> | null;
      const planName = Array.isArray(planRel) ? planRel[0]?.name : planRel?.name;
      return {
        id: p.id,
        amount: Number(p.amount),
        status: p.status,
        payment_method: p.payment_method,
        utr_number: maskUtr(p.utr_number),
        ...(shouldExposeSubmissionToken(p.status)
          ? { submission_token: p.submission_token }
          : {}),
        submitted_at: p.submitted_at,
        verified_at: p.verified_at,
        rejection_reason: p.rejection_reason,
        created_at: p.created_at,
        plan_name: planName ?? 'Membership',
      };
    });

    const openPayment =
      paymentList.find((p) => p.status === 'pending' || p.status === 'pending_verification') ?? null;

    res.json({
      gym: snapshot.gym
        ? {
            ...snapshot.gym,
            phone: gymDetails?.phone ?? null,
            address: gymDetails?.address ?? null,
          }
        : null,
      member: {
        ...snapshot.member,
        phone: memberDetails?.phone ?? '',
        email: memberDetails?.email ?? null,
        created_at: memberDetails?.created_at ?? null,
      },
      membership: snapshot.membership,
      open_payment: openPayment,
      payments: paymentList,
      plans: plans ?? [],
      attendance: {
        month_checkins: monthDays.size,
        current_streak: currentStreak,
        total_checkins_60d: entryRows.length,
        last_checkin_at: entryRows[0]?.created_at ?? null,
      },
      recent_checkins: (checkins ?? []).map((c) => ({
        id: c.id,
        result: c.result,
        reason: c.reason,
        message: getAccessReasonMessage(c.reason),
        created_at: c.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const memberProfileSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .max(160)
    .or(z.literal(''))
    .optional(),
});

/**
 * PATCH /api/access/member/profile
 * Allows a signed-in member to update their own email and/or upload a new selfie photo.
 */
router.patch(
  '/member/profile',
  requireMemberAccessSession,
  imageUpload.single('photo'),
  async (req, res, next) => {
    try {
      const { sub: memberId, gymId } = req.memberSession!;
      const updates: { email?: string | null; photo_path?: string } = {};

      if (typeof req.body?.email === 'string') {
        const parsed = memberProfileSchema.safeParse({ email: req.body.email });
        if (!parsed.success) {
          throw new AppError(parsed.error.issues[0]?.message || 'Invalid email address.', 400);
        }
        updates.email = parsed.data.email ? parsed.data.email : null;
      }

      const { data: existing, error: findErr } = await supabaseAdmin
        .from('members')
        .select('id, photo_path')
        .eq('id', memberId)
        .eq('gym_id', gymId)
        .single();

      if (findErr || !existing) {
        throw new AppError('Member record not found.', 404);
      }

      if (req.file) {
        updates.photo_path = await uploadMemberPhoto(gymId, memberId, req.file, existing.photo_path);
      }

      if (Object.keys(updates).length === 0) {
        throw new AppError('No profile changes provided.', 400);
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('members')
        .update(updates)
        .eq('id', memberId)
        .eq('gym_id', gymId)
        .select('id, member_code, full_name, phone, email, photo_path, current_status, is_active, created_at')
        .single();

      if (updErr || !updated) throw mapPostgresError(updErr);

      const photo_url = await createMemberPhotoSignedUrl(updated.photo_path);

      res.json({
        member: {
          id: updated.id,
          member_code: updated.member_code,
          full_name: updated.full_name,
          phone: updated.phone,
          email: updated.email,
          current_status: updated.current_status,
          is_active: updated.is_active,
          photo_url,
          created_at: updated.created_at,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

const memberRenewSchema = z.object({
  plan_id: z.string({ required_error: 'Please select a membership plan.' }).uuid('Invalid plan selected.'),
});

/**
 * POST /api/access/member/renew
 * Allows a signed-in member to start a renewal (or reuse an existing open payment)
 * and redirects them to /pay/:submission_token to submit UPI payment proof.
 */
router.post('/member/renew', requireMemberAccessSession, async (req, res, next) => {
  try {
    const parsed = memberRenewSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Please select a valid plan.', 400);
    }

    const { sub: memberId, gymId } = req.memberSession!;
    const [{ data: member, error: memErr }, { data: plan, error: planErr }, { data: settings }] =
      await Promise.all([
        supabaseAdmin
          .from('members')
          .select('id, member_code, full_name, phone, is_active, current_status, created_at')
          .eq('id', memberId)
          .eq('gym_id', gymId)
          .single(),
        supabaseAdmin
          .from('membership_plans')
          .select('id, name, plan_type, duration_months, duration_days, price, is_active')
          .eq('id', parsed.data.plan_id)
          .eq('gym_id', gymId)
          .eq('is_active', true)
          .maybeSingle(),
        supabaseAdmin
          .from('gym_settings')
          .select('expiring_soon_days')
          .eq('gym_id', gymId)
          .maybeSingle(),
      ]);

    if (memErr || !member) {
      throw new AppError('Member record not found.', 404);
    }
    if (planErr || !plan) {
      throw new AppError('Selected membership plan is unavailable.', 400);
    }

    const renewalResult = await handlePublicMemberRenewal(createSupabaseRenewalRepo(), {
      gymId,
      member,
      plan: {
        id: plan.id,
        name: plan.name,
        plan_type: plan.plan_type as PlanType,
        duration_months: plan.duration_months,
        duration_days: plan.duration_days,
        price: Number(plan.price),
      },
      requestedStartDate: getTodayDateString(),
      expiringSoonDays: settings?.expiring_soon_days ?? 3,
    });

    res.status(renewalResult.existingOpenPayment ? 200 : 201).json({
      existing_open_payment: renewalResult.existingOpenPayment,
      submission_token: renewalResult.submissionToken,
      message: renewalResult.existingOpenPayment
        ? 'You already have an open payment. Opening your payment page.'
        : 'Renewal created! Please complete your UPI payment.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/access/qr/generate
 * Member-authenticated endpoint that generates a single-use, 30-second opaque QR token.
 * Only the SHA-256 hash is stored in PostgreSQL; the QR contains NO personal data.
 */
router.post('/qr/generate', qrGenerateLimiter, requireMemberAccessSession, async (req, res, next) => {
  try {
    const { sub: memberId, gymId } = req.memberSession!;
    const snapshot = await fetchMemberAccessSnapshot(gymId, memberId);

    const rawToken = generateOpaqueQrToken();
    const tokenHash = hashSecret(rawToken);
    const expiresAt = new Date(Date.now() + QR_TOKEN_TTL_SECONDS * 1000).toISOString();

    const { error: insertErr } = await supabaseAdmin.from('access_qr_tokens').insert({
      token_hash: tokenHash,
      member_id: memberId,
      gym_id: gymId,
      expires_at: expiresAt,
    });

    if (insertErr) throw mapPostgresError(insertErr);

    res.status(201).json({
      token: rawToken,
      expires_at: expiresAt,
      ttl_seconds: QR_TOKEN_TTL_SECONDS,
      ...snapshot,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/access/qr/verify
 * Device-authenticated endpoint used by the reception /access-terminal webcam scanner.
 * Executes atomic single-use redemption in PostgreSQL (verify_and_redeem_access_qr RPC).
 */
router.post('/qr/verify', qrVerifyLimiter, requireAccessDevice, async (req, res, next) => {
  try {
    const parsed = verifyQrSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        result: 'denied',
        reason: 'invalid_token',
        message: getAccessReasonMessage('invalid_token'),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const device = req.accessDevice!;
    const tokenHash = hashSecret(parsed.data.token);
    const scanType = parsed.data.scan_type || 'entry';

    let rpcRes = await supabaseAdmin.rpc('verify_and_redeem_access_qr', {
      p_token_hash: tokenHash,
      p_gym_id: device.gymId,
      p_device_id: device.id,
      p_scan_type: scanType,
    });

    // Graceful fallback if Migration 007 (4-arg RPC with p_scan_type) hasn't been run yet
    if (
      rpcRes.error &&
      (rpcRes.error.code === 'PGRST202' ||
        /function.*verify_and_redeem_access_qr/i.test(rpcRes.error.message || ''))
    ) {
      rpcRes = await supabaseAdmin.rpc('verify_and_redeem_access_qr', {
        p_token_hash: tokenHash,
        p_gym_id: device.gymId,
        p_device_id: device.id,
      });
    }

    const { data, error } = rpcRes;

    if (error) {
      throw mapPostgresError(error);
    }

    const payload = (data ?? {}) as {
      result?: 'granted' | 'denied';
      reason?: string;
      log_id?: string;
      timestamp?: string;
      last_access_at?: string | null;
      member?: {
        id: string;
        full_name: string;
        member_code: string;
        photo_path?: string | null;
        current_status: string;
      } | null;
      membership?: {
        id: string;
        plan_name: string;
        start_date: string;
        end_date: string;
        status: string;
        payment_status: string;
      } | null;
    };

    const result = payload.result === 'granted' ? 'granted' : 'denied';
    const reason = payload.reason || (result === 'granted' ? 'ok' : 'invalid_token');

    let photo_url: string | null = null;
    if (payload.member?.photo_path) {
      photo_url = await createMemberPhotoSignedUrl(payload.member.photo_path);
    }

    res.json({
      result,
      reason,
      message: getAccessReasonMessage(reason),
      log_id: payload.log_id ?? null,
      timestamp: payload.timestamp ?? new Date().toISOString(),
      last_access_at: payload.last_access_at ?? null,
      member: payload.member
        ? {
            id: payload.member.id,
            full_name: payload.member.full_name,
            member_code: payload.member.member_code,
            current_status: payload.member.current_status,
            photo_url,
          }
        : null,
      membership: payload.membership ?? null,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/access/terminal/recent
 * Device-authenticated endpoint returning the latest scans for the terminal sidebar.
 */
router.get('/terminal/recent', requireAccessDevice, async (req, res, next) => {
  try {
    const device = req.accessDevice!;

    const { data, error } = await supabaseAdmin
      .from('access_logs')
      .select(`
        id, result, reason, created_at,
        members ( id, full_name, member_code )
      `)
      .eq('gym_id', device.gymId)
      .order('created_at', { ascending: false })
      .limit(12);

    if (error) throw mapPostgresError(error);

    const logs = (data ?? []).map((row) => ({
      id: row.id,
      result: row.result,
      reason: row.reason,
      message: getAccessReasonMessage(row.reason),
      created_at: row.created_at,
      member: row.members ?? null,
    }));

    res.json({
      device_name: device.deviceName,
      logs,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/access/logs
 * Owner-authenticated endpoint returning access history, today's IST metrics,
 * optional exit tracking counts, and 30-day peak-hour analytics.
 */
router.get('/logs', requireOwner, async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const resultFilter = String(req.query.result || 'all').trim();
    const memberIdFilter = String(req.query.member_id || '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

    // IST day start in UTC (+05:30)
    const todayIst = getTodayDateString();
    const todayStartUtc = new Date(`${todayIst}T00:00:00+05:30`).toISOString();
    const thirtyDaysAgoUtc = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: todayRows, error: todayErr }, { data: recentGrantedRows }] = await Promise.all([
      supabaseAdmin
        .from('access_logs')
        .select('result, reason, created_at')
        .eq('gym_id', gymId)
        .gte('created_at', todayStartUtc),
      supabaseAdmin
        .from('access_logs')
        .select('created_at, reason')
        .eq('gym_id', gymId)
        .eq('result', 'granted')
        .gte('created_at', thirtyDaysAgoUtc)
        .limit(2000),
    ]);

    if (todayErr) throw mapPostgresError(todayErr);

    const stats = {
      entries_today: 0,
      granted_today: 0,
      denied_today: 0,
      expired_attempts_today: 0,
      payment_pending_attempts_today: 0,
      exits_today: 0,
      currently_inside_estimate: 0,
      exit_tracking_enabled: false,
      as_of_date: todayIst,
    };

    for (const row of todayRows ?? []) {
      if (row.result === 'granted') {
        if (row.reason === 'exit_ok') {
          stats.exits_today += 1;
          stats.exit_tracking_enabled = true;
        } else {
          stats.entries_today += 1;
          stats.granted_today += 1;
        }
      } else {
        stats.entries_today += 1;
        stats.denied_today += 1;
        if (row.reason === 'membership_expired' || row.reason === 'expired_token') {
          stats.expired_attempts_today += 1;
        }
        if (row.reason === 'payment_pending') {
          stats.payment_pending_attempts_today += 1;
        }
      }
    }

    if (stats.exit_tracking_enabled) {
      stats.currently_inside_estimate = Math.max(0, stats.granted_today - stats.exits_today);
    }

    // Compute Peak-Hour Analytics (IST hours 5 AM – 10 PM)
    const hourBuckets = new Array<number>(24).fill(0);
    const istHourFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    });
    for (const row of recentGrantedRows ?? []) {
      if (row.reason === 'exit_ok') continue;
      const rawHour = Number(istHourFmt.format(new Date(row.created_at)));
      const h = Number.isFinite(rawHour) ? rawHour % 24 : 0;
      hourBuckets[h] += 1;
    }

    const formatHourLabel = (h: number) => {
      if (h === 0) return '12a';
      if (h === 12) return '12p';
      return h < 12 ? `${h}a` : `${h - 12}p`;
    };

    const peakHours = [];
    for (let h = 5; h <= 22; h += 1) {
      peakHours.push({
        hour: h,
        label: formatHourLabel(h),
        count: hourBuckets[h],
      });
    }

    let query = supabaseAdmin
      .from('access_logs')
      .select(`
        id, member_id, device_id, result, reason, created_at,
        members ( id, full_name, member_code, phone ),
        access_devices ( id, device_name )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (resultFilter === 'granted' || resultFilter === 'denied') {
      query = query.eq('result', resultFilter);
    }
    if (memberIdFilter) {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(memberIdFilter)) {
        throw new AppError('Invalid member filter ID.', 400);
      }
      query = query.eq('member_id', memberIdFilter);
    }

    const { data: logs, error: logsErr } = await query;
    if (logsErr) throw mapPostgresError(logsErr);

    res.json({
      stats,
      peak_hours: peakHours,
      logs: (logs ?? []).map((row) => ({
        id: row.id,
        member_id: row.member_id,
        device_id: row.device_id,
        result: row.result,
        reason: row.reason,
        message: getAccessReasonMessage(row.reason),
        created_at: row.created_at,
        member: row.members ?? null,
        device: row.access_devices ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/access/devices
 * Owner-authenticated list of paired scanner terminals (never exposes device secrets).
 */
router.get('/devices', requireOwner, async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { data, error } = await supabaseAdmin
      .from('access_devices')
      .select('id, device_name, status, last_seen_at, created_at')
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (error) throw mapPostgresError(error);
    res.json({ devices: data ?? [] });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/access/devices
 * Owner-authenticated endpoint to pair a new reception laptop terminal.
 * Returns the raw device_secret ONCE; only its SHA-256 hash is persisted.
 */
router.post('/devices', requireOwner, async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const parsed = createDeviceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid device name.', 400);
    }

    const rawSecret = generateDeviceSecret();
    const secretHash = hashSecret(rawSecret);

    const { data: device, error } = await supabaseAdmin
      .from('access_devices')
      .insert({
        gym_id: gymId,
        device_name: parsed.data.device_name,
        device_secret_hash: secretHash,
        status: 'active',
      })
      .select('id, device_name, status, last_seen_at, created_at')
      .single();

    if (error) throw mapPostgresError(error);

    res.status(201).json({
      device,
      credentials: {
        device_id: device.id,
        device_secret: rawSecret,
      },
      notice: 'Store these credentials securely on the reception terminal. The secret cannot be viewed again.',
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/access/devices/:id/revoke
 * Immediately revokes an authorized scanner terminal.
 */
router.post('/devices/:id/revoke', requireOwner, async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const deviceId = String(req.params.id || '').trim();

    const { data: device, error } = await supabaseAdmin
      .from('access_devices')
      .update({ status: 'revoked' })
      .eq('id', deviceId)
      .eq('gym_id', gymId)
      .select('id, device_name, status, last_seen_at, created_at')
      .maybeSingle();

    if (error) throw mapPostgresError(error);
    if (!device) {
      throw new AppError('Scanner device not found.', 404);
    }

    res.json({ device });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/access/member/account
 * Member-authenticated self-deletion/anonymization flow.
 * Always deletes the member's photo and active QR tokens.
 * If no paid/pending_verification payments exist, deletes the member row permanently.
 * Otherwise anonymizes PII to preserve gym accounting integrity.
 */
router.delete('/member/account', requireMemberAccessSession, async (req, res, next) => {
  try {
    const { sub: memberId, gymId } = req.memberSession!;

    const { data: member, error: memErr } = await supabaseAdmin
      .from('members')
      .select('id, photo_path')
      .eq('id', memberId)
      .eq('gym_id', gymId)
      .maybeSingle();

    if (memErr) throw mapPostgresError(memErr);
    if (!member) {
      throw new AppError('Member record not found.', 404);
    }

    // Remove profile photo & invalidate any outstanding QR tokens
    if (member.photo_path) {
      await removeStorageObject(MEMBER_PHOTOS_BUCKET, member.photo_path);
    }
    await supabaseAdmin
      .from('access_qr_tokens')
      .delete()
      .eq('member_id', memberId)
      .eq('gym_id', gymId);

    const { count: protectedCount, error: payCountErr } = await supabaseAdmin
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('member_id', memberId)
      .eq('gym_id', gymId)
      .in('status', ['paid', 'pending_verification']);

    if (payCountErr) throw mapPostgresError(payCountErr);

    if ((protectedCount ?? 0) === 0) {
      const { error: delErr } = await supabaseAdmin
        .from('members')
        .delete()
        .eq('id', memberId)
        .eq('gym_id', gymId);
      if (delErr) throw mapPostgresError(delErr);

      res.json({
        deleted: true,
        anonymized: false,
        message: 'Your member profile, photo, and access tokens have been permanently deleted.',
      });
      return;
    }

    // Retain financial ledger rows required for accounting while removing personal identity
    const { error: anonErr } = await supabaseAdmin
      .from('members')
      .update({
        full_name: 'Deleted Member',
        phone: '0000000000',
        email: null,
        notes: null,
        photo_path: null,
        is_active: false,
        current_status: 'suspended',
      })
      .eq('id', memberId)
      .eq('gym_id', gymId);

    if (anonErr) throw mapPostgresError(anonErr);

    res.json({
      deleted: true,
      anonymized: true,
      message:
        'Your personal details, photo, and QR tokens have been deleted. Payment ledger records are anonymized for accounting compliance.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
