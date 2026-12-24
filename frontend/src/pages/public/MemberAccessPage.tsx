import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  XCircle,
  ArrowRight,
  IndianRupee,
  Camera,
  Flame,
  Save,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { SMART_ACCESS_ENABLED } from '../../lib/features';
import { formatCurrency, formatDate, formatDateTime } from '../../lib/format';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { StatusBadge } from '../../components/ui/Badge';
import type {
  AccessSnapshot,
  GeneratedAccessQr,
  MemberDashboardResponse,
} from '../../types';

const SESSION_STORAGE_KEY = 'fitflow_member_access_session_v1';

type DashboardTab = 'qr' | 'payments' | 'profile';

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
  const navigate = useNavigate();

  const [stored, setStored] = useState<StoredSession | null>(() => readStoredSession());
  const [activeTab, setActiveTab] = useState<DashboardTab>('qr');

  // Sign-in form state
  const [gymSlug, setGymSlug] = useState(routeSlug || stored?.gymSlug || '');
  const [memberCode, setMemberCode] = useState(searchParams.get('code') || '');
  const [phone, setPhone] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // QR & member status state
  const [snapshot, setSnapshot] = useState<AccessSnapshot | null>(null);
  const [dashboard, setDashboard] = useState<MemberDashboardResponse | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [ttlSeconds, setTtlSeconds] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [generating, setGenerating] = useState(false);
  const [qrError, setQrError] = useState('');
  const [initializing, setInitializing] = useState(Boolean(stored));

  // Renewal state
  const [renewingPlanId, setRenewingPlanId] = useState<string | null>(null);
  const [renewError, setRenewError] = useState('');

  // Profile self-edit & photo upload state
  const [emailDraft, setEmailDraft] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const autoRefreshLockRef = useRef(false);

  const signOut = useCallback(() => {
    saveStoredSession(null);
    setStored(null);
    setSnapshot(null);
    setDashboard(null);
    setQrDataUrl('');
    setExpiresAtMs(null);
    setSecondsLeft(0);
    setQrError('');
    setAuthError('');
    setRenewError('');
    setProfileMsg('');
    setProfileErr('');
    setActiveTab('qr');
  }, []);

  const loadDashboard = useCallback(
    async (sessionToken: string) => {
      setLoadingDashboard(true);
      try {
        const res = await apiRequest<MemberDashboardResponse>('/api/access/dashboard', {
          method: 'GET',
          auth: false,
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        setDashboard(res);
        setEmailDraft(res.member.email || '');
        setSnapshot({
          gym: res.gym ? { id: res.gym.id, name: res.gym.name, slug: res.gym.slug } : null,
          member: {
            id: res.member.id,
            member_code: res.member.member_code,
            full_name: res.member.full_name,
            current_status: res.member.current_status,
            is_active: res.member.is_active,
            photo_url: res.member.photo_url,
          },
          membership: res.membership,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          signOut();
          setAuthError('Your session expired. Please sign in again.');
        }
      } finally {
        setLoadingDashboard(false);
      }
    },
    [signOut]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !stored) return;
    setProfileErr('');
    setProfileMsg('');
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await apiRequest<{ member: MemberDashboardResponse['member'] }>(
        '/api/access/member/profile',
        {
          method: 'PATCH',
          auth: false,
          headers: { Authorization: `Bearer ${stored.sessionToken}` },
          body: formData,
        }
      );
      setDashboard((prev) => (prev ? { ...prev, member: res.member } : prev));
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              member: { ...prev.member, photo_url: res.member.photo_url },
            }
          : prev
      );
      setProfileMsg('Profile photo updated.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stored) return;
    setProfileErr('');
    setProfileMsg('');
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ member: MemberDashboardResponse['member'] }>(
        '/api/access/member/profile',
        {
          method: 'PATCH',
          auth: false,
          headers: { Authorization: `Bearer ${stored.sessionToken}` },
          body: { email: emailDraft.trim() },
        }
      );
      setDashboard((prev) => (prev ? { ...prev, member: res.member } : prev));
      setEmailDraft(res.member.email || '');
      setProfileMsg('Email saved.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to update email.');
    } finally {
      setSavingProfile(false);
    }
  };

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
          width: 360,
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
        setQrError(
          err instanceof Error
            ? err.message
            : 'Unable to generate QR pass. Check your connection.'
        );
      } finally {
        setGenerating(false);
        setInitializing(false);
      }
    },
    [signOut]
  );

  // Restore session, auto-generate QR, and fetch dashboard data on mount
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
    void loadDashboard(stored.sessionToken);
  }, [stored, routeSlug, generateQr, loadDashboard]);

  // Countdown tick + automatic refresh when expired (only while on QR tab to save tokens)
  useEffect(() => {
    if (!expiresAtMs || !stored || activeTab !== 'qr') return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0 && !autoRefreshLockRef.current) {
        autoRefreshLockRef.current = true;
        void generateQr(stored.sessionToken);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [expiresAtMs, stored, activeTab, generateQr]);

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
      setActiveTab('qr');
      setStored(newSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify member details.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleStartRenewal = async (planId: string) => {
    if (!stored) return;
    setRenewError('');
    setRenewingPlanId(planId);
    try {
      const res = await apiRequest<{
        existing_open_payment: boolean;
        submission_token: string;
        message: string;
      }>('/api/access/member/renew', {
        method: 'POST',
        auth: false,
        headers: { Authorization: `Bearer ${stored.sessionToken}` },
        body: { plan_id: planId },
      });

      if (res.submission_token) {
        navigate(`/pay/${res.submission_token}`);
      } else {
        await loadDashboard(stored.sessionToken);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        signOut();
        setAuthError('Your session expired. Please sign in again.');
        return;
      }
      setRenewError(err instanceof Error ? err.message : 'Could not start renewal.');
    } finally {
      setRenewingPlanId(null);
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

  const openPayment = dashboard?.open_payment ?? null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7F2] px-4 py-6 sm:py-8">
      <div className="w-full max-w-md space-y-3.5">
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
                    Member Portal
                  </h1>
                  <p className="text-xs text-[#68756B]">
                    Access your rotating entry QR, profile, and payments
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
                      Open Member Portal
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
              key="dashboard"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="card overflow-hidden"
            >
              {/* Top member strip */}
              <div className="flex items-center justify-between gap-3 bg-[#17251D] px-5 py-4 text-white">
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

              {/* Priority 3-Tab Switcher (QR Pass first) */}
              <div className="grid grid-cols-3 border-b border-[#E5EBE3] bg-[#F4F7F2]/60 p-1.5">
                {(
                  [
                    { id: 'qr', label: 'QR Pass', icon: QrCode },
                    { id: 'payments', label: 'Payments', icon: CreditCard },
                    { id: 'profile', label: 'Profile', icon: User },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const isActive = activeTab === id;
                  const showDot = id === 'payments' && Boolean(openPayment);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`relative flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${
                        isActive
                          ? 'bg-white text-[#17251D] shadow-sm'
                          : 'text-[#68756B] hover:text-[#17251D]'
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          isActive ? 'text-[#65A30D]' : 'text-[#68756B]'
                        }`}
                      />
                      <span>{label}</span>
                      {showDot && (
                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {/* TAB 1: QR PASS (DEFAULT & MAIN FEATURE) */}
                {activeTab === 'qr' && (
                  <motion.div
                    key="tab-qr"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="p-6 text-center"
                  >
                    {isMembershipBlocked && (
                      <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-medium text-[#B45309]">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            {membershipStatus === 'pending_payment'
                              ? 'Payment pending. Complete or update your payment for entry.'
                              : membershipStatus === 'expired'
                              ? 'Your membership expired. Renew now to unlock entry.'
                              : 'Membership is currently inactive or suspended.'}
                          </span>
                        </div>
                        {membershipStatus !== 'suspended' && (
                          <button
                            type="button"
                            onClick={() =>
                              openPayment
                                ? navigate(`/pay/${openPayment.submission_token}`)
                                : setActiveTab('payments')
                            }
                            className="shrink-0 rounded-lg bg-[#17251D] px-2.5 py-1 text-[11px] font-bold text-[#A6D957] hover:bg-[#24382D]"
                          >
                            Pay
                          </button>
                        )}
                      </div>
                    )}

                    {qrError ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-5 py-10">
                        <AlertTriangle className="h-8 w-8 text-[#DC2626]" />
                        <p className="mt-3 text-sm font-semibold text-[#17251D]">
                          Could not generate QR
                        </p>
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
                            <div className="flex h-64 w-64 flex-col items-center justify-center gap-2 text-[#68756B]">
                              <Loader2 className="h-7 w-7 animate-spin text-[#17251D]" />
                              <span className="text-xs font-medium">
                                Generating secure QR...
                              </span>
                            </div>
                          ) : (
                            <motion.img
                              key={qrDataUrl}
                              initial={{ opacity: 0.4, scale: 0.96 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.2 }}
                              src={qrDataUrl}
                              alt="FitFlow dynamic entry QR code"
                              className="h-64 w-64 select-none rounded-lg"
                            />
                          )}
                        </div>

                        {/* Countdown bar */}
                        <div className="mt-5 w-64">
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
                      className="btn-primary mt-5 w-full"
                    >
                      <RefreshCw
                        className={`h-4 w-4 text-[#A6D957] ${generating ? 'animate-spin' : ''}`}
                      />
                      {generating ? 'Generating...' : 'Generate New QR'}
                    </button>

                    {/* Quick status summary */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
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
                      <button
                        type="button"
                        onClick={() => setActiveTab('payments')}
                        className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3.5 py-2.5 text-left transition hover:border-[#A6D957]"
                      >
                        <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#68756B]">
                          <CreditCard className="h-3 w-3" /> Payment
                        </p>
                        <p className="mt-0.5 flex items-center justify-between text-sm font-bold capitalize text-[#17251D]">
                          <span>
                            {(snapshot?.membership?.payment_status || 'none').replace('_', ' ')}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#68756B]" />
                        </p>
                      </button>
                    </div>

                    <p className="mt-4 text-[11px] leading-relaxed text-[#68756B]">
                      Hold this screen up to the reception scanner. Each QR works once and expires
                      after 30 seconds.
                    </p>
                  </motion.div>
                )}

                {/* TAB 2: PAYMENTS & RENEWAL */}
                {activeTab === 'payments' && (
                  <motion.div
                    key="tab-payments"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4 p-5"
                  >
                    {openPayment && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wide text-[#B45309]">
                              {openPayment.status === 'pending_verification'
                                ? 'Payment Submitted — Awaiting Approval'
                                : 'Open Payment Due'}
                            </p>
                            <p className="mt-1 font-display text-lg font-extrabold text-[#17251D]">
                              {formatCurrency(openPayment.amount)}
                            </p>
                            <p className="text-xs text-[#68756B]">
                              {openPayment.plan_name}
                              {openPayment.utr_number ? ` • UTR: ${openPayment.utr_number}` : ''}
                            </p>
                          </div>
                          <StatusBadge status={openPayment.status} />
                        </div>
                        {openPayment.submission_token && (
                          <Link
                            to={`/pay/${openPayment.submission_token}`}
                            className="btn-primary mt-3 w-full text-xs"
                          >
                            <CreditCard className="h-3.5 w-3.5 text-[#A6D957]" />
                            {openPayment.status === 'pending_verification'
                              ? 'View / Update Payment Proof'
                              : 'Complete UPI Payment'}
                          </Link>
                        )}
                      </div>
                    )}

                    {/* Renew / Extend Membership */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h2 className="font-display text-sm font-bold text-[#17251D]">
                          Renew / Extend Plan
                        </h2>
                        {loadingDashboard && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#68756B]" />
                        )}
                      </div>
                      {renewError && (
                        <div className="mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                          {renewError}
                        </div>
                      )}
                      {(dashboard?.plans ?? []).length === 0 ? (
                        <p className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3.5 py-3 text-xs text-[#68756B]">
                          No active renewal plans available right now. Please contact reception.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {dashboard?.plans.map((plan) => (
                            <div
                              key={plan.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2]/60 px-3.5 py-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-[#17251D]">
                                  {plan.name}
                                </p>
                                <p className="text-xs font-semibold text-[#68756B]">
                                  {formatCurrency(plan.price)}
                                  {plan.duration_months
                                    ? ` • ${plan.duration_months} mo`
                                    : plan.duration_days
                                    ? ` • ${plan.duration_days} days`
                                    : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={renewingPlanId !== null}
                                onClick={() => void handleStartRenewal(plan.id)}
                                className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                              >
                                {renewingPlanId === plan.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <IndianRupee className="h-3 w-3" />
                                )}
                                {openPayment ? 'Pay Open' : 'Renew'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Payment History */}
                    <div>
                      <h2 className="mb-2 font-display text-sm font-bold text-[#17251D]">
                        Payment History
                      </h2>
                      {(dashboard?.payments ?? []).length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#E5EBE3] px-3.5 py-6 text-center text-xs text-[#68756B]">
                          No payments recorded yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E5EBE3] rounded-xl border border-[#E5EBE3]">
                          {dashboard?.payments.map((pay) => (
                            <div
                              key={pay.id}
                              className="flex items-start justify-between gap-3 px-3.5 py-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#17251D]">
                                  {pay.plan_name} • {formatCurrency(pay.amount)}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#68756B]">
                                  {formatDate(pay.created_at)}
                                  {pay.utr_number ? ` • UTR ${pay.utr_number}` : ''}
                                </p>
                                {pay.rejection_reason && (
                                  <p className="mt-1 text-[11px] font-medium text-[#DC2626]">
                                    Reason: {pay.rejection_reason}
                                  </p>
                                )}
                                {pay.submission_token &&
                                  (pay.status === 'pending' ||
                                    pay.status === 'pending_verification') && (
                                    <Link
                                      to={`/pay/${pay.submission_token}`}
                                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-2"
                                    >
                                      Update payment
                                      <ArrowRight className="h-3 w-3" />
                                    </Link>
                                  )}
                              </div>
                              <StatusBadge status={pay.status} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* TAB 3: PROFILE & CHECK-INS */}
                {activeTab === 'profile' && (
                  <motion.div
                    key="tab-profile"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4 p-5"
                  >
                    {/* Attendance Streak & Monthly Summary */}
                    {SMART_ACCESS_ENABLED && dashboard?.attendance && (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-2 py-2.5">
                          <p className="text-lg font-extrabold text-[#17251D]">
                            {dashboard.attendance.month_checkins}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#68756B]">
                            This Month
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#A6D957]/60 bg-[#A6D957]/15 px-2 py-2.5">
                          <p className="flex items-center justify-center gap-1 text-lg font-extrabold text-[#17251D]">
                            <Flame className="h-4 w-4 text-amber-500" />
                            {dashboard.attendance.current_streak}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#3A5A40]">
                            Day Streak
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-2 py-2.5">
                          <p className="text-lg font-extrabold text-[#17251D]">
                            {dashboard.attendance.total_checkins_60d}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#68756B]">
                            Last 60d
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Photo Upload & Feedback */}
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EBE3] bg-white p-3.5">
                      <div className="flex items-center gap-3">
                        {snapshot?.member.photo_url ? (
                          <img
                            src={snapshot.member.photo_url}
                            alt={snapshot.member.full_name}
                            className="h-12 w-12 shrink-0 rounded-xl border border-[#E5EBE3] object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F4F7F2] text-[#68756B]">
                            <User className="h-5 w-5" />
                          </div>
                        )}
                        <div className="text-xs">
                          <p className="font-bold text-[#17251D]">Profile Photo</p>
                          <p className="text-[11px] text-[#68756B]">Shown at reception scan</p>
                        </div>
                      </div>
                      <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                        {uploadingPhoto ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        {uploadingPhoto ? 'Uploading...' : 'Change'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={uploadingPhoto}
                          onChange={(e) => void handlePhotoUpload(e)}
                        />
                      </label>
                    </div>

                    {profileMsg && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                        {profileMsg}
                      </div>
                    )}
                    {profileErr && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626]">
                        {profileErr}
                      </div>
                    )}

                    {/* Member info card */}
                    <div className="space-y-2.5 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2]/60 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#68756B]">Member ID</span>
                        <span className="font-mono font-bold text-[#17251D]">
                          {dashboard?.member.member_code || snapshot?.member.member_code}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#68756B]">
                          <Phone className="h-3 w-3" /> Phone
                        </span>
                        <span className="font-bold text-[#17251D]">
                          {dashboard?.member.phone || '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#68756B]">Plan</span>
                        <span className="font-bold text-[#17251D]">
                          {snapshot?.membership?.plan_name || 'No active plan'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#68756B]">Validity</span>
                        <span className="font-bold text-[#17251D]">
                          {snapshot?.membership
                            ? `${formatDate(snapshot.membership.start_date)} – ${formatDate(
                                snapshot.membership.end_date
                              )}`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Inline Edit Email */}
                    <form
                      onSubmit={(e) => void handleSaveEmail(e)}
                      className="flex items-center gap-2 rounded-xl border border-[#E5EBE3] bg-white p-2.5"
                    >
                      <Mail className="ml-1 h-4 w-4 shrink-0 text-[#68756B]" />
                      <input
                        type="email"
                        value={emailDraft}
                        onChange={(e) => setEmailDraft(e.target.value)}
                        placeholder="Add or update your email"
                        className="min-w-0 flex-1 bg-transparent text-xs text-[#17251D] placeholder:text-[#68756B]/70 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="btn-primary shrink-0 px-3 py-1.5 text-xs"
                      >
                        {savingProfile ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5 text-[#A6D957]" />
                        )}
                        Save
                      </button>
                    </form>

                    {/* Gym Contact */}
                    {dashboard?.gym && (dashboard.gym.phone || dashboard.gym.address) && (
                      <div className="rounded-xl border border-[#E5EBE3] bg-white p-3.5 text-xs">
                        <p className="font-display text-xs font-bold text-[#17251D]">
                          {dashboard.gym.name}
                        </p>
                        {dashboard.gym.phone && (
                          <p className="mt-1 flex items-center gap-1.5 text-[#68756B]">
                            <Phone className="h-3 w-3" /> {dashboard.gym.phone}
                          </p>
                        )}
                        {dashboard.gym.address && (
                          <p className="mt-1 flex items-center gap-1.5 text-[#68756B]">
                            <MapPin className="h-3 w-3 shrink-0" /> {dashboard.gym.address}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Recent Check-ins */}
                    <div>
                      <h2 className="mb-2 font-display text-sm font-bold text-[#17251D]">
                        Recent Check-ins
                      </h2>
                      {(dashboard?.recent_checkins ?? []).length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#E5EBE3] px-3.5 py-6 text-center text-xs text-[#68756B]">
                          No QR scans yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E5EBE3] rounded-xl border border-[#E5EBE3]">
                          {dashboard?.recent_checkins.map((scan) => (
                            <div
                              key={scan.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {scan.result === 'granted' ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                                ) : (
                                  <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-semibold capitalize text-[#17251D]">
                                    {scan.result === 'granted'
                                      ? 'Entry Granted'
                                      : scan.reason.replace(/_/g, ' ')}
                                  </p>
                                  <p className="text-[11px] text-[#68756B]">
                                    {formatDateTime(scan.created_at)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('qr')}
                      className="btn-primary w-full text-xs"
                    >
                      <QrCode className="h-3.5 w-3.5 text-[#A6D957]" />
                      Back to Entry QR
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
