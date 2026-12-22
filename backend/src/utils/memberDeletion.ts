import { AppError } from './errors.js';

export const PROTECTED_PAYMENT_STATUSES = ['paid', 'pending_verification'] as const;

export interface MemberDeletionRepo {
  findMemberById(
    gymId: string,
    memberId: string
  ): Promise<{ id: string; photo_path?: string | null } | null>;
  countProtectedPayments(gymId: string, memberId: string): Promise<number>;
  deleteMember(gymId: string, memberId: string): Promise<void>;
  deleteMemberPhoto?(photoPath: string): Promise<void>;
}

/**
 * Deletes a member only if they have no paid or pending_verification payments,
 * preserving financial history by directing owners to deactivate instead.
 */
export async function deleteMemberSafely(
  repo: MemberDeletionRepo,
  gymId: string,
  memberId: string
): Promise<void> {
  const existing = await repo.findMemberById(gymId, memberId);
  if (!existing) {
    throw new AppError('Member not found.', 404);
  }

  const protectedCount = await repo.countProtectedPayments(gymId, memberId);
  if (protectedCount > 0) {
    throw new AppError(
      'Cannot delete a member who has paid or pending verification payments. Deactivate this member instead to preserve payment history.',
      409,
      {
        code: 'MEMBER_HAS_PROTECTED_PAYMENTS',
        can_deactivate: true,
        protected_payment_count: protectedCount,
      }
    );
  }

  await repo.deleteMember(gymId, memberId);

  if (existing.photo_path && repo.deleteMemberPhoto) {
    await repo.deleteMemberPhoto(existing.photo_path);
  }
}
