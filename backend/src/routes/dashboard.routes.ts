import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { mapPostgresError } from '../utils/errors.js';
import { addMonths, formatISODate, getTodayDateString } from '../utils/dates.js';

const router = Router();
router.use(requireOwner);

/**
 * GET /api/dashboard/overview
 * Real-time database-backed statistics, expiring soon members, pending queue count,
 * and 6-month collections chart data.
 */
router.get('/overview', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    await syncGymStatuses(gymId);

    const today = getTodayDateString();
    const monthStart = `${today.slice(0, 7)}-01`;
    const sixMonthsAgo = `${addMonths(monthStart, -5).slice(0, 7)}-01`;

    const [
      { data: members, error: memErr },
      { data: paidPayments, error: paidErr },
      { data: pendingPayments, error: pendErr },
      { data: expiringMemberships, error: expErr },
      { data: recentPayments, error: recErr },
    ] = await Promise.all([
      supabaseAdmin
        .from('members')
        .select('id, current_status, is_active, created_at')
        .eq('gym_id', gymId),
      supabaseAdmin
        .from('payments')
        .select('amount, verified_at')
        .eq('gym_id', gymId)
        .eq('status', 'paid'),
      supabaseAdmin
        .from('payments')
        .select('id, status, amount')
        .eq('gym_id', gymId)
        .in('status', ['pending', 'pending_verification']),
      supabaseAdmin
        .from('memberships')
        .select(`
          id, end_date, status, plan_name_snapshot,
          members ( id, member_code, full_name, phone )
        `)
        .eq('gym_id', gymId)
        .eq('status', 'expiring_soon')
        .order('end_date', { ascending: true })
        .limit(8),
      supabaseAdmin
        .from('payments')
        .select(`
          id, amount, status, payment_method, utr_number, created_at, submitted_at, verified_at,
          members ( id, member_code, full_name ),
          membership_plans ( name )
        `)
        .eq('gym_id', gymId)
        .order('created_at', { ascending: false })
        .limit(6),
    ]);

    if (memErr) throw mapPostgresError(memErr);
    if (paidErr) throw mapPostgresError(paidErr);
    if (pendErr) throw mapPostgresError(pendErr);
    if (expErr) throw mapPostgresError(expErr);
    if (recErr) throw mapPostgresError(recErr);

    const allMembers = members ?? [];
    const totalMembers = allMembers.length;
    const activeMembers = allMembers.filter((m) => m.current_status === 'active').length;
    const expiringSoonCount = allMembers.filter((m) => m.current_status === 'expiring_soon').length;
    const expiredMembers = allMembers.filter((m) => m.current_status === 'expired').length;
    const pendingPaymentMembers = allMembers.filter((m) => m.current_status === 'pending_payment').length;
    const suspendedMembers = allMembers.filter((m) => m.current_status === 'suspended').length;
    const newThisMonth = allMembers.filter((m) => m.created_at.slice(0, 10) >= monthStart).length;

    const allPaid = paidPayments ?? [];
    const totalCollected = allPaid.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const monthlyCollected = allPaid
      .filter((p) => (p.verified_at || '').slice(0, 10) >= monthStart)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const allPending = pendingPayments ?? [];
    const pendingVerificationCount = allPending.filter((p) => p.status === 'pending_verification').length;
    const pendingPaymentsCount = allPending.length;
    const pendingPaymentsAmount = allPending.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    // Build 6-month collection buckets
    const monthLabels: Array<{ key: string; label: string; collected: number }> = [];
    for (let i = 0; i < 6; i++) {
      const mDate = addMonths(sixMonthsAgo, i);
      const key = mDate.slice(0, 7);
      const label = new Date(`${mDate}T00:00:00Z`).toLocaleDateString('en-IN', {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      });
      monthLabels.push({ key, label, collected: 0 });
    }
    const bucketMap = new Map(monthLabels.map((b) => [b.key, b]));
    for (const p of allPaid) {
      const k = (p.verified_at || '').slice(0, 7);
      const bucket = bucketMap.get(k);
      if (bucket) {
        bucket.collected += Number(p.amount || 0);
      }
    }

    const statusDistribution = [
      { name: 'Active', value: activeMembers, color: '#16a34a' },
      { name: 'Expiring Soon', value: expiringSoonCount, color: '#d97706' },
      { name: 'Expired', value: expiredMembers, color: '#dc2626' },
      { name: 'Pending Payment', value: pendingPaymentMembers, color: '#2563eb' },
      { name: 'Suspended', value: suspendedMembers, color: '#64748b' },
    ].filter((s) => s.value > 0);

    res.json({
      stats: {
        total_members: totalMembers,
        active_members: activeMembers,
        expiring_soon: expiringSoonCount,
        expired_members: expiredMembers,
        pending_payment_members: pendingPaymentMembers,
        suspended_members: suspendedMembers,
        new_this_month: newThisMonth,
        pending_payments: pendingPaymentsCount,
        pending_verification: pendingVerificationCount,
        pending_amount: pendingPaymentsAmount,
        total_collected: totalCollected,
        monthly_collected: monthlyCollected,
      },
      monthly_chart: monthLabels,
      status_distribution: statusDistribution,
      expiring_soon_list: expiringMemberships ?? [],
      recent_payments: recentPayments ?? [],
      as_of_date: formatISODate(new Date(`${today}T00:00:00Z`)),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
