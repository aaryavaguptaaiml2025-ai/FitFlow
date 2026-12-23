import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import jsQR from 'jsqr';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  Clock,
  Calendar,
  CreditCard,
  User,
  Wifi,
  WifiOff,
  Unlink,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate, formatDateTime } from '../../lib/format';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import type { AccessLogRecord, AccessVerifyResponse } from '../../types';

const DEVICE_STORAGE_KEY = 'fitflow_access_terminal_device_v1';
const AUTO_RESET_MS = 3500;
const SAME_TOKEN_COOLDOWN_MS = 6000;

interface PairedDevice {
  deviceId: string;
  deviceSecret: string;
  deviceName?: string;
}

function readPairedDevice(): PairedDevice | null {
  try {
    const raw = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PairedDevice>;
    if (typeof parsed.deviceId === 'string' && typeof parsed.deviceSecret === 'string') {
      return {
        deviceId: parsed.deviceId,
        deviceSecret: parsed.deviceSecret,
        deviceName: parsed.deviceName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function savePairedDevice(device: PairedDevice | null) {
  try {
    if (!device) {
      localStorage.removeItem(DEVICE_STORAGE_KEY);
    } else {
      localStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify(device));
    }
  } catch {
    // Ignore storage failures
  }
}

export function AccessTerminalPage() {
  const [device, setDevice] = useState<PairedDevice | null>(() => readPairedDevice());

  // Pairing form
  const [pairId, setPairId] = useState('');
  const [pairSecret, setPairSecret] = useState('');
  const [pairName, setPairName] = useState('');
  const [pairError, setPairError] = useState('');
  const [pairing, setPairing] = useState(false);

  // Camera & scanner status
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const verifyingRef = useRef(false);
  const lastScannedRef = useRef<{ token: string; at: number } | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'live' | 'error'>('idle');
  const [cameraError, setCameraError] = useState('');
  const [serverOnline, setServerOnline] = useState(true);
  const [scanResult, setScanResult] = useState<AccessVerifyResponse | null>(null);
  const [recentLogs, setRecentLogs] = useState<AccessLogRecord[]>([]);
  const [scanMode, setScanMode] = useState<'entry' | 'exit'>('entry');
  const scanModeRef = useRef<'entry' | 'exit'>('entry');
  const [activeDeviceName, setActiveDeviceName] = useState<string>(device?.deviceName || 'Reception Terminal');

  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);

  const deviceHeaders = useCallback(
    (target: PairedDevice) => ({
      'x-device-id': target.deviceId,
      'x-device-secret': target.deviceSecret,
    }),
    []
  );

  const loadRecentLogs = useCallback(
    async (target: PairedDevice) => {
      try {
        const res = await apiRequest<{ device_name: string; logs: AccessLogRecord[] }>(
          '/api/access/terminal/recent',
          {
            auth: false,
            headers: deviceHeaders(target),
          }
        );
        setActiveDeviceName(res.device_name);
        setRecentLogs(res.logs ?? []);
        setServerOnline(true);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setServerOnline(false);
          setPairError(err.message || 'Terminal credentials were revoked or are invalid.');
        } else {
          setServerOnline(false);
        }
      }
    },
    [deviceHeaders]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearScanResult = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setScanResult(null);
    verifyingRef.current = false;
  }, []);

  const verifyToken = useCallback(
    async (rawToken: string, target: PairedDevice) => {
      if (verifyingRef.current) return;

      const now = Date.now();
      const prev = lastScannedRef.current;
      if (prev && prev.token === rawToken && now - prev.at < SAME_TOKEN_COOLDOWN_MS) {
        return;
      }

      verifyingRef.current = true;
      lastScannedRef.current = { token: rawToken, at: now };

      try {
        const res = await apiRequest<AccessVerifyResponse>('/api/access/qr/verify', {
          method: 'POST',
          auth: false,
          headers: deviceHeaders(target),
          body: { token: rawToken, scan_type: scanModeRef.current },
        });
        setServerOnline(true);
        setScanResult(res);
        void loadRecentLogs(target);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach FitFlow server. Access cannot be granted offline.';
        const isDeviceErr = err instanceof ApiError && (err.status === 401 || err.status === 403);
        if (!isDeviceErr) {
          setServerOnline(false);
        }
        setScanResult({
          result: 'denied',
          reason: isDeviceErr ? 'unauthorized_device' : 'network_error',
          message: msg,
          log_id: null,
          timestamp: new Date().toISOString(),
          last_access_at: null,
          member: null,
          membership: null,
        });
      }

      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = window.setTimeout(() => {
        setScanResult(null);
        verifyingRef.current = false;
      }, AUTO_RESET_MS);
    },
    [deviceHeaders, loadRecentLogs]
  );

  // Start webcam & scanning loop when paired
  useEffect(() => {
    if (!device) {
      stopCamera();
      setCameraState('idle');
      return;
    }

    let cancelled = false;
    void loadRecentLogs(device);

    const start = async () => {
      setCameraState('starting');
      setCameraError('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Webcam access is not supported in this browser. Use HTTPS on Chrome, Edge, or Safari.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        setCameraState('live');

        const tick = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;

          if (v && c && v.readyState >= 2 && !verifyingRef.current) {
            const w = v.videoWidth;
            const h = v.videoHeight;
            if (w > 0 && h > 0) {
              if (c.width !== w || c.height !== h) {
                c.width = w;
                c.height = h;
              }
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imageData = ctx.getImageData(0, 0, w, h);
                const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'dontInvert' });
                if (decoded?.data) {
                  void verifyToken(decoded.data.trim(), device);
                }
              }
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          setCameraState('error');
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Camera permission denied. Allow webcam access to scan member QR passes.'
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      stopCamera();
    };
  }, [device, loadRecentLogs, stopCamera, verifyToken]);

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairError('');
    setPairing(true);
    try {
      const candidate: PairedDevice = {
        deviceId: pairId.trim(),
        deviceSecret: pairSecret.trim(),
        deviceName: pairName.trim() || undefined,
      };
      const res = await apiRequest<{ device_name: string; logs: AccessLogRecord[] }>(
        '/api/access/terminal/recent',
        {
          auth: false,
          headers: deviceHeaders(candidate),
        }
      );
      const verifiedDevice: PairedDevice = {
        ...candidate,
        deviceName: res.device_name,
      };
      savePairedDevice(verifiedDevice);
      setActiveDeviceName(res.device_name);
      setRecentLogs(res.logs ?? []);
      setServerOnline(true);
      setDevice(verifiedDevice);
    } catch (err) {
      setPairError(
        err instanceof Error
          ? err.message
          : 'Could not verify terminal credentials. Check the Device ID and Secret from QR Access settings.'
      );
    } finally {
      setPairing(false);
    }
  };

  const handleUnpair = () => {
    stopCamera();
    savePairedDevice(null);
    setDevice(null);
    setRecentLogs([]);
    setScanResult(null);
    setPairError('');
  };

  // Unpaired state — dark terminal pairing screen
  if (!device) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0F1A14] px-4 py-10 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#17251D] p-7 shadow-2xl">
          <div className="mb-6 flex items-center justify-between">
            <FitFlowLogo variant="wordmark" size="md" theme="dark" />
            <Link
              to="/access-control"
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-2.5 py-1.5 text-xs font-medium text-white/70 transition hover:bg-white/5 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          </div>

          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#A6D957]/15 text-[#A6D957]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-white">
                Pair Access Terminal
              </h1>
              <p className="text-xs text-white/60">
                Enter the terminal credentials generated in Owner Dashboard → QR Access
              </p>
            </div>
          </div>

          {pairError && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {pairError}
            </div>
          )}

          <form onSubmit={(e) => void handlePair(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/60">
                Device ID
              </label>
              <input
                type="text"
                value={pairId}
                onChange={(e) => setPairId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full rounded-xl border border-white/15 bg-[#0F1A14] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-white/30 focus:border-[#A6D957] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/60">
                Device Secret
              </label>
              <input
                type="password"
                value={pairSecret}
                onChange={(e) => setPairSecret(e.target.value)}
                placeholder="ffd_..."
                className="w-full rounded-xl border border-white/15 bg-[#0F1A14] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-white/30 focus:border-[#A6D957] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/60">
                Terminal Label (optional)
              </label>
              <input
                type="text"
                value={pairName}
                onChange={(e) => setPairName(e.target.value)}
                placeholder="Front Desk Laptop"
                className="w-full rounded-xl border border-white/15 bg-[#0F1A14] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-[#A6D957] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pairing}
              className="btn-accent mt-2 w-full py-3 font-bold"
            >
              {pairing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Verifying Terminal...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Connect Scanner Terminal
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isGranted = scanResult?.result === 'granted';

  return (
    <div className="flex min-h-screen flex-col bg-[#0F1A14] text-white">
      {/* Top status bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#17251D]/80 px-5 py-3.5 backdrop-blur">
        <div className="flex items-center gap-3.5">
          <FitFlowLogo variant="wordmark" size="md" theme="dark" />
          <div className="hidden h-5 w-px bg-white/15 sm:block" />
          <div className="hidden sm:block">
            <p className="text-xs font-bold text-white">{activeDeviceName}</p>
            <p className="text-[11px] text-white/55">Smart QR Access Terminal</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Entry / Exit Mode Toggle */}
          <div className="inline-flex rounded-full border border-white/15 bg-[#0F1A14] p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setScanMode('entry')}
              className={`rounded-full px-3 py-1 transition ${
                scanMode === 'entry'
                  ? 'bg-[#A6D957] text-[#17251D]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Entry
            </button>
            <button
              type="button"
              onClick={() => setScanMode('exit')}
              className={`rounded-full px-3 py-1 transition ${
                scanMode === 'exit'
                  ? 'bg-sky-400 text-[#0F1A14]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Exit
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              cameraState === 'live'
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : cameraState === 'starting'
                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                : 'bg-red-500/15 text-red-300 ring-1 ring-red-500/30'
            }`}
          >
            {cameraState === 'live' ? (
              <Camera className="h-3.5 w-3.5" />
            ) : (
              <CameraOff className="h-3.5 w-3.5" />
            )}
            {cameraState === 'live'
              ? 'Camera Live'
              : cameraState === 'starting'
              ? 'Starting Camera'
              : 'Camera Off'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              serverOnline
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : 'bg-red-500/15 text-red-300 ring-1 ring-red-500/30'
            }`}
          >
            {serverOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {serverOnline ? 'Connected' : 'Offline'}
          </span>

          <button
            type="button"
            onClick={handleUnpair}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
            title="Unpair this terminal"
          >
            <Unlink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Unpair</span>
          </button>
        </div>
      </header>

      {/* Main terminal grid */}
      <main className="grid flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-12">
        {/* Scanner Viewport */}
        <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-[#17251D] lg:col-span-8">
          <div className="relative aspect-video min-h-[380px] w-full flex-1 overflow-hidden bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Scanning reticle overlay */}
            {!scanResult && cameraState === 'live' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/20">
                <div className="relative h-64 w-64 rounded-3xl border-2 border-[#A6D957]/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                  <div className="absolute -left-0.5 -top-0.5 h-8 w-8 rounded-tl-3xl border-l-4 border-t-4 border-[#A6D957]" />
                  <div className="absolute -right-0.5 -top-0.5 h-8 w-8 rounded-tr-3xl border-r-4 border-t-4 border-[#A6D957]" />
                  <div className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-3xl border-b-4 border-l-4 border-[#A6D957]" />
                  <div className="absolute -bottom-0.5 -right-0.5 h-8 w-8 rounded-br-3xl border-b-4 border-r-4 border-[#A6D957]" />
                </div>
                <p className="mt-6 rounded-full bg-black/65 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur">
                  Point member&apos;s FitFlow QR pass inside the frame
                </p>
              </div>
            )}

            {/* Camera error state */}
            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F1A14]/95 p-6 text-center">
                <CameraOff className="h-10 w-10 text-red-400" />
                <p className="mt-3 text-base font-bold text-white">Camera Unavailable</p>
                <p className="mt-1 max-w-sm text-xs text-white/65">{cameraError}</p>
              </div>
            )}

            {/* Verification Result Overlay */}
            <AnimatePresence>
              {scanResult && (
                <motion.div
                  key={scanResult.log_id || scanResult.timestamp}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.22 }}
                  className={`absolute inset-0 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md ${
                    isGranted ? 'bg-emerald-950/95' : 'bg-red-950/95'
                  }`}
                >
                  <motion.div
                    initial={{ scale: 0.7 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                    className={`flex h-20 w-20 items-center justify-center rounded-full ${
                      isGranted
                        ? 'bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-400/50'
                        : 'bg-red-500/20 text-red-400 ring-2 ring-red-400/50'
                    }`}
                  >
                    {isGranted ? (
                      <CheckCircle2 className="h-12 w-12" />
                    ) : (
                      <XCircle className="h-12 w-12" />
                    )}
                  </motion.div>

                  <h2
                    className={`mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl ${
                      isGranted ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {isGranted ? 'ACCESS GRANTED' : 'ACCESS DENIED'}
                  </h2>

                  <p className="mt-2 max-w-md text-sm font-medium text-white/85">
                    {scanResult.message}
                  </p>

                  {scanResult.member && (
                    <div className="mt-6 flex w-full max-w-md items-center gap-4 rounded-2xl border border-white/15 bg-black/30 p-4 text-left">
                      {scanResult.member.photo_url ? (
                        <img
                          src={scanResult.member.photo_url}
                          alt={scanResult.member.full_name}
                          className="h-16 w-16 shrink-0 rounded-xl border border-white/20 object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/80">
                          <User className="h-7 w-7" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-lg font-bold text-white">
                          {scanResult.member.full_name}
                        </p>
                        <p className="text-xs font-mono text-white/65">
                          {scanResult.member.member_code}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/80">
                          {scanResult.membership?.end_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-[#A6D957]" />
                              Valid until {formatDate(scanResult.membership.end_date)}
                            </span>
                          )}
                          {scanResult.membership?.payment_status && (
                            <span className="inline-flex items-center gap-1 capitalize">
                              <CreditCard className="h-3 w-3 text-[#A6D957]" />
                              {scanResult.membership.payment_status.replace('_', ' ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] text-white/60">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDateTime(scanResult.timestamp)}
                    </span>
                    {scanResult.last_access_at && (
                      <span>Last entry: {formatDateTime(scanResult.last_access_at)}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={clearScanResult}
                    className="mt-5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Scan Next Member
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Recent Access History Sidebar */}
        <aside className="flex flex-col rounded-3xl border border-white/10 bg-[#17251D] p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-white">Recent Scans</h2>
              <p className="text-xs text-white/55">Live access history for this gym</p>
            </div>
            <button
              type="button"
              onClick={() => void loadRecentLogs(device)}
              className="rounded-xl border border-white/10 p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
              title="Refresh recent scans"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
            {recentLogs.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-center">
                <Clock className="h-6 w-6 text-white/30" />
                <p className="mt-2 text-xs font-medium text-white/55">No scans recorded yet</p>
              </div>
            ) : (
              recentLogs.map((log) => (
                <div
                  key={log.id}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-3 ${
                    log.result === 'granted'
                      ? 'border-emerald-500/20 bg-emerald-500/5'
                      : 'border-red-500/20 bg-red-500/5'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {log.member?.full_name || 'Unknown QR'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-white/60">
                      {log.member?.member_code ? `${log.member.member_code} • ` : ''}
                      {log.result === 'granted' ? 'Entry approved' : log.reason.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        log.result === 'granted'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {log.result}
                    </span>
                    <p className="mt-1 text-[10px] text-white/45">
                      {new Date(log.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
