import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { apiRequest } from '../lib/api';
import type { Gym, GymSettings, OwnerProfile } from '../types';

interface AuthContextValue {
  session: Session | null;
  user: OwnerProfile | null;
  gym: Gym | null;
  settings: GymSettings | null;
  loading: boolean;
  configured: boolean;
  profileError: string | null;
  pendingVerificationCount: number;
  refreshProfile: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<OwnerProfile | null>(null);
  const [gym, setGym] = useState<Gym | null>(null);
  const [settings, setSettings] = useState<GymSettings | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const clearOwnerState = useCallback(() => {
    setUser(null);
    setGym(null);
    setSettings(null);
    setPendingVerificationCount(0);
  }, []);

  const refreshPendingCount = useCallback(async () => {
    try {
      const data = await apiRequest<{ payments?: unknown[] }>('/api/payments/pending-verification');
      setPendingVerificationCount(Array.isArray(data?.payments) ? data.payments.length : 0);
    } catch {
      // Non-fatal badge update
    }
  }, []);

  const loadOwnerProfile = useCallback(
    async (throwOnError = false) => {
      if (!supabase) {
        clearOwnerState();
        setLoading(false);
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        clearOwnerState();
        setProfileError(null);
        setLoading(false);
        return;
      }

      try {
        setProfileError(null);
        const me = await apiRequest<{
          user?: OwnerProfile | null;
          gym?: Gym | null;
          settings?: GymSettings | null;
        } | null>('/api/auth/me');

        if (!me || !me.user) {
          throw new Error('Owner profile response is incomplete or invalid.');
        }

        if (me.user.role === 'owner' && !me.gym) {
          throw new Error('Associated gym profile was not found.');
        }

        setUser(me.user);
        setGym(me.gym ?? null);
        setSettings(me.settings ?? null);

        if (me.user.role === 'owner' && me.gym?.status === 'active' && me.gym?.is_active) {
          await refreshPendingCount();
        } else {
          setPendingVerificationCount(0);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to load owner profile.';
        console.error('Failed to load owner profile:', err);
        clearOwnerState();
        setProfileError(message);
        if (throwOnError) {
          throw err instanceof Error ? err : new Error(message);
        }
      } finally {
        setLoading(false);
      }
    },
    [clearOwnerState, refreshPendingCount]
  );

  const refreshProfile = useCallback(async () => {
    await loadOwnerProfile(false);
  }, [loadOwnerProfile]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let initialized = false;

    supabase.auth.getSession().then(({ data }) => {
      initialized = true;
      setSession(data.session);
      if (data.session) {
        void loadOwnerProfile(false);
      } else {
        clearOwnerState();
        setProfileError(null);
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!initialized && event === 'INITIAL_SESSION') {
        return;
      }
      setSession(nextSession);
      if (nextSession) {
        void loadOwnerProfile(false);
      } else {
        clearOwnerState();
        setProfileError(null);
        setLoading(false);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [clearOwnerState, loadOwnerProfile]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    setProfileError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message);
    }
    await loadOwnerProfile(true);
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    clearOwnerState();
    setProfileError(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      throw new Error(error.message);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        gym,
        settings,
        loading,
        configured: isSupabaseConfigured,
        profileError,
        pendingVerificationCount,
        refreshProfile,
        refreshPendingCount,
        signIn,
        signOut,
        requestPasswordReset,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
