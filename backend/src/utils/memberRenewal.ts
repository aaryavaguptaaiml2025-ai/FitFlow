import {
  calculateMembershipEndDate,
  computeMembershipStatus,
  getTodayDateString,
  resolveRenewalStartDate,
  type PlanType,
} from './dates.js';
import { canonicalizePhoneForMatch, normalizeMemberName } from './validation.js';

export interface MemberMatchCandidate {
  id: string;
  member_code: string;
  full_name: string;
  phone: string;
  is_active: boolean;
  current_status: string;
  created_at?: string;
}

export interface RenewalPlanInput {
  id: string;
  name: string;
  plan_type: PlanType;
  duration_months: number | null;
  duration_days: number | null;
  price: number;
}

export interface CreateRenewalInput {
  gymId: string;
  memberId: string;
  plan: RenewalPlanInput;
  requestedStartDate: string;
  expiringSoonDays?: number | null;
  paymentStatus: 'pending' | 'paid';
  paymentMethod: 'upi_qr' | 'cash' | 'bank_transfer' | 'other';
  utrNumber?: string | null;
  notes?: string | null;
  verifiedBy?: string | null;
}

export interface RenewalMembershipRecord {
  id: string;
  plan_name_snapshot: string;
  fee_snapshot: number;
  start_date: string;
  end_date: string;
  status: string;
  is_renewal: boolean;
  [key: string]: unknown;
}

export interface RenewalPaymentRecord {
  id: string;
  amount: number;
  status: string;
  submission_token?: string;
  [key: string]: unknown;
}

export interface RenewalRepo {
  findLatestActiveMembership(
    gymId: string,
    memberId: string,
    today: string
  ): Promise<{ id: string; end_date: string } | null>;
  insertMembership(payload: {
    gym_id: string;
    member_id: string;
    plan_id: string;
    plan_name_snapshot: string;
    fee_snapshot: number;
    start_date: string;
    end_date: string;
    status: string;
    is_renewal: true;
    previous_membership_id: string | null;
  }): Promise<RenewalMembershipRecord>;
  deleteMembership(membershipId: string): Promise<void>;
  insertPayment(payload: {
    gym_id: string;
    member_id: string;
    membership_id: string;
    plan_id: string;
    amount: number;
    payment_method: string;
    utr_number: string | null;
    status: 'pending' | 'paid';
    verified_by: string | null;
    verified_at: string | null;
    notes: string | null;
  }): Promise<RenewalPaymentRecord>;
  syncGymStatuses(gymId: string): Promise<void>;
}

export interface OpenPaymentLookupRecord {
  id: string;
  amount: number;
  status: string;
  submission_token: string;
  membership: RenewalMembershipRecord | null;
}

export interface PublicRenewalRepo extends RenewalRepo {
  findOpenPaymentForMember(
    gymId: string,
    memberId: string
  ): Promise<OpenPaymentLookupRecord | null>;
}

/**
 * Matches an existing member in the same gym ONLY when both normalized phone AND
 * case-insensitive normalized name match. Phone alone is never a match.
 */
export function findMatchingMember<T extends MemberMatchCandidate>(
  candidates: T[],
  fullName: string,
  phone: string
): T | null {
  const targetName = normalizeMemberName(fullName);
  const targetPhone = canonicalizePhoneForMatch(phone);

  const matches = candidates.filter(
    (candidate) =>
      normalizeMemberName(candidate.full_name) === targetName &&
      canonicalizePhoneForMatch(candidate.phone) === targetPhone
  );

  if (matches.length === 0) return null;

  matches.sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });

  return matches[0];
}

/**
 * Shared membership renewal + payment creation logic used by both owner renewals
 * and public QR renewals. Preserves active days on early renewals.
 */
