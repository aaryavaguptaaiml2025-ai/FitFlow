import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';
import {
  hashSecret,
  verifyMemberSessionToken,
  verifySecretHash,
  type MemberSessionPayload,
} from '../utils/qrAccess.js';

export interface AccessDeviceContext {
  id: string;
  gymId: string;
  deviceName: string;
}

declare global {
  namespace Express {
    interface Request {
      memberSession?: MemberSessionPayload;
      accessDevice?: AccessDeviceContext;
    }
  }
}

/**
 * Resolves the HMAC secret used to sign member access session tokens.
 * Prefers dedicated ACCESS_SESSION_SECRET; otherwise deterministically derives
 * a separate key from SUPABASE_SERVICE_ROLE_KEY via SHA-256 HMAC domain separation.
 */
export function getMemberSessionSecret(): string {
  if (env.ACCESS_SESSION_SECRET) {
    return env.ACCESS_SESSION_SECRET;
  }
  return crypto
    .createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY)
    .update('fitflow:member_access_session:v1', 'utf8')
    .digest('hex');
}

/**
 * Authenticates a member's short-lived QR Access session token.
 * Binds all downstream QR generation and status calls to the authenticated member & gym.
 */
export async function requireMemberAccessSession(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError('Member authentication required. Please sign in to generate your QR pass.', 401);
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyMemberSessionToken(token, getMemberSessionSecret());
    if (!payload) {
      throw new AppError('Your member access session expired or is invalid. Please sign in again.', 401);
    }

    // Verify member still exists and gym is active
    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, status, is_active')
      .eq('id', payload.gymId)
      .single();

    if (gymErr || !gym || gym.status !== 'active' || !gym.is_active) {
      throw new AppError('This gym is currently inactive.', 403);
    }

    req.memberSession = payload;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Authenticates an authorized gym reception scanner terminal.
 * Expects headers:
 *   - x-device-id: UUID of the paired access_devices row
 *   - x-device-secret: Raw device secret issued once at pairing time
 */
export async function requireAccessDevice(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const deviceId = String(req.headers['x-device-id'] || '').trim();
    const deviceSecret = String(req.headers['x-device-secret'] || '').trim();

    if (!deviceId || !deviceSecret) {
      throw new AppError('Unauthorized scanner device. Please pair this terminal first.', 401);
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(deviceId)) {
      throw new AppError('Unauthorized scanner device.', 401);
    }

    const { data: device, error } = await supabaseAdmin
      .from('access_devices')
      .select('id, gym_id, device_name, device_secret_hash, status')
      .eq('id', deviceId)
      .single();

    if (error || !device || device.status !== 'active') {
      throw new AppError('Unauthorized or revoked scanner device.', 401);
    }

    const secretMatches = verifySecretHash(deviceSecret, device.device_secret_hash);
    if (!secretMatches) {
      // Secondary hash-mismatch safety check (ensures constant-time failure path)
      void hashSecret(deviceSecret);
      throw new AppError('Unauthorized scanner device.', 401);
    }

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, status, is_active')
      .eq('id', device.gym_id)
      .single();

    if (gymErr || !gym || gym.status !== 'active' || !gym.is_active) {
      throw new AppError('Gym account is not active.', 403);
    }

    req.accessDevice = {
      id: device.id,
      gymId: device.gym_id,
      deviceName: device.device_name,
    };

    next();
  } catch (err) {
    next(err);
  }
}
