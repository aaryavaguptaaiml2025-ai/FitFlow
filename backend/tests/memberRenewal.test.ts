import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemberRenewal,
  findMatchingMember,
  handlePublicMemberRenewal,
  type MemberMatchCandidate,
  type OpenPaymentLookupRecord,
  type PublicRenewalRepo,
  type RenewalPlanInput,
} from '../src/utils/memberRenewal.js';
import { canonicalizePhoneForMatch, normalizeMemberName } from '../src/utils/validation.js';

const monthlyPlan: RenewalPlanInput = {
  id: 'plan-1',
  name: 'Monthly Plan',
  plan_type: 'monthly',
  duration_months: 1,
  duration_days: null,
  price: 1200,
};

function createMockRenewalRepo(opts?: {
  activeEndDate?: string | null;
  openPayment?: OpenPaymentLookupRecord | null;
  failPaymentInsert?: boolean;
}) {
  const insertedMemberships: Array<Record<string, unknown>> = [];
  const deletedMemberships: string[] = [];
  const insertedPayments: Array<Record<string, unknown>> = [];
  const syncedGyms: string[] = [];

  const repo: PublicRenewalRepo = {
    async findLatestActiveMembership() {
      return opts?.activeEndDate ? { id: 'ms-prev', end_date: opts.activeEndDate } : null;
    },
    async insertMembership(payload) {
      insertedMemberships.push(payload);
      return {
        id: 'ms-new',
        plan_name_snapshot: payload.plan_name_snapshot,
        fee_snapshot: payload.fee_snapshot,
        start_date: payload.start_date,
        end_date: payload.end_date,
        status: payload.status,
        is_renewal: true,
      };
    },
    async deleteMembership(membershipId) {
      deletedMemberships.push(membershipId);
    },
    async insertPayment(payload) {
      if (opts?.failPaymentInsert) {
        throw new Error('Payment insert failed');
      }
      insertedPayments.push(payload);
      return {
        id: 'pay-new',
        amount: payload.amount,
        status: payload.status,
        submission_token: 'tok-new-1234567890abcdef',
      };
    },
    async syncGymStatuses(gymId) {
      syncedGyms.push(gymId);
    },
    async findOpenPaymentForMember() {
      return opts?.openPayment ?? null;
    },
  };

  return { repo, insertedMemberships, deletedMemberships, insertedPayments, syncedGyms };
}

describe('QR member matching (phone + case-insensitive name)', () => {
  const candidates: MemberMatchCandidate[] = [
    {
      id: 'm-1',
      member_code: 'GYM-0001',
      full_name: 'Rahul Sharma',
      phone: '+91 98765-43210',
      is_active: true,
      current_status: 'active',
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'm-2',
      member_code: 'GYM-0002',
      full_name: 'Priya Sharma',
      phone: '9876543210',
      is_active: true,
      current_status: 'active',
      created_at: '2026-02-01T00:00:00Z',
    },
  ];

  it('normalizes names and Indian/formatted phone numbers consistently', () => {
    assert.equal(normalizeMemberName('  RAHUL   sharma '), 'rahul sharma');
    assert.equal(canonicalizePhoneForMatch('+91 98765-43210'), '9876543210');
    assert.equal(canonicalizePhoneForMatch('09876543210'), '9876543210');
    assert.equal(canonicalizePhoneForMatch('919876543210'), '9876543210');
  });

  it('matches when both normalized phone and case-insensitive name match (including older +91/0 stored numbers)', () => {
    const match = findMatchingMember(candidates, '  rahul   SHARMA ', '9876543210');
    assert.equal(match?.id, 'm-1');

    const matchOlder0 = findMatchingMember(
      [{ ...candidates[0], phone: '09876543210' }],
      'Rahul Sharma',
      '+91 98765-43210'
    );
    assert.equal(matchOlder0?.id, 'm-1');
  });

  it('does NOT match on phone alone when family member name differs', () => {
    const match = findMatchingMember(candidates, 'Amit Sharma', '9876543210');
    assert.equal(match, null);
  });

  it('does NOT match on name alone when phone differs', () => {
    const match = findMatchingMember(candidates, 'Rahul Sharma', '9999988888');
    assert.equal(match, null);
  });
});

describe('shared renewal and QR duplicate-payment protection', () => {
  it('reuses early-renewal start date logic and creates a pending payment without altering active status', async () => {
    const { repo, insertedMemberships, insertedPayments, syncedGyms } = createMockRenewalRepo({
      activeEndDate: '2026-05-20',
      openPayment: null,
    });

    const result = await handlePublicMemberRenewal(
      repo,
      {
        gymId: 'gym-1',
        member: {
          id: 'm-1',
          member_code: 'GYM-0001',
          full_name: 'Rahul Sharma',
          phone: '9876543210',
          is_active: true,
          current_status: 'active',
        },
        plan: monthlyPlan,
        requestedStartDate: '2026-05-10',
      },
      '2026-05-10'
    );

    assert.equal(result.existingOpenPayment, false);
    assert.equal(result.isEarlyRenewal, true);
    assert.equal(result.startDate, '2026-05-21');
    assert.equal(insertedMemberships.length, 1);
    assert.equal(insertedMemberships[0].status, 'pending_payment');
    assert.equal(insertedMemberships[0].is_renewal, true);
    assert.equal(insertedMemberships[0].previous_membership_id, 'ms-prev');
    assert.equal(insertedPayments.length, 1);
    assert.equal(insertedPayments[0].status, 'pending');
    assert.equal(insertedPayments[0].payment_method, 'upi_qr');
    assert.deepEqual(syncedGyms, ['gym-1']);
  });

  it('returns existing open payment instead of creating a second open payment', async () => {
    const { repo, insertedMemberships, insertedPayments, syncedGyms } = createMockRenewalRepo({
      activeEndDate: '2026-05-20',
      openPayment: {
        id: 'pay-open',
        amount: 1200,
        status: 'pending_verification',
        submission_token: 'existing-token-1234567890',
        membership: {
          id: 'ms-open',
          plan_name_snapshot: 'Monthly Plan',
          fee_snapshot: 1200,
          start_date: '2026-05-21',
          end_date: '2026-06-20',
          status: 'pending_payment',
          is_renewal: true,
        },
      },
    });

    const result = await handlePublicMemberRenewal(
      repo,
      {
        gymId: 'gym-1',
        member: {
          id: 'm-1',
          member_code: 'GYM-0001',
          full_name: 'Rahul Sharma',
          phone: '9876543210',
          is_active: true,
          current_status: 'active',
        },
        plan: monthlyPlan,
        requestedStartDate: '2026-05-10',
      },
      '2026-05-10'
    );

    assert.equal(result.existingOpenPayment, true);
    assert.equal(result.submissionToken, 'existing-token-1234567890');
    assert.equal(insertedMemberships.length, 0);
    assert.equal(insertedPayments.length, 0);
    assert.equal(syncedGyms.length, 0);
  });

  it('rolls back inserted membership if payment insert fails during renewal', async () => {
    const { repo, deletedMemberships } = createMockRenewalRepo({
      failPaymentInsert: true,
    });

    await assert.rejects(
      () =>
        createMemberRenewal(
          repo,
          {
            gymId: 'gym-1',
            memberId: 'm-1',
            plan: monthlyPlan,
            requestedStartDate: '2026-05-10',
            paymentStatus: 'pending',
            paymentMethod: 'upi_qr',
          },
          '2026-05-10'
        ),
      /Payment insert failed/
    );

    assert.deepEqual(deletedMemberships, ['ms-new']);
  });
});
