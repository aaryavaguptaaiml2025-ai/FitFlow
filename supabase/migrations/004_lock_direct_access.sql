-- =============================================================================
-- FitFlow SaaS
-- Migration 004: Lock Direct Database Access from anon and authenticated Roles
--
-- Prevents gym owners or anonymous clients from bypassing the Express API
-- (for example, updating gyms.status or gyms.is_active directly via Supabase
-- PostgREST to circumvent suspension).
--
-- Frontend uses Supabase strictly for Auth; backend Express API accesses all
-- application tables exclusively with the service_role key.
-- =============================================================================

-- 1. Remove the policy that allowed owners to update their own gym row directly
DROP POLICY IF EXISTS gyms_update_own ON public.gyms;

-- 2. Revoke all direct table privileges from anon and authenticated (and PUBLIC)
REVOKE ALL ON TABLE
    public.gyms,
    public.users,
    public.gym_settings,
    public.membership_plans,
    public.members,
    public.memberships,
    public.payments
FROM PUBLIC, anon, authenticated;

-- 3. Ensure service_role retains full access for the Express backend
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.gyms,
    public.users,
    public.gym_settings,
    public.membership_plans,
    public.members,
    public.memberships,
    public.payments
TO service_role;

-- 4. Keep Row Level Security enabled on every table as defense-in-depth
ALTER TABLE public.gyms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
