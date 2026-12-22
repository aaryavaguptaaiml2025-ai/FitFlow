-- =============================================================================
-- FitFlow SaaS
-- Migration 005: Fixes and Features (Idempotent / Safe to Run Twice)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- TASK 1: Preserve member's chosen start_date on payment approval
-- Keeps the member's chosen start_date, clamped no earlier than the IST day
-- the payment was submitted (payments.submitted_at, fallback created_at).
-- Early-renewal branch remains unchanged.
-- -----------------------------------------------------------------------------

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
    v_submitted_day date;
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
        -- Keep the member's chosen start date, but never earlier than the IST day
        -- the payment was submitted (falling back to created_at).
        v_submitted_day := (COALESCE(v_payment.submitted_at, v_payment.created_at) AT TIME ZONE 'Asia/Kolkata')::date;
        v_new_start := GREATEST(v_membership.start_date, v_submitted_day);
        v_new_end := public.calculate_end_date(v_new_start, v_plan.plan_type, v_plan.duration_months, v_plan.duration_days);
    END IF;

    IF v_new_end < v_today THEN
        v_new_ms_status := 'expired';
    ELSIF v_new_end <= (v_today + v_expiring_days) THEN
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

REVOKE ALL ON FUNCTION public.approve_payment_atomic(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_payment_atomic(uuid, uuid, uuid, text) TO service_role;

-- -----------------------------------------------------------------------------
-- TASK 4: Gym logo and optional cover photo + public gym-branding bucket
-- -----------------------------------------------------------------------------

ALTER TABLE public.gym_settings
    ADD COLUMN IF NOT EXISTS logo_url text,
    ADD COLUMN IF NOT EXISTS logo_path text,
    ADD COLUMN IF NOT EXISTS cover_photo_url text,
    ADD COLUMN IF NOT EXISTS cover_photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'gym-branding',
    'gym-branding',
    true,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- TASK 5: Optional member selfie (nullable photo_path + private member-photos bucket)
-- -----------------------------------------------------------------------------

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS photo_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'member-photos',
    'member-photos',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
