import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Upload,
  Copy,
  Download,
  Printer,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  QrCode,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { Gym, GymSettings } from '../../types';

export function SettingsPage() {
  const { gym, settings, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    gym_name: '',
    phone: '',
    address: '',
    upi_id: '',
    payment_instructions: '',
    member_id_prefix: 'GYM',
    expiring_soon_days: 3,
    currency: 'INR',
  });
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [regQrDataUrl, setRegQrDataUrl] = useState<string>('');

  const registrationUrl = gym?.slug ? `${window.location.origin}/join/${gym.slug}` : '';

  useEffect(() => {
    if (gym && settings) {
      setForm({
        gym_name: gym.name || '',
        phone: gym.phone || '',
        address: gym.address || '',
        upi_id: settings.upi_id || '',
        payment_instructions: settings.payment_instructions || '',
        member_id_prefix: settings.member_id_prefix || 'GYM',
        expiring_soon_days: settings.expiring_soon_days ?? 3,
        currency: settings.currency || 'INR',
      });
    }
  }, [gym, settings]);

  useEffect(() => {
    if (!registrationUrl) return;
    QRCode.toDataURL(registrationUrl, {
      width: 480,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setRegQrDataUrl)
      .catch(console.error);
  }, [registrationUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await apiRequest<{ gym: Gym; settings: GymSettings }>('/api/settings', {
        method: 'PUT',
        body: {
          ...form,
          expiring_soon_days: Number(form.expiring_soon_days),
        },
      });
      await refreshProfile();
      setMessage('Gym settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setMessage('');
    setError('');
    try {
      const fd = new FormData();
      fd.append('qr_image', file);
      await apiRequest('/api/settings/upi-qr', {
        method: 'POST',
        formData: fd,
      });
      await refreshProfile();
      setMessage('UPI QR code image uploaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload QR image.');
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleDownloadRegQr = () => {
    if (!regQrDataUrl) return;
    const a = document.createElement('a');
    a.href = regQrDataUrl;
    a.download = `${gym?.slug || 'gym'}-registration-qr.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-xl font-bold text-slate-900">Settings & QR Codes</h1>
        <p className="text-sm text-slate-500">
          Configure your UPI QR payment details and share your member registration QR code
        </p>
      </div>

      {message && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Settings Form */}
        <form onSubmit={handleSave} className="no-print card space-y-5 p-6 lg:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Gym Profile</h2>
            <p className="text-xs text-slate-500">Shown on your member registration and payment pages</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Gym name *</label>
              <input
                required
                className="input-field"
                value={form.gym_name}
                onChange={(e) => setForm({ ...form, gym_name: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Contact phone</label>
              <input
                className="input-field"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="label-text">Gym address</label>
            <input
              className="input-field"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <hr className="border-slate-200" />

          <div>
            <h2 className="text-base font-semibold text-slate-900">UPI Payment Configuration</h2>
            <p className="text-xs text-slate-500">
              Members pay directly to your existing UPI account — zero gateway fees
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Gym UPI ID</label>
              <input
                className="input-field font-mono"
                placeholder="yourgym@upi"
                value={form.upi_id}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Member ID prefix</label>
              <input
                className="input-field font-mono uppercase"
                maxLength={8}
                value={form.member_id_prefix}
                onChange={(e) =>
                  setForm({
                    ...form,
                    member_id_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  })
                }
              />
              <p className="mt-1 text-xs text-slate-400">Example ID: {form.member_id_prefix || 'GYM'}-0001</p>
            </div>
          </div>

          <div>
            <label className="label-text">Payment instructions for members</label>
            <textarea
              rows={3}
              className="input-field"
              value={form.payment_instructions}
              onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Expiring soon alert window (days)</label>
              <input
                type="number"
                min={1}
                max={30}
                className="input-field"
                value={form.expiring_soon_days}
                onChange={(e) =>
                  setForm({ ...form, expiring_soon_days: Number(e.target.value) || 3 })
                }
              />
            </div>
            <div>
              <label className="label-text">Currency code</label>
              <input
                maxLength={3}
                className="input-field uppercase"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        {/* Right: UPI QR Upload & Member Registration QR */}
        <div className="space-y-6">
          {/* UPI QR Code Upload */}
          <div className="no-print card space-y-4 p-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Your UPI Payment QR</h2>
              <p className="text-xs text-slate-500">Shown to members after registration</p>
            </div>

            {settings?.upi_qr_url ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
                <img
                  src={settings.upi_qr_url}
                  alt="Gym UPI QR code"
                  className="mx-auto max-h-56 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 py-8 text-center">
                <QrCode className="h-8 w-8 text-slate-400" />
                <p className="mt-2 text-xs text-slate-500">No UPI QR uploaded yet</p>
              </div>
            )}

            <label className="btn-secondary w-full cursor-pointer">
              <Upload className="h-4 w-4" />
              {uploadingQr ? 'Uploading...' : settings?.upi_qr_url ? 'Replace QR Image' : 'Upload UPI QR Image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingQr}
                onChange={(e) => void handleQrUpload(e)}
              />
            </label>
            <p className="text-center text-[11px] text-slate-400">PNG, JPG, or WebP · Max 5 MB</p>
          </div>

          {/* Member Registration QR Poster */}
          <div className="card space-y-4 p-5 text-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">{gym?.name}</h2>
              <p className="text-xs font-medium text-green-700">Scan to Register for Membership</p>
            </div>

            {regQrDataUrl && (
              <img
                src={regQrDataUrl}
                alt="Member registration QR code"
                className="mx-auto h-48 w-48 rounded-lg border border-slate-200 bg-white p-2"
              />
            )}

            <div className="no-print space-y-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs">
                <span className="min-w-0 flex-1 truncate font-mono text-slate-600">
                  {registrationUrl}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(registrationUrl);
                    setMessage('Registration URL copied!');
                  }}
                  className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  title="Copy registration URL"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handleDownloadRegQr} className="btn-secondary text-xs">
                  <Download className="h-3.5 w-3.5" /> Download PNG
                </button>
                <button type="button" onClick={() => window.print()} className="btn-secondary text-xs">
                  <Printer className="h-3.5 w-3.5" /> Print Poster
                </button>
              </div>

              <a
                href={registrationUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 text-xs font-medium text-green-700 hover:underline"
              >
                Preview Registration Page <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
