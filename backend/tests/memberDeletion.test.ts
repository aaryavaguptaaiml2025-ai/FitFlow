import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../src/utils/errors.js';
import {
  deleteMemberSafely,
  PROTECTED_PAYMENT_STATUSES,
  type MemberDeletionRepo,
} from '../src/utils/memberDeletion.js';

function createMockRepo(opts: {
  memberExists?: boolean;
  photoPath?: string | null;
  protectedCount?: number;
}): {
  repo: MemberDeletionRepo;
  deletedCalls: Array<{ gymId: string; memberId: string }>;
  deletedPhotos: string[];
} {
  const deletedCalls: Array<{ gymId: string; memberId: string }> = [];
  const deletedPhotos: string[] = [];
  const repo: MemberDeletionRepo = {
    async findMemberById() {
      return opts.memberExists === false
        ? null
        : { id: 'member-1', photo_path: opts.photoPath ?? null };
    },
    async countProtectedPayments() {
      return opts.protectedCount ?? 0;
    },
    async deleteMember(gymId, memberId) {
      deletedCalls.push({ gymId, memberId });
    },
    async deleteMemberPhoto(photoPath) {
      deletedPhotos.push(photoPath);
    },
  };
  return { repo, deletedCalls, deletedPhotos };
}

describe('member deletion payment protection', () => {
  it('protects paid and pending_verification payment statuses', () => {
    assert.deepEqual([...PROTECTED_PAYMENT_STATUSES], ['paid', 'pending_verification']);
  });

  it('throws 404 when member does not exist in owner gym', async () => {
    const { repo, deletedCalls } = createMockRepo({ memberExists: false });

    await assert.rejects(
      () => deleteMemberSafely(repo, 'gym-1', 'member-1'),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 404);
        return true;
      }
    );
    assert.equal(deletedCalls.length, 0);
  });

  it('blocks deletion with 409 when member has paid or pending_verification payments', async () => {
    const { repo, deletedCalls, deletedPhotos } = createMockRepo({
      memberExists: true,
      photoPath: 'gym-1/member-1.jpg',
      protectedCount: 2,
    });

    await assert.rejects(
      () => deleteMemberSafely(repo, 'gym-1', 'member-1'),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 409);
        assert.match(err.message, /deactivate/i);
        assert.deepEqual(err.details, {
          code: 'MEMBER_HAS_PROTECTED_PAYMENTS',
          can_deactivate: true,
          protected_payment_count: 2,
        });
        return true;
      }
    );
    assert.equal(deletedCalls.length, 0);
    assert.equal(deletedPhotos.length, 0);
  });

  it('allows deletion and removes stored member photo when no protected payments exist', async () => {
    const { repo, deletedCalls, deletedPhotos } = createMockRepo({
      memberExists: true,
      photoPath: 'gym-1/member-1.jpg',
      protectedCount: 0,
    });

    await deleteMemberSafely(repo, 'gym-1', 'member-1');

    assert.deepEqual(deletedCalls, [{ gymId: 'gym-1', memberId: 'member-1' }]);
    assert.deepEqual(deletedPhotos, ['gym-1/member-1.jpg']);
  });
});
