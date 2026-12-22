import type { Request } from 'express';
import multer, { type FileFilterCallback } from 'multer';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';
import {
  BRANDING_BUCKET,
  buildGymScopedImagePath,
  isAllowedImageMime,
  MAX_IMAGE_FILE_SIZE_BYTES,
  MEMBER_PHOTOS_BUCKET,
  PROOF_BUCKET,
  QR_BUCKET,
} from '../utils/storageRules.js';

export { BRANDING_BUCKET, MEMBER_PHOTOS_BUCKET, PROOF_BUCKET, QR_BUCKET };

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_FILE_SIZE_BYTES,
  },
  fileFilter: (_req: Request, file: Express.Multer.File, cb: FileFilterCallback): void => {
    if (!isAllowedImageMime(file.mimetype)) {
      cb(new AppError('Only PNG, JPG, or WebP images are allowed.', 400));
      return;
    }
    cb(null, true);
  },
});

export async function removeStorageObject(
  bucket: string,
  filePath: string | null | undefined
): Promise<void> {
  if (!filePath) return;
  await supabaseAdmin.storage.from(bucket).remove([filePath]);
}

export async function uploadGymQrImage(
  gymId: string,
  file: Express.Multer.File,
  previousPath?: string | null
): Promise<{ path: string; publicUrl: string }> {
  const fileName = buildGymScopedImagePath(gymId, 'qr', file.mimetype);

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
    void removeStorageObject(QR_BUCKET, previousPath);
  }

  const { data } = supabaseAdmin.storage.from(QR_BUCKET).getPublicUrl(fileName);
  return { path: fileName, publicUrl: data.publicUrl };
}

export async function uploadGymBrandingImage(
  gymId: string,
  kind: 'logo' | 'cover',
  file: Express.Multer.File,
  previousPath?: string | null
): Promise<{ path: string; publicUrl: string }> {
  const fileName = buildGymScopedImagePath(gymId, kind, file.mimetype);

  const { error: uploadError } = await supabaseAdmin.storage
    .from(BRANDING_BUCKET)
    .upload(fileName, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadError) {
    throw new AppError(`Failed to upload ${kind} image: ${uploadError.message}`, 500);
  }

  if (previousPath) {
    void removeStorageObject(BRANDING_BUCKET, previousPath);
  }

  const { data } = supabaseAdmin.storage.from(BRANDING_BUCKET).getPublicUrl(fileName);
  return { path: fileName, publicUrl: data.publicUrl };
}

export async function uploadPaymentProof(
  gymId: string,
  paymentId: string,
  file: Express.Multer.File
): Promise<string> {
  const filePath = buildGymScopedImagePath(gymId, paymentId, file.mimetype);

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

export async function uploadMemberPhoto(
  gymId: string,
  memberId: string,
  file: Express.Multer.File,
  previousPath?: string | null
): Promise<string> {
  const filePath = buildGymScopedImagePath(gymId, memberId, file.mimetype);

  const { error } = await supabaseAdmin.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .upload(filePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) {
    throw new AppError(`Failed to upload member photo: ${error.message}`, 500);
  }

  if (previousPath) {
    void removeStorageObject(MEMBER_PHOTOS_BUCKET, previousPath);
  }

  return filePath;
}

export async function createMemberPhotoSignedUrl(
  filePath: string | null | undefined
): Promise<string | null> {
  if (!filePath) return null;
  const { data, error } = await supabaseAdmin.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .createSignedUrl(filePath, 60 * 15); // 15 minutes
  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}
