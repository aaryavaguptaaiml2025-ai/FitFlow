-- =============================================================================
-- Gym Management & Membership Automation System
-- Migration 001: Initial Schema, Indexes, RLS Policies, Storage & Atomic RPCs
-- Run this in Supabase SQL Editor (or via Supabase CLI).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.gyms (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
    slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 2 AND 80),
    owner_email text NOT NULL,
    phone       text,
    address     text,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.users (
    id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    gym_id     uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    full_name  text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
    email      text NOT NULL UNIQUE,
    role       text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gym_settings (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id               uuid NOT NULL UNIQUE REFERENCES public.gyms(id) ON DELETE CASCADE,
    upi_id               text,
    upi_qr_url           text,
    upi_qr_path          text,
    payment_instructions text NOT NULL DEFAULT 'Scan the UPI QR code using any UPI app (GPay, PhonePe, Paytm, BHIM), complete the payment, and enter your 12-digit UTR / reference number below.',
    member_id_prefix     text NOT NULL DEFAULT 'GYM' CHECK (member_id_prefix ~ '^[A-Z0-9]{1,8}$'),
    member_seq           integer NOT NULL DEFAULT 0 CHECK (member_seq >= 0),
    expiring_soon_days   integer NOT NULL DEFAULT 3 CHECK (expiring_soon_days BETWEEN 1 AND 30),
    currency             text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.membership_plans (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id          uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    name            text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
    description     text,
    plan_type       text NOT NULL CHECK (plan_type IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'custom')),
    duration_months integer CHECK (duration_months IS NULL OR duration_months > 0),
    duration_days   integer CHECK (duration_days IS NULL OR duration_days > 0),
    price           numeric(12, 2) NOT NULL CHECK (price >= 0),
    is_active       boolean NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT plan_duration_check CHECK (
        (plan_type = 'custom' AND duration_days IS NOT NULL AND duration_days > 0)
        OR (plan_type <> 'custom' AND duration_months IS NOT NULL AND duration_months > 0)
    )
);

CREATE TABLE IF NOT EXISTS public.members (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id         uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    member_code    text NOT NULL,
    full_name      text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
    phone          text NOT NULL CHECK (char_length(trim(phone)) BETWEEN 7 AND 20),
    email          text,
    notes          text,
    is_active      boolean NOT NULL DEFAULT true,
    current_status text NOT NULL DEFAULT 'pending_payment'
                   CHECK (current_status IN ('active', 'expiring_soon', 'expired', 'pending_payment', 'suspended')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (gym_id, member_code)
);

CREATE TABLE IF NOT EXISTS public.memberships (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id                 uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    member_id              uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    plan_id                uuid NOT NULL REFERENCES public.membership_plans(id) ON DELETE RESTRICT,
    plan_name_snapshot     text NOT NULL,
    fee_snapshot           numeric(12, 2) NOT NULL CHECK (fee_snapshot >= 0),
    start_date             date NOT NULL,
    end_date               date NOT NULL,
    status                 text NOT NULL DEFAULT 'pending_payment'
                           CHECK (status IN ('active', 'expiring_soon', 'expired', 'pending_payment', 'suspended', 'cancelled')),
    is_renewal             boolean NOT NULL DEFAULT false,
    previous_membership_id uuid REFERENCES public.memberships(id) ON DELETE SET NULL,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.payments (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id           uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    member_id        uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    membership_id    uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
    plan_id          uuid NOT NULL REFERENCES public.membership_plans(id) ON DELETE RESTRICT,
    amount           numeric(12, 2) NOT NULL CHECK (amount >= 0),
    payment_method   text NOT NULL DEFAULT 'upi_qr' CHECK (payment_method IN ('upi_qr', 'cash', 'bank_transfer', 'other')),
    utr_number       text,
    screenshot_path  text,
    status           text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'pending_verification', 'paid', 'rejected')),
    submission_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
    submitted_at     timestamptz,
    verified_by      uuid REFERENCES public.users(id) ON DELETE SET NULL,
    verified_at      timestamptz,
    rejection_reason text,
    notes            text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES & CONSTRAINTS
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_users_gym_id ON public.users(gym_id);
CREATE INDEX IF NOT EXISTS idx_plans_gym_active ON public.membership_plans(gym_id, is_active);
CREATE INDEX IF NOT EXISTS idx_members_gym_status ON public.members(gym_id, current_status);
CREATE INDEX IF NOT EXISTS idx_members_gym_phone ON public.members(gym_id, phone);
CREATE INDEX IF NOT EXISTS idx_members_gym_created ON public.members(gym_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memberships_gym_member ON public.memberships(gym_id, member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memberships_gym_status_end ON public.memberships(gym_id, status, end_date);
CREATE INDEX IF NOT EXISTS idx_payments_gym_status ON public.payments(gym_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_gym_verified ON public.payments(gym_id, verified_at DESC) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS idx_payments_member_id ON public.payments(member_id, created_at DESC);

-- Prevent duplicate active or approved UTR numbers within the same gym.
-- Rejected UTRs are excluded so a member can correct and resubmit.
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_active_utr
    ON public.payments (gym_id, lower(trim(utr_number)))
    WHERE utr_number IS NOT NULL
      AND trim(utr_number) <> ''
      AND status IN ('pending_verification', 'paid');

-- -----------------------------------------------------------------------------
-- 3. UPDATED_AT TRIGGER
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl text;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'gyms',
        'gym_settings',
        'membership_plans',
        'members',
        'memberships',
        'payments'
    ])
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. HELPER FUNCTIONS
-- -----------------------------------------------------------------------------

-- Current authenticated user's gym_id (used by RLS policies)
CREATE OR REPLACE FUNCTION public.current_user_gym_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT gym_id FROM public.users WHERE id = auth.uid() LIMIT 1;
$$;

-- Calculate inclusive end date from start_date and plan parameters
CREATE OR REPLACE FUNCTION public.calculate_end_date(
    p_start_date date,
    p_plan_type text,
    p_duration_months integer,
    p_duration_days integer
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    IF p_plan_type = 'custom' THEN
        RETURN p_start_date + GREATEST(COALESCE(p_duration_days, 1) - 1, 0);
    END IF;
    RETURN (p_start_date + make_interval(months => COALESCE(p_duration_months, 1)))::date - 1;
END;
$$;

-- Atomically allocate next unique member code for a gym
CREATE OR REPLACE FUNCTION public.generate_member_code(p_gym_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prefix text;
    v_seq integer;
BEGIN
    UPDATE public.gym_settings
       SET member_seq = member_seq + 1
     WHERE gym_id = p_gym_id
     RETURNING member_id_prefix, member_seq INTO v_prefix, v_seq;

    IF v_seq IS NULL THEN
        INSERT INTO public.gym_settings (gym_id, member_seq)
        VALUES (p_gym_id, 1)
        ON CONFLICT (gym_id) DO UPDATE SET member_seq = public.gym_settings.member_seq + 1
        RETURNING member_id_prefix, member_seq INTO v_prefix, v_seq;
    END IF;

    RETURN v_prefix || '-' || lpad(v_seq::text, 4, '0');
END;
$$;

-- Synchronize membership and member statuses based on current date
CREATE OR REPLACE FUNCTION public.sync_membership_statuses(p_gym_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
    -- 1. Expire active/expiring_soon memberships past their end_date
    UPDATE public.memberships m
       SET status = 'expired'
     WHERE (p_gym_id IS NULL OR m.gym_id = p_gym_id)
       AND m.status IN ('active', 'expiring_soon')
       AND m.end_date < v_today;

    -- 2. Mark active memberships expiring within gym's expiring_soon_days (default 3)
    UPDATE public.memberships m
       SET status = 'expiring_soon'
      FROM public.gym_settings gs
     WHERE gs.gym_id = m.gym_id
       AND (p_gym_id IS NULL OR m.gym_id = p_gym_id)
       AND m.status = 'active'
       AND m.end_date >= v_today
       AND m.end_date <= (v_today + COALESCE(gs.expiring_soon_days, 3));

    -- 3. Promote expiring_soon back to active if extended beyond threshold
    UPDATE public.memberships m
       SET status = 'active'
      FROM public.gym_settings gs
     WHERE gs.gym_id = m.gym_id
       AND (p_gym_id IS NULL OR m.gym_id = p_gym_id)
       AND m.status = 'expiring_soon'
       AND m.end_date > (v_today + COALESCE(gs.expiring_soon_days, 3));

    -- 4. Recompute each member's current_status from their memberships
    UPDATE public.members mem
       SET current_status = CASE
           WHEN mem.is_active = false THEN 'suspended'
           WHEN EXISTS (
               SELECT 1 FROM public.memberships ms
                WHERE ms.member_id = mem.id
                  AND ms.status = 'active'
                  AND ms.start_date <= v_today
                  AND ms.end_date >= v_today
           ) THEN 'active'
           WHEN EXISTS (
               SELECT 1 FROM public.memberships ms
                WHERE ms.member_id = mem.id
                  AND ms.status = 'expiring_soon'
                  AND ms.end_date >= v_today
           ) THEN 'expiring_soon'
           WHEN EXISTS (
               SELECT 1 FROM public.memberships ms
                WHERE ms.member_id = mem.id
                  AND ms.status = 'active'
                  AND ms.start_date > v_today
           ) THEN 'active'
           WHEN EXISTS (
               SELECT 1 FROM public.memberships ms
                WHERE ms.member_id = mem.id
                  AND ms.status = 'pending_payment'
           ) THEN 'pending_payment'
           WHEN EXISTS (
               SELECT 1 FROM public.memberships ms
                WHERE ms.member_id = mem.id
                  AND ms.status = 'expired'
           ) THEN 'expired'
           ELSE 'pending_payment'
       END
     WHERE (p_gym_id IS NULL OR mem.gym_id = p_gym_id);
END;
$$;

-- Atomically approve a payment (owner-only, prevents double approval & preserves early renewal days)
CREATE OR REPLACE FUNCTION public.approve_payment_atomic(
    p_payment_id uuid,
    p_gym_id uuid,
    p_verified_by uuid,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    v_payment public.payments%ROWTYPE;
    v_membership public.memberships%ROWTYPE;
    v_plan public.membership_plans%ROWTYPE;
    v_prev_end date;
    v_prev_id uuid;
    v_new_start date;
    v_new_end date;
    v_expiring_days integer := 3;
    v_new_ms_status text;
BEGIN
    -- Lock payment row to prevent concurrent double approvals
    SELECT * INTO v_payment
      FROM public.payments
     WHERE id = p_payment_id
       AND gym_id = p_gym_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_payment.status = 'paid' THEN
        RAISE EXCEPTION 'Payment is already approved' USING ERRCODE = '23505';
    END IF;

    IF v_payment.status = 'rejected' THEN
        RAISE EXCEPTION 'Rejected payments must be resubmitted before approval' USING ERRCODE = '22023';
    END IF;

    -- Prevent duplicate UTR already approved in this gym
    IF v_payment.utr_number IS NOT NULL AND trim(v_payment.utr_number) <> '' THEN
        IF EXISTS (
            SELECT 1 FROM public.payments
             WHERE gym_id = p_gym_id
               AND id <> p_payment_id
               AND lower(trim(utr_number)) = lower(trim(v_payment.utr_number))
               AND status = 'paid'
        ) THEN
            RAISE EXCEPTION 'A paid transaction with this UTR/reference number already exists' USING ERRCODE = '23505';
        END IF;
    END IF;

    -- Lock target membership
    SELECT * INTO v_membership
      FROM public.memberships
     WHERE id = v_payment.membership_id
       AND gym_id = p_gym_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Associated membership not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_plan
      FROM public.membership_plans
     WHERE id = v_payment.plan_id
       AND gym_id = p_gym_id;

    SELECT COALESCE(expiring_soon_days, 3) INTO v_expiring_days
      FROM public.gym_settings
     WHERE gym_id = p_gym_id;

    -- Check for any currently active/expiring_soon paid membership on this member (excluding this pending one)
    -- so early renewals never shorten existing coverage!
    SELECT id, end_date INTO v_prev_id, v_prev_end
      FROM public.memberships
     WHERE gym_id = p_gym_id
       AND member_id = v_payment.member_id
       AND id <> v_membership.id
       AND status IN ('active', 'expiring_soon')
       AND end_date >= v_today
     ORDER BY end_date DESC
     LIMIT 1;

    IF v_prev_end IS NOT NULL THEN
        v_new_start := v_prev_end + 1;
        v_new_end := public.calculate_end_date(v_new_start, v_plan.plan_type, v_plan.duration_months, v_plan.duration_days);
    ELSE
        -- Keep requested start_date if it is still valid (or today/future); recalculate end_date cleanly
        v_new_start := GREATEST(v_membership.start_date, v_today);
        v_new_end := public.calculate_end_date(v_new_start, v_plan.plan_type, v_plan.duration_months, v_plan.duration_days);
    END IF;

    IF v_new_end <= (v_today + v_expiring_days) AND v_new_end >= v_today THEN
        v_new_ms_status := 'expiring_soon';
    ELSE
        v_new_ms_status := 'active';
    END IF;

    -- Update payment as Paid
    UPDATE public.payments
       SET status = 'paid',
           verified_by = p_verified_by,
           verified_at = now(),
           rejection_reason = NULL,
           notes = COALESCE(NULLIF(trim(p_notes), ''), notes)
     WHERE id = p_payment_id;

    -- Activate/renew membership
    UPDATE public.memberships
       SET start_date = v_new_start,
           end_date = v_new_end,
           status = v_new_ms_status,
           is_renewal = (v_prev_id IS NOT NULL OR is_renewal),
           previous_membership_id = COALESCE(previous_membership_id, v_prev_id)
     WHERE id = v_membership.id;

    -- Re-activate member if they were pending/expired and sync statuses
    UPDATE public.members
       SET is_active = true
     WHERE id = v_payment.member_id
       AND is_active = true;

    PERFORM public.sync_membership_statuses(p_gym_id);

    RETURN jsonb_build_object(
        'payment_id', p_payment_id,
        'membership_id', v_membership.id,
        'start_date', v_new_start,
        'end_date', v_new_end,
        'membership_status', v_new_ms_status,
        'payment_status', 'paid'
    );
END;
$$;

-- Atomically reject a payment (keeps membership unpaid, stores reason, allows resubmission)
CREATE OR REPLACE FUNCTION public.reject_payment_atomic(
    p_payment_id uuid,
    p_gym_id uuid,
    p_verified_by uuid,
    p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_payment public.payments%ROWTYPE;
BEGIN
    IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
        RAISE EXCEPTION 'Rejection reason is required (at least 3 characters)' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_payment
      FROM public.payments
     WHERE id = p_payment_id
       AND gym_id = p_gym_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_payment.status = 'paid' THEN
        RAISE EXCEPTION 'Cannot reject an already approved payment' USING ERRCODE = '22023';
    END IF;

    UPDATE public.payments
       SET status = 'rejected',
           verified_by = p_verified_by,
           verified_at = now(),
           rejection_reason = trim(p_reason)
     WHERE id = p_payment_id;

    PERFORM public.sync_membership_statuses(p_gym_id);

    RETURN jsonb_build_object(
        'payment_id', p_payment_id,
        'payment_status', 'rejected',
        'rejection_reason', trim(p_reason)
    );
END;
$$;

-- Lock down RPC execution to service_role (backend Express verifies owner JWT & gym_id)
REVOKE ALL ON FUNCTION public.approve_payment_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_payment_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_member_code(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_membership_statuses(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.approve_payment_atomic(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_payment_atomic(uuid, uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_member_code(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.sync_membership_statuses(uuid) TO service_role;

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (Strict gym-level isolation)
-- -----------------------------------------------------------------------------

ALTER TABLE public.gyms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- gyms
DROP POLICY IF EXISTS gyms_select_own ON public.gyms;
CREATE POLICY gyms_select_own ON public.gyms
    FOR SELECT USING (id = public.current_user_gym_id());

DROP POLICY IF EXISTS gyms_update_own ON public.gyms;
CREATE POLICY gyms_update_own ON public.gyms
    FOR UPDATE USING (id = public.current_user_gym_id())
    WITH CHECK (id = public.current_user_gym_id());

-- users
DROP POLICY IF EXISTS users_select_own_gym ON public.users;
CREATE POLICY users_select_own_gym ON public.users
    FOR SELECT USING (gym_id = public.current_user_gym_id());

-- gym_settings
DROP POLICY IF EXISTS settings_manage_own ON public.gym_settings;
CREATE POLICY settings_manage_own ON public.gym_settings
    FOR ALL USING (gym_id = public.current_user_gym_id())
    WITH CHECK (gym_id = public.current_user_gym_id());

-- membership_plans
DROP POLICY IF EXISTS plans_manage_own ON public.membership_plans;
CREATE POLICY plans_manage_own ON public.membership_plans
    FOR ALL USING (gym_id = public.current_user_gym_id())
    WITH CHECK (gym_id = public.current_user_gym_id());

-- members
DROP POLICY IF EXISTS members_manage_own ON public.members;
CREATE POLICY members_manage_own ON public.members
    FOR ALL USING (gym_id = public.current_user_gym_id())
    WITH CHECK (gym_id = public.current_user_gym_id());

-- memberships
DROP POLICY IF EXISTS memberships_manage_own ON public.memberships;
CREATE POLICY memberships_manage_own ON public.memberships
    FOR ALL USING (gym_id = public.current_user_gym_id())
    WITH CHECK (gym_id = public.current_user_gym_id());

-- payments
DROP POLICY IF EXISTS payments_manage_own ON public.payments;
CREATE POLICY payments_manage_own ON public.payments
    FOR ALL USING (gym_id = public.current_user_gym_id())
    WITH CHECK (gym_id = public.current_user_gym_id());

-- -----------------------------------------------------------------------------
-- 6. STORAGE BUCKETS
-- -----------------------------------------------------------------------------
-- gym-qr-codes: public read so members can scan QR on registration page.
-- payment-proofs: private! Only backend generates signed URLs for the owning gym.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('gym-qr-codes', 'gym-qr-codes', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp']),
    ('payment-proofs', 'payment-proofs', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. EXPLICIT ROLE GRANTS (Hardened Supabase defaults compatibility)
-- -----------------------------------------------------------------------------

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

GRANT SELECT, UPDATE ON TABLE public.gyms TO authenticated;
GRANT SELECT ON TABLE public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.gym_settings,
    public.membership_plans,
    public.members,
    public.memberships,
    public.payments
TO authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_gym_id() TO authenticated, service_role;
