-- =============================================================================
-- FitFlow SaaS
-- Migration 006: Smart QR Access System (Idempotent / Safe to Run Twice)
--
-- Adds:
--   - public.access_qr_tokens  (short-lived, single-use, SHA-256 hashed tokens)
--   - public.access_devices    (authorized gym reception terminal devices)
--   - public.access_logs       (immutable audit trail of every scan attempt)
--   - public.verify_and_redeem_access_qr(...) atomic PostgreSQL RPC
--
-- Security model (consistent with Migration 004):
--   - RLS enabled on all three tables.
--   - Direct access revoked from PUBLIC, anon, and authenticated.
--   - Express API accesses tables exclusively via service_role.
--   - Raw QR tokens and device secrets are NEVER stored in the database;
--     only SHA-256 hex hashes are persisted.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.access_qr_tokens (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash  text NOT NULL UNIQUE,
    member_id   uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    gym_id      uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    expires_at  timestamptz NOT NULL,
    redeemed_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.access_devices (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id             uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    device_name        text NOT NULL CHECK (char_length(trim(device_name)) BETWEEN 2 AND 100),
    device_secret_hash text NOT NULL UNIQUE,
    status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    last_seen_at       timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.access_logs (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id  uuid REFERENCES public.members(id) ON DELETE SET NULL,
    gym_id     uuid NOT NULL REFERENCES public.gyms(id) ON DELETE CASCADE,
    device_id  uuid REFERENCES public.access_devices(id) ON DELETE SET NULL,
    result     text NOT NULL CHECK (result IN ('granted', 'denied')),
    reason     text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 1 AND 80),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_access_qr_tokens_gym_member
    ON public.access_qr_tokens(gym_id, member_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_access_qr_tokens_unredeemed_expiry
    ON public.access_qr_tokens(expires_at)
    WHERE redeemed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_access_devices_gym_status
    ON public.access_devices(gym_id, status);

CREATE INDEX IF NOT EXISTS idx_access_logs_gym_created
    ON public.access_logs(gym_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_access_logs_member_created
    ON public.access_logs(member_id, created_at DESC)
    WHERE member_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_access_logs_gym_result_created
    ON public.access_logs(gym_id, result, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. LOCK DOWN DIRECT ACCESS (RLS + REVOKE)
-- -----------------------------------------------------------------------------

REVOKE ALL ON TABLE
    public.access_qr_tokens,
    public.access_devices,
    public.access_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.access_qr_tokens,
    public.access_devices,
    public.access_logs
TO service_role;

ALTER TABLE public.access_qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 4. ATOMIC QR VERIFICATION & REDEMPTION RPC
-- Prevents concurrent double-redemption (race conditions / replay attacks).
-- Always writes exactly one row into public.access_logs.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verify_and_redeem_access_qr(
    p_token_hash text,
    p_gym_id     uuid,
    p_device_id  uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today           date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    v_token           public.access_qr_tokens%ROWTYPE;
    v_redeemed        public.access_qr_tokens%ROWTYPE;
    v_member          public.members%ROWTYPE;
    v_membership      public.memberships%ROWTYPE;
    v_payment_status  text;
    v_last_access_at  timestamptz;
    v_result          text := 'denied';
    v_reason          text := 'invalid_token';
    v_log_id          uuid;
    v_has_membership  boolean := false;
    v_redeemed_now    boolean := false;
BEGIN
    -- Keep device heartbeat fresh
    UPDATE public.access_devices
       SET last_seen_at = now()
     WHERE id = p_device_id
       AND gym_id = p_gym_id
       AND status = 'active';

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'unauthorized_device',
            'timestamp', now()
        );
    END IF;

    -- Refresh expiry statuses for this gym before evaluating membership validity
    PERFORM public.sync_membership_statuses(p_gym_id);

    -- 1. Lookup token row
    SELECT * INTO v_token
      FROM public.access_qr_tokens
     WHERE token_hash = p_token_hash
     LIMIT 1;

    IF NOT FOUND THEN
        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason)
        VALUES (NULL, p_gym_id, p_device_id, 'denied', 'invalid_token')
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'invalid_token',
            'log_id', v_log_id,
            'timestamp', now()
        );
    END IF;

    -- 2. Bind check: token must belong to the scanning device's gym
    IF v_token.gym_id <> p_gym_id THEN
        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason)
        VALUES (NULL, p_gym_id, p_device_id, 'denied', 'wrong_gym')
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'wrong_gym',
            'log_id', v_log_id,
            'timestamp', now()
        );
    END IF;

    -- 3. Load member record & previous successful access time
    SELECT * INTO v_member
      FROM public.members
     WHERE id = v_token.member_id
       AND gym_id = p_gym_id
     LIMIT 1;

    IF FOUND THEN
        SELECT max(created_at) INTO v_last_access_at
          FROM public.access_logs
         WHERE gym_id = p_gym_id
           AND member_id = v_member.id
           AND result = 'granted';
    END IF;

    -- 4. Atomic single-use redemption: only ONE concurrent request can win this UPDATE
    UPDATE public.access_qr_tokens
       SET redeemed_at = now()
     WHERE id = v_token.id
       AND gym_id = p_gym_id
       AND redeemed_at IS NULL
       AND expires_at > now()
     RETURNING * INTO v_redeemed;

    IF FOUND THEN
        v_redeemed_now := true;
    ELSE
        -- Determine whether the token was already redeemed or simply expired
        SELECT * INTO v_token
          FROM public.access_qr_tokens
         WHERE id = v_token.id;

        IF v_token.redeemed_at IS NOT NULL THEN
            v_reason := 'already_redeemed';
        ELSE
            v_reason := 'expired_token';
        END IF;

        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason)
        VALUES (v_member.id, p_gym_id, p_device_id, 'denied', v_reason)
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', v_reason,
            'log_id', v_log_id,
            'timestamp', now(),
            'last_access_at', v_last_access_at,
            'member', CASE WHEN v_member.id IS NOT NULL THEN jsonb_build_object(
                'id', v_member.id,
                'full_name', v_member.full_name,
                'member_code', v_member.member_code,
                'photo_path', v_member.photo_path,
                'current_status', v_member.current_status
            ) ELSE NULL END
        );
    END IF;

    -- 5. Verify member exists & is active
    IF v_member.id IS NULL THEN
        v_reason := 'member_not_found';
    ELSIF NOT v_member.is_active THEN
        v_reason := 'member_inactive';
    ELSIF v_member.current_status = 'suspended' THEN
        v_reason := 'membership_suspended';
    ELSE
        -- Pick active/expiring_soon membership first, otherwise latest non-cancelled membership
        SELECT * INTO v_membership
          FROM public.memberships
         WHERE gym_id = p_gym_id
           AND member_id = v_member.id
           AND status <> 'cancelled'
         ORDER BY
           CASE
             WHEN status IN ('active', 'expiring_soon') AND end_date >= v_today THEN 0
             WHEN status = 'pending_payment' THEN 1
             WHEN status = 'suspended' THEN 2
             ELSE 3
           END,
           end_date DESC,
           created_at DESC
         LIMIT 1;

        IF FOUND THEN
            v_has_membership := true;

            SELECT status INTO v_payment_status
              FROM public.payments
             WHERE gym_id = p_gym_id
               AND membership_id = v_membership.id
             ORDER BY created_at DESC
             LIMIT 1;

            IF v_membership.status = 'suspended' THEN
                v_reason := 'membership_suspended';
            ELSIF v_membership.status = 'pending_payment'
                  OR v_payment_status IN ('pending', 'pending_verification', 'rejected') THEN
                -- Allow entry if an earlier paid active/expiring_soon membership still covers today
                IF v_membership.status IN ('active', 'expiring_soon')
                   AND v_membership.end_date >= v_today
                   AND v_payment_status = 'paid' THEN
                    v_result := 'granted';
                    v_reason := 'ok';
                ELSIF v_membership.status IN ('active', 'expiring_soon')
                      AND v_membership.end_date >= v_today
                      AND v_payment_status IS NULL THEN
                    -- Imported active membership with zero payment row
                    v_result := 'granted';
                    v_reason := 'ok';
                ELSE
                    v_reason := 'payment_pending';
                END IF;
            ELSIF v_membership.end_date < v_today OR v_membership.status = 'expired' THEN
                v_reason := 'membership_expired';
            ELSIF v_membership.status IN ('active', 'expiring_soon') AND v_membership.end_date >= v_today THEN
                v_result := 'granted';
                v_reason := 'ok';
            ELSE
                v_reason := 'membership_expired';
            END IF;
        ELSE
            v_reason := 'no_membership';
        END IF;
    END IF;

    -- 6. Insert exactly one audit log entry
    INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason)
    VALUES (v_member.id, p_gym_id, p_device_id, v_result, v_reason)
    RETURNING id INTO v_log_id;

    RETURN jsonb_build_object(
        'result', v_result,
        'reason', v_reason,
        'log_id', v_log_id,
        'timestamp', now(),
        'redeemed', v_redeemed_now,
        'last_access_at', v_last_access_at,
        'member', CASE WHEN v_member.id IS NOT NULL THEN jsonb_build_object(
            'id', v_member.id,
            'full_name', v_member.full_name,
            'member_code', v_member.member_code,
            'photo_path', v_member.photo_path,
            'current_status', v_member.current_status
        ) ELSE NULL END,
        'membership', CASE WHEN v_has_membership THEN jsonb_build_object(
            'id', v_membership.id,
            'plan_name', v_membership.plan_name_snapshot,
            'start_date', v_membership.start_date,
            'end_date', v_membership.end_date,
            'status', v_membership.status,
            'payment_status', COALESCE(v_payment_status, 'unknown')
        ) ELSE NULL END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_and_redeem_access_qr(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_redeem_access_qr(text, uuid, uuid) TO service_role;
