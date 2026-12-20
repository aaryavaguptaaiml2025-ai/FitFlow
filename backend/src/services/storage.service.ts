import crypto from 'node:crypto';
import type { Request } from 'express';
import multer, { type FileFilterCallback } from 'multer';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export const QR_BUCKET = 'gym-qr-codes';
export const PROOF_BUCKET = 'payment-proofs';

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req: Request, file: Express.Multer.File, cb: FileFilterCallback): void => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError('Only PNG, JPG, or WebP images are allowed.', 400));
      return;
    }
    cb(null, true);
  },
});

export async function uploadGymQrImage(
  gymId: string,
  file: Express.Multer.File,
  previousPath?: string | null
): Promise<{ path: string; publicUrl: string }> {
  const ext = EXT_BY_MIME[file.mimetype] || 'png';
  const fileName = `${gymId}/qr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(QR_BUCKET)
    .upload(fileName, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadError) {
    throw new AppError(`Failed to upload QR image: ${uploadError.message}`, 500);
  }

  // Clean up previous QR image best-effort
  if (previousPath) {
    void supabaseAdmin.storage.from(QR_BUCKET).remove([previousPath]);
  }

  const { data } = supabaseAdmin.storage.from(QR_BUCKET).getPublicUrl(fileName);
  return { path: fileName, publicUrl: data.publicUrl };
}

export async function uploadPaymentProof(
  gymId: string,
  paymentId: string,
  file: Express.Multer.File
): Promise<string> {
  const ext = EXT_BY_MIME[file.mimetype] || 'jpg';
  const filePath = `${gymId}/${paymentId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;

  const { error } = await supabaseAdmin.storage
    .from(PROOF_BUCKET)
    .upload(filePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) {
    throw new AppError(`Failed to upload payment screenshot: ${error.message}`, 500);
  }

  return filePath;
}

export async function createProofSignedUrl(filePath: string | null | undefined): Promise<string | null> {
  if (!filePath) return null;
  const { data, error } = await supabaseAdmin.storage
    .from(PROOF_BUCKET)
    .createSignedUrl(filePath, 60 * 15); // 15 minutes
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}