export async function createMemberRenewal(
  repo: RenewalRepo,
  input: CreateRenewalInput,
  today = getTodayDateString()
): Promise<{
  membership: RenewalMembershipRecord;
  payment: RenewalPaymentRecord;
  startDate: string;
  endDate: string;
  isEarlyRenewal: boolean;
}> {
  const activeMs = await repo.findLatestActiveMembership(input.gymId, input.memberId, today);

  const { startDate, isEarlyRenewal } = resolveRenewalStartDate(
    input.requestedStartDate,
    activeMs?.end_date,
    today
  );

  const endDate = calculateMembershipEndDate(
    startDate,
    input.plan.plan_type,
    input.plan.duration_months,
    input.plan.duration_days
  );

  const isPaid = input.paymentStatus === 'paid';
  const membershipStatus = isPaid
    ? computeMembershipStatus(endDate, today, input.expiringSoonDays ?? 3)
    : 'pending_payment';

  const membership = await repo.insertMembership({
    gym_id: input.gymId,
    member_id: input.memberId,
    plan_id: input.plan.id,
    plan_name_snapshot: input.plan.name,
    fee_snapshot: input.plan.price,
    start_date: startDate,
    end_date: endDate,
    status: membershipStatus,
    is_renewal: true,
    previous_membership_id: activeMs?.id ?? null,
  });

  let payment: RenewalPaymentRecord;
  try {
    payment = await repo.insertPayment({
      gym_id: input.gymId,
      member_id: input.memberId,
      membership_id: membership.id,
      plan_id: input.plan.id,
      amount: input.plan.price,
      payment_method: input.paymentMethod,
      utr_number: input.utrNumber ?? null,
      status: input.paymentStatus,
      verified_by: isPaid ? (input.verifiedBy ?? null) : null,
      verified_at: isPaid ? new Date().toISOString() : null,
      notes: input.notes ?? null,
    });
  } catch (err) {
    await repo.deleteMembership(membership.id);
    throw err;
  }

  await repo.syncGymStatuses(input.gymId);

  return {
    membership,
    payment,
    startDate,
    endDate,
    isEarlyRenewal,
  };
}

/**
 * Handles a matched existing member on the public QR registration route:
 * reuses any existing open (pending / pending_verification) payment instead of
 * creating a second open payment, or creates a new pending renewal via shared logic.
 */
export async function handlePublicMemberRenewal(
  repo: PublicRenewalRepo,
  params: {
    gymId: string;
    member: MemberMatchCandidate;
    plan: RenewalPlanInput;
    requestedStartDate: string;
    expiringSoonDays?: number | null;
  },
  today = getTodayDateString()
): Promise<
  | {
      existingOpenPayment: true;
      submissionToken: string;
      membership: RenewalMembershipRecord | null;
      payment: { id: string; amount: number; status: string };
      startDate: string;
      isEarlyRenewal: boolean;
    }
  | {
      existingOpenPayment: false;
      submissionToken: string;
      membership: RenewalMembershipRecord;
      payment: RenewalPaymentRecord;
      startDate: string;
      isEarlyRenewal: boolean;
    }
> {
  const openPayment = await repo.findOpenPaymentForMember(params.gymId, params.member.id);
  if (openPayment) {
    return {
      existingOpenPayment: true,
      submissionToken: openPayment.submission_token,
      membership: openPayment.membership,
      payment: {
        id: openPayment.id,
        amount: openPayment.amount,
        status: openPayment.status,
      },
      startDate: openPayment.membership?.start_date ?? params.requestedStartDate,
      isEarlyRenewal: Boolean(openPayment.membership?.is_renewal),
    };
  }

  const created = await createMemberRenewal(
    repo,
    {
      gymId: params.gymId,
      memberId: params.member.id,
      plan: params.plan,
      requestedStartDate: params.requestedStartDate,
      expiringSoonDays: params.expiringSoonDays,
      paymentStatus: 'pending',
      paymentMethod: 'upi_qr',
      utrNumber: null,
      notes: null,
      verifiedBy: null,
    },
    today
  );

  return {
    existingOpenPayment: false,
    submissionToken: created.payment.submission_token ?? '',
    membership: created.membership,
    payment: created.payment,
    startDate: created.startDate,
    isEarlyRenewal: created.isEarlyRenewal,
  };
}
