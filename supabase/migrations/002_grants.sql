-- =============================================================================
-- Migration 002: Explicit Table, Schema & Sequence Grants
-- Required on Supabase projects where default public schema privileges are revoked.
-- Strict RLS policies remain enabled so `authenticated` users only access their own gym.
-- `anon` is intentionally NOT granted direct table access (public flows go via Express API).
-- =============================================================================

GRANT USAGE ON SCHEMA public TO service_role, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.gyms,
    public.users,
    public.gym_settings,
    public.membership_plans,
    public.members,
    public.memberships,
    public.payments
TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Authenticated owners (still strictly isolated by RLS policies on every table)
GRANT SELECT, UPDATE ON TABLE public.gyms TO authenticated;
GRANT SELECT ON TABLE public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.gym_settings,
    public.membership_plans,
    public.members,
    public.memberships,
    public.payments
TO authenticated;

-- Keep atomic RPCs strictly restricted to backend service_role
GRANT EXECUTE ON FUNCTION public.approve_payment_atomic(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_payment_atomic(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_member_code(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.sync_membership_statuses(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.current_user_gym_id() TO authenticated, service_role;
