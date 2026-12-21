import type { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';

export type UserRole = 'owner' | 'super_admin';

export interface AuthUser {
  id: string;
  gymId: string | null;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface OwnerAuthUser extends AuthUser {
  gymId: string;
  role: 'owner';
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

async function resolveAuthenticatedUser(req: Request): Promise<AuthUser> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new AppError('Invalid authorization token.', 401);
  }

  const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !userData?.user) {
    throw new AppError('Session expired or invalid. Please log in again.', 401);
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('users')
    .select('id, gym_id, email, full_name, role')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    throw new AppError('Account profile not found.', 403);
  }

  if (profile.role !== 'owner' && profile.role !== 'super_admin') {
    throw new AppError('Unsupported user role.', 403);
  }

  return {
    id: profile.id,
    gymId: profile.gym_id ?? null,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
  };
}

/**
 * Verifies Supabase JWT and attaches req.authUser (owner or super_admin).
 * Used by /api/auth/me so pending/suspended owners and super admins can inspect status.
 */
export async function requireAuthenticated(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.authUser = await resolveAuthenticatedUser(req);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces gym owner role AND active gym status (backend enforcement for pending/suspended gyms).
 */
export async function requireOwner(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authUser = await resolveAuthenticatedUser(req);

    if (authUser.role !== 'owner' || !authUser.gymId) {
      throw new AppError('Only authorized gym owners can access this resource.', 403);
    }

    const { data: gym, error: gymErr } = await supabaseAdmin
      .from('gyms')
      .select('id, status, is_active')
      .eq('id', authUser.gymId)
      .single();

    if (gymErr || !gym) {
      throw new AppError('Associated gym account not found.', 403);
    }

    if (gym.status !== 'active' || !gym.is_active) {
      const statusMsg =
        gym.status === 'suspended'
          ? 'Your gym account has been suspended. Please contact the platform administrator.'
          : 'Your gym account is pending Super Admin activation. Dashboard access is locked until approved.';
      throw new AppError(statusMsg, 403, {
        code: 'GYM_NOT_ACTIVE',
        gym_status: gym.status,
      });
    }

    req.authUser = authUser;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces platform Super Admin role. Rejects ordinary gym owners with 403.
 */
export async function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authUser = await resolveAuthenticatedUser(req);

    if (authUser.role !== 'super_admin') {
      throw new AppError('Super Admin privileges required.', 403);
    }

    req.authUser = authUser;
    next();
  } catch (err) {
    next(err);
  }
}
