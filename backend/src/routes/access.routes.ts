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
import { createMemberPhotoSignedUrl } from '../services/storage.service.js';
import { getTodayDateString } from '../utils/dates.js';
import { AppError, mapPostgresError } from '../utils/errors.js';
import {
  generateDeviceSecret,
  generateOpaqueQrToken,
  getAccessReasonMessage,
  hashSecret,
  QR_TOKEN_TTL_SECONDS,
  signMemberSessionToken,
} from '../utils/qrAccess.js';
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

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, name, slug, status, is_active')
      .eq('slug', gym_slug)
      .maybeSingle();

    if (gymErr || !gym || gym.status !== 'active' || !gym.is_active) {
      throw new AppError('Gym not found or currently inactive.', 404);
    }

    const { data: member, error: memberErr } = await supabaseAdmin
      .from('members')
      .select('id, gym_id, member_code, full_name, phone, is_active')
      .eq('gym_id', gym.id)
      .ilike('member_code', member_code)
      .maybeSingle();

    if (memberErr || !member) {
      throw new AppError('No member found matching that member code and phone number.', 401);
    }

    const storedNormalized = normalizePhone(member.phone) || member.phone.replace(/\D/g, '').slice(-10);
    if (storedNormalized !== normalizedInputPhone) {
      throw new AppError('No member found matching that member code and phone number.', 401);
    }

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

    const { data, error } = await supabaseAdmin.rpc('verify_and_redeem_access_qr', {
      p_token_hash: tokenHash,
      p_gym_id: device.gymId,
      p_device_id: device.id,
    });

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
 * Owner-authenticated endpoint returning access history and today's IST metrics.
 * Note: Exit tracking is NOT enabled, so no "currently inside" figure is fabricated.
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

    const { data: todayRows, error: todayErr } = await supabaseAdmin
      .from('access_logs')
      .select('result, reason')
      .eq('gym_id', gymId)
      .gte('created_at', todayStartUtc);

    if (todayErr) throw mapPostgresError(todayErr);

    const stats = {
      entries_today: (todayRows ?? []).length,
      granted_today: 0,
      denied_today: 0,
      expired_attempts_today: 0,
      payment_pending_attempts_today: 0,
      exit_tracking_enabled: false,
      as_of_date: todayIst,
    };

    for (const row of todayRows ?? []) {
      if (row.result === 'granted') {
        stats.granted_today += 1;
      } else {
        stats.denied_today += 1;
        if (row.reason === 'membership_expired' || row.reason === 'expired_token') {
          stats.expired_attempts_today += 1;
        }
        if (row.reason === 'payment_pending') {
          stats.payment_pending_attempts_today += 1;
        }
      }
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
      query = query.eq('member_id', memberIdFilter);
    }

    const { data: logs, error: logsErr } = await query;
    if (logsErr) throw mapPostgresError(logsErr);

    res.json({
      stats,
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

export default router;
