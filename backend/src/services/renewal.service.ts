import { supabaseAdmin } from '../config/supabase.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { mapPostgresError } from '../utils/errors.js';
import type { PublicRenewalRepo } from '../utils/memberRenewal.js';

/**
 * Supabase-backed repository adapter for shared owner and public membership renewals.
 * All queries remain strictly scoped to the provided gymId.
 */
export function createSupabaseRenewalRepo(): PublicRenewalRepo {
  return {
    async findLatestActiveMembership(gymId, memberId, today) {
      const { data } = await supabaseAdmin
        .from('memberships')
        .select('id, end_date')
        .eq('gym_id', gymId)
        .eq('member_id', memberId)
        .in('status', ['active', 'expiring_soon'])
        .gte('end_date', today)
        .order('end_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      return data;
    },

    async insertMembership(payload) {
      const { data, error } = await supabaseAdmin
        .from('memberships')
        .insert(payload)
        .select('*')
        .single();

      if (error || !data) throw mapPostgresError(error);
      return data;
    },

    async deleteMembership(membershipId) {
      await supabaseAdmin.from('memberships').delete().eq('id', membershipId);
    },

    async insertPayment(payload) {
      const { data, error } = await supabaseAdmin
        .from('payments')
        .insert(payload)
        .select('*')
        .single();

      if (error || !data) throw mapPostgresError(error);
      return data;
    },

    async syncGymStatuses(gymId) {
      await syncGymStatuses(gymId);
    },

    async findOpenPaymentForMember(gymId, memberId) {
      const { data, error } = await supabaseAdmin
        .from('payments')
        .select(`
          id, amount, status, submission_token,
          memberships ( id, plan_name_snapshot, fee_snapshot, start_date, end_date, status, is_renewal )
        `)
        .eq('gym_id', gymId)
        .eq('member_id', memberId)
        .in('status', ['pending', 'pending_verification'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw mapPostgresError(error);
      if (!data) return null;

      const ms = Array.isArray(data.memberships) ? data.memberships[0] : data.memberships;
      return {
        id: data.id,
        amount: data.amount,
        status: data.status,
        submission_token: data.submission_token,
        membership: ms ?? null,
      };
    },
  };
}
