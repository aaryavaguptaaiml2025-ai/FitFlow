-- =============================================================================
-- FitFlow SaaS
-- Migration 003: Private Registration Access Codes, Super Admin & Gym Activation
-- Run this in Supabase SQL Editor (idempotent where possible).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. UPDATE GYMS FOR APPROVAL / PAYMENT ACTIVATION WORKFLOW
-- -----------------------------------------------------------------------------

ALTER TABLE public.gyms
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('pending_approval', 'pending_payment', 'active', 'suspended')),
    ADD COLUMN IF NOT EXISTS activated_at timestamptz,
    ADD COLUMN IF NOT EXISTS activated_by uuid,
    ADD COLUMN IF NOT EXISTS suspended_reason text;

-- Backfill existing active/inactive gyms cleanly
UPDATE public.gyms
   SET status = CASE WHEN is_active THEN 'active' ELSE 'suspended' END
 WHERE status IS NULL;

-- -----------------------------------------------------------------------------
-- 2. UPDATE USERS TO SUPPORT PLATFORM SUPER ADMIN (gym_id NULLABLE)
-- -----------------------------------------------------------------------------

ALTER TABLE public.users
    ALTER COLUMN gym_id DROP NOT NULL;

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
    ADD CONSTRAINT users_role_check CHECK (role IN ('owner', 'super_admin'));

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS users_role_gym_consistency;

ALTER TABLE public.users
    ADD CONSTRAINT users_role_gym_consistency CHECK (
        (role = 'owner' AND gym_id IS NOT NULL)
        OR (role = 'super_admin' AND gym_id IS NULL)
    );

-- Add FK from gyms.activated_by -> users.id now that users exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'gyms_activated_by_fkey'
    ) THEN
        ALTER TABLE public.gyms
            ADD CONSTRAINT gyms_activated_by_fkey
            FOREIGN KEY (activated_by) REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. ACCESS CODES TABLE (STORES HASH ONLY, NEVER PLAINTEXT)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.access_codes (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash           text NOT NULL UNIQUE,
    status              text NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'used', 'revoked')),
    expires_in_hours    integer NOT NULL CHECK (expires_in_hours IN (24, 72, 168)),
    note                text,
    created_by          uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    created_at          timestamptz NOT NULL DEFAULT now(),
    expires_at          timestamptz NOT NULL,
    redeemed_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    redeemed_by_gym_id  uuid REFERENCES public.gyms(id) ON DELETE SET NULL,
    redeemed_at         timestamptz,
    revoked_by          uuid REFERENCES public.users(id) ON DELETE SET NULL,
    revoked_at          timestamptz
);

CREATE INDEX IF NOT EXISTS idx_access_codes_status_expires
    ON public.access_codes (status, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_access_codes_created_at
    ON public.access_codes (created_at DESC);

-- Strictly lock down access_codes: no anon or authenticated direct access!
ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.access_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.access_codes TO service_role;

-- -----------------------------------------------------------------------------
-- 4. ATOMIC VALIDATION & REDEMPTION RPCs
-- -----------------------------------------------------------------------------

-- Non-mutating validation check (never leaks code_hash or admin details)
CREATE OR REPLACE FUNCTION public.validate_access_code_status(p_code_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_code public.access_codes%ROWTYPE;
BEGIN
    SELECT * INTO v_code
      FROM public.access_codes
     WHERE code_hash = p_code_hash
     LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', false,
            'reason', 'invalid',
            'message', 'Invalid registration access code.'
        );
    END IF;

    IF v_code.status = 'used' THEN
        RETURN jsonb_build_object(
            'valid', false,
            'reason', 'used',
            'message', 'This access code has already been used.'
        );
    END IF;

    IF v_code.status = 'revoked' THEN
        RETURN jsonb_build_object(
            'valid', false,
            'reason', 'revoked',
            'message', 'This access code has been revoked by the administrator.'
        );
    END IF;

    IF v_code.expires_at <= now() THEN
        RETURN jsonb_build_object(
            'valid', false,
            'reason', 'expired',
            'message', 'This access code has expired.'
        );
    END IF;

    RETURN jsonb_build_object(
        'valid', true,
        'reason', 'ok',
        'expires_at', v_code.expires_at
    );
END;
$$;

-- Single atomic transaction: locks code row (FOR UPDATE), verifies unused & unexpired,
-- creates gym (pending_approval, is_active = false), owner user, gym_settings,
-- and marks the code as used. Any error rolls back the entire transaction cleanly.
CREATE OR REPLACE FUNCTION public.redeem_code_and_create_gym_atomic(
    p_code_hash  text,
    p_user_id    uuid,
    p_full_name  text,
    p_email      text,
    p_gym_name   text,
    p_gym_slug   text,
    p_phone      text DEFAULT NULL,
    p_address    text DEFAULT NULL,
    p_id_prefix  text DEFAULT 'GYM'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_code public.access_codes%ROWTYPE;
    v_gym  public.gyms%ROWTYPE;
BEGIN
    -- Lock access_codes row to prevent concurrent double redemption
    SELECT * INTO v_code
      FROM public.access_codes
     WHERE code_hash = p_code_hash
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid registration access code.' USING ERRCODE = '22023';
    END IF;

    IF v_code.status = 'used' THEN
        RAISE EXCEPTION 'This access code has already been used.' USING ERRCODE = '23505';
    END IF;

    IF v_code.status = 'revoked' THEN
        RAISE EXCEPTION 'This access code has been revoked by the administrator.' USING ERRCODE = '22023';
    END IF;

    IF v_code.expires_at <= now() THEN
        RAISE EXCEPTION 'This access code has expired.' USING ERRCODE = '22023';
    END IF;

    -- Create gym in pending_approval state (is_active = false until Super Admin activates)
    INSERT INTO public.gyms (
        name,
        slug,
        owner_email,
        phone,
        address,
        is_active,
        status
    )
    VALUES (
        trim(p_gym_name),
        lower(trim(p_gym_slug)),
        lower(trim(p_email)),
        NULLIF(trim(COALESCE(p_phone, '')), ''),
        NULLIF(trim(COALESCE(p_address, '')), ''),
        false,
        'pending_approval'
    )
    RETURNING * INTO v_gym;

    -- Always enforce role = 'owner'
    INSERT INTO public.users (
        id,
        gym_id,
        full_name,
        email,
        role
    )
    VALUES (
        p_user_id,
        v_gym.id,
        trim(p_full_name),
        lower(trim(p_email)),
        'owner'
    );

    INSERT INTO public.gym_settings (
        gym_id,
        member_id_prefix
    )
    VALUES (
        v_gym.id,
        p_id_prefix
    );

    UPDATE public.access_codes
       SET status = 'used',
           redeemed_by_user_id = p_user_id,
           redeemed_by_gym_id = v_gym.id,
           redeemed_at = now()
     WHERE id = v_code.id;

    RETURN jsonb_build_object(
        'gym_id', v_gym.id,
        'name', v_gym.name,
        'slug', v_gym.slug,
        'status', v_gym.status,
        'is_active', v_gym.is_active
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_access_code_status(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_code_and_create_gym_atomic(text, uuid, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.validate_access_code_status(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_code_and_create_gym_atomic(text, uuid, text, text, text, text, text, text, text) TO service_role;
