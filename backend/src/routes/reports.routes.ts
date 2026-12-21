import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireOwner } from '../middleware/auth.js';
import { syncGymStatuses } from '../services/expiry.service.js';
import { toCsv } from '../utils/csv.js';
import { getTodayDateString } from '../utils/dates.js';
import { mapPostgresError } from '../utils/errors.js';
import { dateRangeQuerySchema } from '../utils/validation.js';

const router = Router();
router.use(requireOwner);

/**
 * GET /api/reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
router.get('/summary', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    await syncGymStatuses(gymId);

    const { from, to } = dateRangeQuerySchema.parse(req.query);
    const today = getTodayDateString();
    const monthStart = `${today.slice(0, 7)}-01`;

    let paymentsQuery = supabaseAdmin
      .from('payments')
      .select(`
        id, amount, status, payment_method, utr_number, submitted_at, verified_at, rejection_reason, created_at,
        members ( id, member_code, full_name, phone ),
        membership_plans ( name )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (from) paymentsQuery = paymentsQuery.gte('created_at', `${from}T00:00:00.000Z`);
    if (to) paymentsQuery = paymentsQuery.lte('created_at', `${to}T23:59:59.999Z`);

    let membersQuery = supabaseAdmin
      .from('members')
      .select('id, current_status, created_at')
      .eq('gym_id', gymId);

    const [{ data: rangePayments, error: payErr }, { data: allMembers, error: memErr }, { data: allPaid, error: allPaidErr }] =
      await Promise.all([
        paymentsQuery,
        membersQuery,
        supabaseAdmin
          .from('payments')
          .select('amount, verified_at')
          .eq('gym_id', gymId)
          .eq('status', 'paid'),
      ]);

    if (payErr) throw mapPostgresError(payErr);
    if (memErr) throw mapPostgresError(memErr);
    if (allPaidErr) throw mapPostgresError(allPaidErr);

    const payments = rangePayments ?? [];
    const members = allMembers ?? [];

    const totalCollectionsAllTime = (allPaid ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);
    const monthlyCollections = (allPaid ?? [])
      .filter((p) => (p.verified_at || '').slice(0, 10) >= monthStart)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const rangeCollections = payments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const pendingPaymentsAmount = payments
      .filter((p) => p.status === 'pending' || p.status === 'pending_verification')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingPaymentsCount = payments.filter(
      (p) => p.status === 'pending' || p.status === 'pending_verification'
    ).length;

    const newRegistrations = members.filter((m) => {
      const d = m.created_at.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }).length;

    const activeMembers = members.filter((m) => m.current_status === 'active').length;
    const expiringSoonMembers = members.filter((m) => m.current_status === 'expiring_soon').length;
    const expiredMembers = members.filter((m) => m.current_status === 'expired').length;

    // Group paid amounts by month within the selected range (or all paid rows returned)
    const monthlyMap = new Map<string, number>();
    for (const p of payments) {
      if (p.status !== 'paid') continue;
      const monthKey = (p.verified_at || p.created_at).slice(0, 7);
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) ?? 0) + Number(p.amount || 0));
    }

    const monthlyBreakdown = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, total]) => ({
        month,
        label: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }),
        total,
      }));

    res.json({
      summary: {
        total_collections: totalCollectionsAllTime,
        range_collections: rangeCollections,
        monthly_collections: monthlyCollections,
        pending_payments_count: pendingPaymentsCount,
        pending_payments_amount: pendingPaymentsAmount,
        active_members: activeMembers,
        expiring_soon_members: expiringSoonMembers,
        expired_members: expiredMembers,
        new_registrations: newRegistrations,
      },
      monthly_breakdown: monthlyBreakdown,
      payments,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/export/payments.csv?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
router.get('/export/payments.csv', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    const { from, to } = dateRangeQuerySchema.parse(req.query);

    let query = supabaseAdmin
      .from('payments')
      .select(`
        id, amount, status, payment_method, utr_number, submitted_at, verified_at, rejection_reason, created_at,
        members ( member_code, full_name, phone ),
        membership_plans ( name )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (from) query = query.gte('created_at', `${from}T00:00:00.000Z`);
    if (to) query = query.lte('created_at', `${to}T23:59:59.999Z`);

    const { data, error } = await query;
    if (error) throw mapPostgresError(error);

    const rows = (data ?? []).map((p) => {
      const m = Array.isArray(p.members) ? p.members[0] : p.members;
      const pl = Array.isArray(p.membership_plans) ? p.membership_plans[0] : p.membership_plans;
      return {
        date: p.created_at.slice(0, 10),
        member_code: m?.member_code ?? '',
        member_name: m?.full_name ?? '',
        phone: m?.phone ?? '',
        plan: pl?.name ?? '',
        amount: p.amount,
        method: p.payment_method,
        utr_number: p.utr_number ?? '',
        status: p.status,
        verified_at: p.verified_at ? p.verified_at.slice(0, 10) : '',
        rejection_reason: p.rejection_reason ?? '',
      };
    });

    const csv = toCsv(
      ['Date', 'Member ID', 'Member Name', 'Phone', 'Plan', 'Amount', 'Method', 'UTR / Reference', 'Status', 'Verified Date', 'Rejection Reason'],
      rows,
      ['date', 'member_code', 'member_name', 'phone', 'plan', 'amount', 'method', 'utr_number', 'status', 'verified_at', 'rejection_reason']
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gym-payments-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/reports/export/members.csv
 */
router.get('/export/members.csv', async (req, res, next) => {
  try {
    const gymId = req.authUser!.gymId!;
    await syncGymStatuses(gymId);

    const { data, error } = await supabaseAdmin
      .from('members')
      .select(`
        member_code, full_name, phone, email, current_status, is_active, created_at,
        memberships ( plan_name_snapshot, start_date, end_date, status, fee_snapshot )
      `)
      .eq('gym_id', gymId)
      .order('created_at', { ascending: false });

    if (error) throw mapPostgresError(error);

    const rows = (data ?? []).map((m) => {
      const latest = [...(m.memberships ?? [])].sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
      return {
        member_code: m.member_code,
        full_name: m.full_name,
        phone: m.phone,
        email: m.email ?? '',
        status: m.current_status,
        plan: latest?.plan_name_snapshot ?? '',
        fee: latest?.fee_snapshot ?? '',
        start_date: latest?.start_date ?? '',
        end_date: latest?.end_date ?? '',
        joined_on: m.created_at.slice(0, 10),
      };
    });

    const csv = toCsv(
      ['Member ID', 'Full Name', 'Phone', 'Email', 'Status', 'Latest Plan', 'Fee', 'Start Date', 'Expiry Date', 'Joined On'],
      rows,
      ['member_code', 'full_name', 'phone', 'email', 'status', 'plan', 'fee', 'start_date', 'end_date', 'joined_on']
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gym-members-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;
