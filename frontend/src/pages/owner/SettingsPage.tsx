import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Upload,
  Copy,
  Download,
  Printer,
  AlertCircle,
  ExternalLink,
  QrCode,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { FitFlowLogo } from '../../components/brand/FitFlowLogo';
import { PageTransition } from '../../components/ui/Motion';
import type { Gym, GymSettings } from '../../types';

export function SettingsPage() {
  const { gym, settings, refreshProfile, signOut } = useAuth();
  const { notify } = useToast();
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
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState('');
  const [regQrDataUrl, setRegQrDataUrl] = useState<string>('');
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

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
      color: { dark: '#17251D', light: '#ffffff' },
    })
      .then(setRegQrDataUrl)
      .catch(console.error);
  }, [registrationUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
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
      notify('Gym settings saved successfully.');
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
    setError('');
    try {
      const fd = new FormData();
      fd.append('qr_image', file);
      await apiRequest('/api/settings/upi-qr', {
        method: 'POST',
        formData: fd,
      });
      await refreshProfile();
      notify('UPI QR code image uploaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload QR image.');
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('logo', file);
      await apiRequest('/api/settings/logo', {
        method: 'POST',
        formData: fd,
      });
      await refreshProfile();
      notify('Gym logo uploaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload gym logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    setError('');
    try {
      await apiRequest('/api/settings/logo', { method: 'DELETE' });
      await refreshProfile();
      notify('Gym logo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove gym logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('cover_photo', file);
      await apiRequest('/api/settings/cover-photo', {
        method: 'POST',
        formData: fd,
      });
      await refreshProfile();
      notify('Cover photo uploaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover photo.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleRemoveCover = async () => {
    setUploadingCover(true);
    setError('');
    try {
      await apiRequest('/api/settings/cover-photo', { method: 'DELETE' });
      await refreshProfile();
      notify('Cover photo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove cover photo.');
    } finally {
      setUploadingCover(false);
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
    <PageTransition className="space-y-6">
      <div className="no-print page-header-accent">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#17251D]">
            Settings & QR Codes
          </h1>
          <p className="mt-0.5 text-sm text-[#68756B]">
            Configure your UPI QR payment details and share your member registration QR poster
          </p>
        </div>
      </div>

      {error && (
        <div className="no-print flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={handleSave} className="no-print card space-y-5 p-6 lg:col-span-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#17251D]">Gym Profile</h2>
            <p className="text-xs text-[#68756B]">
              Shown on your member registration and payment pages
            </p>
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

          <hr className="border-[#E5EBE3]" />

          <div>
            <h2 className="font-display text-base font-bold text-[#17251D]">
              UPI Payment Configuration
            </h2>
            <p className="text-xs text-[#68756B]">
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
              <p className="mt-1 text-xs text-[#68756B]">
                Example ID: {form.member_id_prefix || 'GYM'}-0001
              </p>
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

        <div className="space-y-6">
          <div className="no-print card space-y-5 p-5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#17251D]">Gym Branding</h2>
              <p className="text-xs text-[#68756B]">
                Logo appears on your sidebar, QR poster, join &amp; payment pages. Cover photo appears on your join page.
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="label-text mb-0">Gym Logo</p>
              {settings?.logo_url ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] p-3">
                  <img
                    src={settings.logo_url}
                    alt={`${gym?.name || 'Gym'} logo`}
                    className="h-14 w-14 rounded-xl border border-[#E5EBE3] bg-white object-cover"
                  />
                  <div className="flex items-center gap-2">
                    <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingLogo ? 'Uploading...' : 'Replace'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={uploadingLogo}
                        onChange={(e) => void handleLogoUpload(e)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleRemoveLogo()}
                      disabled={uploadingLogo}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-55"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="btn-secondary w-full cursor-pointer">
                  <Upload className="h-4 w-4" />
                  {uploadingLogo ? 'Uploading...' : 'Upload Gym Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingLogo}
                    onChange={(e) => void handleLogoUpload(e)}
                  />
                </label>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="label-text mb-0">Cover Photo (optional)</p>
              {settings?.cover_photo_url ? (
                <div className="space-y-2.5">
                  <div className="overflow-hidden rounded-xl border border-[#E5EBE3] bg-[#F4F7F2]">
                    <img
                      src={settings.cover_photo_url}
                      alt={`${gym?.name || 'Gym'} cover`}
                      className="h-28 w-full object-cover"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingCover ? 'Uploading...' : 'Replace'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={uploadingCover}
                        onChange={(e) => void handleCoverUpload(e)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleRemoveCover()}
                      disabled={uploadingCover}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-55"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#CFD9CC] bg-[#F4F7F2] py-5 text-center text-xs font-semibold text-[#17251D] transition hover:border-[#17251D]">
                  <ImageIcon className="h-5 w-5 text-[#68756B]" />
                  <span>{uploadingCover ? 'Uploading...' : 'Upload Cover Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingCover}
                    onChange={(e) => void handleCoverUpload(e)}
                  />
                </label>
              )}
              <p className="text-center text-[11px] text-[#68756B]">PNG, JPG, or WebP · Max 5 MB</p>
            </div>
          </div>

          <div className="no-print card space-y-4 p-5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#17251D]">Your UPI Payment QR</h2>
              <p className="text-xs text-[#68756B]">Shown to members after registration</p>
            </div>

            {settings?.upi_qr_url ? (
              <div className="overflow-hidden rounded-xl border border-[#E5EBE3] bg-white p-2">
                <img
                  src={settings.upi_qr_url}
                  alt="Gym UPI QR code"
                  className="mx-auto max-h-56 w-auto object-contain"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CFD9CC] bg-[#F4F7F2] py-8 text-center">
                <QrCode className="h-8 w-8 text-[#68756B]" />
                <p className="mt-2 text-xs text-[#68756B]">No UPI QR uploaded yet</p>
              </div>
            )}

            <label className="btn-secondary w-full cursor-pointer">
              <Upload className="h-4 w-4" />
              {uploadingQr
                ? 'Uploading...'
                : settings?.upi_qr_url
                  ? 'Replace QR Image'
                  : 'Upload UPI QR Image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingQr}
                onChange={(e) => void handleQrUpload(e)}
              />
            </label>
            <p className="text-center text-[11px] text-[#68756B]">PNG, JPG, or WebP · Max 5 MB</p>
          </div>

          <div className="card space-y-4 p-6 text-center">
            <div className="flex flex-col items-center gap-2">
              {settings?.logo_url ? (
                <img
                  src={settings.logo_url}
                  alt={`${gym?.name || 'Gym'} logo`}
                  className="h-14 w-14 rounded-2xl border border-[#E5EBE3] bg-white object-cover shadow-sm"
                />
              ) : (
                <FitFlowLogo variant="wordmark" size="sm" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#17251D]">{gym?.name}</h2>
              <p className="text-xs font-semibold text-[#16A34A]">
                Scan to Register for Membership
              </p>
            </div>

            {regQrDataUrl && (
              <img
                src={regQrDataUrl}
                alt="Member registration QR code"
                className="mx-auto h-48 w-48 rounded-2xl border border-[#E5EBE3] bg-white p-2.5"
              />
            )}

            <div className="no-print space-y-2.5">
              <div className="flex items-center gap-1.5 rounded-xl border border-[#E5EBE3] bg-[#F4F7F2] px-3 py-2 text-left text-xs">
                <span className="min-w-0 flex-1 truncate font-mono text-[#17251D]">
                  {registrationUrl}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(registrationUrl);
                    notify('Registration URL copied!');
                  }}
                  className="shrink-0 rounded-lg p-1 text-[#68756B] hover:bg-white hover:text-[#17251D]"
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
                className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-[#17251D] underline decoration-[#A6D957] decoration-2 underline-offset-4"
              >
                Preview Registration Page <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Danger Zone: Permanent Account & Data Deletion */}
        <section
          aria-labelledby="danger-zone-heading"
          className="no-print card border-red-200 bg-red-50/40 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2
                id="danger-zone-heading"
                className="font-display text-sm font-bold text-[#991B1B]"
              >
                Delete Gym Account &amp; Data
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#7F1D1D]">
                Permanently deletes your gym profile, plans, members, payment history, access logs,
                uploaded photos/QR codes, and login account. This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label className="label-text !text-[#991B1B]" htmlFor="confirm-delete-slug">
                Type <code>{gym?.slug || 'your-gym-slug'}</code> to confirm
              </label>
              <input
                id="confirm-delete-slug"
                type="text"
                autoComplete="off"
                className="input-field border-red-200 bg-white focus:border-[#DC2626] focus:ring-red-200"
                placeholder={gym?.slug || 'gym-slug'}
                value={deleteConfirmSlug}
                onChange={(e) => setDeleteConfirmSlug(e.target.value)}
              />
            </div>
            <button
              type="button"
              disabled={
                deletingAccount ||
                !gym?.slug ||
                deleteConfirmSlug.trim().toLowerCase() !== gym.slug.toLowerCase()
              }
              onClick={async () => {
                if (!gym?.slug) return;
                setDeletingAccount(true);
                try {
                  await apiRequest('/api/settings/account', {
                    method: 'DELETE',
                    body: { confirm_slug: deleteConfirmSlug.trim() },
                  });
                  notify('Gym account permanently deleted.');
                  await signOut();
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Failed to delete gym account.',
                    'error'
                  );
                } finally {
                  setDeletingAccount(false);
                }
              }}
              className="btn-danger shrink-0"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {deletingAccount ? 'Deleting...' : 'Delete Gym Permanently'}
            </button>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
