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
  pendingVerificationCount: number;
  refreshProfile: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<OwnerProfile | null>(null);
  const [gym, setGym] = useState<Gym | null>(null);
  const [settings, setSettings] = useState<GymSettings | null>(null);
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshPendingCount = useCallback(async () => {
    try {
      const data = await apiRequest<{ payments: unknown[] }>('/api/payments/pending-verification');
      setPendingVerificationCount(data.payments?.length ?? 0);
    } catch {
      // Non-fatal badge update
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setUser(null);
      setGym(null);
      setSettings(null);
      setPendingVerificationCount(0);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<{
        user: OwnerProfile;
        gym: Gym;
        settings: GymSettings;
      }>('/api/auth/me');
      setUser(me.user);
      setGym(me.gym);
      setSettings(me.settings);
      await refreshPendingCount();
    } catch (err) {
      console.error('Failed to load owner profile:', err);
      setUser(null);
      setGym(null);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        void refreshProfile();
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        void refreshProfile();
      } else {
        setUser(null);
        setGym(null);
        setSettings(null);
        setPendingVerificationCount(0);
        setLoading(false);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [refreshProfile]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase environment variables are not configured.');
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message);
    }
    await refreshProfile();
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setGym(null);
    setSettings(null);
    setPendingVerificationCount(0);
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
        pendingVerificationCount,
        refreshProfile,
        refreshPendingCount,
        signIn,
        signOut,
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
