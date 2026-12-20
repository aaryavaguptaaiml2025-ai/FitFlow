import type { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  gymId: string;
  email: string;
  fullName: string;
  role: 'owner';
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export async function requireOwner(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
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
      throw new AppError('Owner account profile not found.', 403);
    }

    if (profile.role !== 'owner') {
      throw new AppError('Only authorized gym owners can access this resource.', 403);
    }

    req.authUser = {
      id: profile.id,
      gymId: profile.gym_id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}
