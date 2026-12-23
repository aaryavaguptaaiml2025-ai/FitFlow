import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { motion, AnimatePresence } from 'framer-motion';
import {
  QrCode,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Clock,
  LogOut,
  Calendar,
  CreditCard,
  Loader2,
  User,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { StatusBadge } from '../../components/ui/Badge';
import type { AccessSnapshot, GeneratedAccessQr } from '../../types';

const SESSION_STORAGE_KEY = 'fitflow_member_access_session_v1';

interface StoredSession {
  sessionToken: string;
  gymSlug: string;
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.sessionToken === 'string' && typeof parsed.gymSlug === 'string') {
      return { sessionToken: parsed.sessionToken, gymSlug: parsed.gymSlug };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession | null) {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function MemberAccessPage() {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();

  const [stored, setStored] = useState<StoredSession | null>(() => readStoredSession());

  // Sign-in form state
  const [gymSlug, setGymSlug] = useState(routeSlug || stored?.gymSlug || '');
  const [memberCode, setMemberCode] = useState(searchParams.get('code') || '');
  const [phone, setPhone] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // QR & member status state
  const [snapshot, setSnapshot] = useState<AccessSnapshot | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [ttlSeconds, setTtlSeconds] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [generating, setGenerating] = useState(false);
  const [qrError, setQrError] = useState('');
  const [initializing, setInitializing] = useState(Boolean(stored));

  const autoRefreshLockRef = useRef(false);

  const signOut = useCallback(() => {
    saveStoredSession(null);
    setStored(null);
    setSnapshot(null);
    setQrDataUrl('');
    setExpiresAtMs(null);
    setSecondsLeft(0);
    setQrError('');
    setAuthError('');
  }, []);

  const generateQr = useCallback(
    async (sessionToken: string) => {
      setGenerating(true);
      setQrError('');
      try {
        const res = await apiRequest<GeneratedAccessQr>('/api/access/qr/generate', {
          method: 'POST',
          auth: false,
          headers: { Authorization: `Bearer ${sessionToken}` },
        });

        // Encode ONLY the opaque server-generated token — zero PII
        const dataUrl = await QRCode.toDataURL(res.token, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#17251D',
            light: '#FFFFFF',
          },
        });

        setSnapshot({
          gym: res.gym,
          member: res.member,
          membership: res.membership,
        });
        setQrDataUrl(dataUrl);
        setTtlSeconds(res.ttl_seconds || 30);
        const expiryMs = new Date(res.expires_at).getTime();
        setExpiresAtMs(expiryMs);
        setSecondsLeft(Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000)));
        autoRefreshLockRef.current = false;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          signOut();
          setAuthError('Your session expired. Please sign in again to generate a QR pass.');
          return;
        }
        setQrError(err instanceof Error ? err.message : 'Unable to generate QR pass. Check your connection.');
      } finally {
        setGenerating(false);
        setInitializing(false);
      }
    },
    [signOut]
  );

  // Restore session & auto-generate QR on mount
  useEffect(() => {
    if (!stored) {
      setInitializing(false);
      return;
    }
    if (routeSlug && stored.gymSlug !== routeSlug.toLowerCase()) {
      setGymSlug(routeSlug);
      setInitializing(false);
      return;
    }
    void generateQr(stored.sessionToken);
  }, [stored, routeSlug, generateQr]);

  // Countdown tick + automatic refresh when expired
  useEffect(() => {
    if (!expiresAtMs || !stored) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0 && !autoRefreshLockRef.current) {
        autoRefreshLockRef.current = true;
        void generateQr(stored.sessionToken);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [expiresAtMs, stored, generateQr]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSigningIn(true);
    try {
      const slugClean = (routeSlug || gymSlug).trim().toLowerCase();
      const res = await apiRequest<AccessSnapshot & { session_token: string }>(
        '/api/access/member/session',
        {
          method: 'POST',
          auth: false,
          body: {
            gym_slug: slugClean,
            member_code: memberCode.trim().toUpperCase(),
            phone: phone.trim(),
          },
        }
      );

      const newSession: StoredSession = {
        sessionToken: res.session_token,
        gymSlug: slugClean,
      };
      saveStoredSession(newSession);
      setSnapshot({
        gym: res.gym,
        member: res.member,
        membership: res.membership,
      });
      setStored(newSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify member details.');
    } finally {
      setSigningIn(false);
    }
  };

  const progressPct = useMemo(() => {
    if (ttlSeconds <= 0) return 0;
    return Math.max(0, Math.min(100, (secondsLeft / ttlSeconds) * 100));
  }, [secondsLeft, ttlSeconds]);

  const isExpiring = secondsLeft <= 8 && secondsLeft > 0;
  const membershipStatus = snapshot?.membership?.status || snapshot?.member.current_status;
  const isMembershipBlocked =
    !snapshot?.member.is_active ||
    membershipStatus === 'expired' ||
    membershipStatus === 'pending_payment' ||
    membershipStatus === 'suspended';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7F2] px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between px-1">
          <FitFlowLogo variant="wordmark" size="md" />
          {stored && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#68756B] transition hover:bg-white hover:text-[#DC2626]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch member
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {!stored ? (
            <motion.div
              key="login"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="card p-6 sm:p-7"
            >
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#17251D] text-[#A6D957]">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="font-display text-lg font-extrabold text-[#17251D]">
                    Member Access Pass
                  </h1>
                  <p className="text-xs text-[#68756B]">
                    Sign in to generate your rotating 30-second entry QR
                  </p>
                </div>
              </div>

              {authError && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSignIn(e)} className="space-y-4">
                {!routeSlug && (
                  <div>
                    <label className="label-text" htmlFor="gym-slug">
                      Gym Code
                    </label>
                    <input
                      id="gym-slug"
                      type="text"
                      value={gymSlug}
                      onChange={(e) => setGymSlug(e.target.value)}
                      placeholder="e.g. iron-fitness"
                      className="input-field"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="label-text" htmlFor="member-code">
                    Member ID
                  </label>
                  <input
                    id="member-code"
                    type="text"
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value.toUpperCase())}
                    placeholder="e.g. GYM-0001"
                    className="input-field font-mono uppercase"
                    required
                  />
                </div>

                <div>
                  <label className="label-text" htmlFor="member-phone">
                    Registered Mobile Number
                  </label>
                  <input
                    id="member-phone"
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="input-field"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="btn-primary w-full py-3"
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4 text-[#A6D957]" />
                      Open My Access Pass
                    </>
                  )}
                </button>
              </form>

              <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#68756B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                Single-use encrypted QR • No personal data stored in code
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="pass"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="card overflow-hidden"
            >
              {/* Top member strip */}
              <div className="flex items-center justify-between gap-3 border-b border-[#E5EBE3] bg-[#17251D] px-5 py-4 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  {snapshot?.member.photo_url ? (
                    <img
                      src={snapshot.member.photo_url}
                      alt={snapshot.member.full_name}
                      className="h-11 w-11 shrink-0 rounded-xl border border-white/20 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#A6D957]">
                      <User className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-bold">
                      {snapshot?.member.full_name || 'Loading member...'}
                    </p>
                    <p className="truncate text-xs text-white/70">
                      {snapshot?.member.member_code}
                      {snapshot?.gym?.name ? ` • ${snapshot.gym.name}` : ''}
                    </p>
                  </div>
                </div>
                {membershipStatus && (
                  <div className="shrink-0">
                    <StatusBadge status={membershipStatus} />
                  </div>
                )}
              </div>

              <div className="p-6 text-center">
                {isMembershipBlocked && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-medium text-[#B45309]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {membershipStatus === 'payment_pending'
                        ? 'Your payment is pending verification. Reception may deny entry until approved.'
                        : membershipStatus === 'expired'
                        ? 'Your membership has expired. Please renew before scanning at reception.'
                        : 'Your membership is currently inactive or suspended. Please contact the gym owner.'}
                    </span>
                  </div>
                )}

                {qrError ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-5 py-10">
                    <AlertTriangle className="h-8 w-8 text-[#DC2626]" />
                    <p className="mt-3 text-sm font-semibold text-[#17251D]">Could not generate QR</p>
                    <p className="mt-1 text-xs text-[#68756B]">{qrError}</p>
                    <button
                      type="button"
                      onClick={() => stored && void generateQr(stored.sessionToken)}
                      className="btn-primary mt-4 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try Again
                    </button>
                  </div>
                ) : (
                  <div className="mx-auto inline-flex flex-col items-center">
                    <div className="relative rounded-2xl border border-[#E5EBE3] bg-white p-3 shadow-sm">
                      {initializing || (!qrDataUrl && generating) ? (
                        <div className="flex h-60 w-60 flex-col items-center justify-center gap-2 text-[#68756B]">
                          <Loader2 className="h-7 w-7 animate-spin text-[#17251D]" />
                          <span className="text-xs font-medium">Generating secure QR...</span>
                        </div>
                      ) : (
                        <motion.img
                          key={qrDataUrl}
                          initial={{ opacity: 0.4, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.2 }}
                          src={qrDataUrl}
                          alt="FitFlow dynamic entry QR code"
                          className="h-60 w-60 select-none rounded-lg"
                        />
                      )}
                    </div>

                    {/* Countdown bar */}
                    <div className="mt-5 w-60">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                        <span className="inline-flex items-center gap-1.5 text-[#68756B]">
                          <Clock className="h-3.5 w-3.5" />
                          Refreshes in
                        </span>
                        <span
                          className={`font-mono text-sm ${
                            isExpiring ? 'text-[#DC2626]' : 'text-[#17251D]'
                          }`}
                        >
                          {secondsLeft}s
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5EBE3]">
                        <motion.div
                          className={`h-full rounded-full transition-colors ${
                            isExpiring ? 'bg-[#DC2626]' : 'bg-[#89C734]'
                          }`}
                          animate={{ width: `${progressPct}%` }}
                          transition={{ duration: 0.25, ease: 'linear' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => stored && void generateQr(stored.sessionToken)}
                  className="btn-secondary mt-5 w-full"
                >
                  <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
                  {generating ? 'Generating...' : 'Generate New QR'}
                </button>

                {/* Membership details */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 text-left">
                  <div className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3.5 py-2.5">
                    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#68756B]">
                      <Calendar className="h-3 w-3" /> Valid Until
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#17251D]">
                      {snapshot?.membership?.end_date
                        ? formatDate(snapshot.membership.end_date)
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3.5 py-2.5">
                    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#68756B]">
                      <CreditCard className="h-3 w-3" /> Payment
                    </p>
                    <p className="mt-0.5 text-sm font-bold capitalize text-[#17251D]">
                      {(snapshot?.membership?.payment_status || 'none').replace('_', ' ')}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-[11px] leading-relaxed text-[#68756B]">
                  Hold this screen up to the FitFlow Access Terminal at reception. Each QR works once
                  and expires automatically after 30 seconds.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
