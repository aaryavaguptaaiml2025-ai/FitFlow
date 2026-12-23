-- =============================================================================
-- FitFlow SaaS
-- Migration 007: Exit Scanning Support (Idempotent / Safe to Run Twice)
--
-- Adds:
--   - public.access_logs.scan_type ('entry' | 'exit', default 'entry')
--   - Index on (gym_id, scan_type, created_at DESC)
--   - Overloaded/updated verify_and_redeem_access_qr(..., p_scan_type)
-- =============================================================================

ALTER TABLE public.access_logs
    ADD COLUMN IF NOT EXISTS scan_type text NOT NULL DEFAULT 'entry';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conname = 'access_logs_scan_type_check'
           AND conrelid = 'public.access_logs'::regclass
    ) THEN
        ALTER TABLE public.access_logs
            ADD CONSTRAINT access_logs_scan_type_check
            CHECK (scan_type IN ('entry', 'exit'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_access_logs_gym_scan_type_created
    ON public.access_logs(gym_id, scan_type, created_at DESC);

-- Replace 3-arg function cleanly by dropping previous signature if desired,
-- or keeping a 4-arg function with DEFAULT 'entry' so both 3-arg and 4-arg callers work.
DROP FUNCTION IF EXISTS public.verify_and_redeem_access_qr(text, uuid, uuid);

CREATE OR REPLACE FUNCTION public.verify_and_redeem_access_qr(
    p_token_hash text,
    p_gym_id     uuid,
    p_device_id  uuid,
    p_scan_type  text DEFAULT 'entry'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today           date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    v_scan_type       text := CASE WHEN lower(trim(COALESCE(p_scan_type, 'entry'))) = 'exit' THEN 'exit' ELSE 'entry' END;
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
    UPDATE public.access_devices
       SET last_seen_at = now()
     WHERE id = p_device_id
       AND gym_id = p_gym_id
       AND status = 'active';

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'unauthorized_device',
            'scan_type', v_scan_type,
            'timestamp', now()
        );
    END IF;

    PERFORM public.sync_membership_statuses(p_gym_id);

    SELECT * INTO v_token
      FROM public.access_qr_tokens
     WHERE token_hash = p_token_hash
     LIMIT 1;

    IF NOT FOUND THEN
        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason, scan_type)
        VALUES (NULL, p_gym_id, p_device_id, 'denied', 'invalid_token', v_scan_type)
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'invalid_token',
            'scan_type', v_scan_type,
            'log_id', v_log_id,
            'timestamp', now()
        );
    END IF;

    IF v_token.gym_id <> p_gym_id THEN
        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason, scan_type)
        VALUES (NULL, p_gym_id, p_device_id, 'denied', 'wrong_gym', v_scan_type)
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', 'wrong_gym',
            'scan_type', v_scan_type,
            'log_id', v_log_id,
            'timestamp', now()
        );
    END IF;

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
        SELECT * INTO v_token
          FROM public.access_qr_tokens
         WHERE id = v_token.id;

        IF v_token.redeemed_at IS NOT NULL THEN
            v_reason := 'already_redeemed';
        ELSE
            v_reason := 'expired_token';
        END IF;

        INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason, scan_type)
        VALUES (v_member.id, p_gym_id, p_device_id, 'denied', v_reason, v_scan_type)
        RETURNING id INTO v_log_id;

        RETURN jsonb_build_object(
            'result', 'denied',
            'reason', v_reason,
            'scan_type', v_scan_type,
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

    -- For EXIT scans, grant exit cleanly as long as member exists & token was valid
    IF v_scan_type = 'exit' THEN
        IF v_member.id IS NULL THEN
            v_reason := 'member_not_found';
        ELSE
            v_result := 'granted';
            v_reason := 'exit_ok';
        END IF;
    ELSIF v_member.id IS NULL THEN
        v_reason := 'member_not_found';
    ELSIF NOT v_member.is_active THEN
        v_reason := 'member_inactive';
    ELSIF v_member.current_status = 'suspended' THEN
        v_reason := 'membership_suspended';
    ELSE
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
                IF v_membership.status IN ('active', 'expiring_soon')
                   AND v_membership.end_date >= v_today
                   AND (v_payment_status = 'paid' OR v_payment_status IS NULL) THEN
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

    INSERT INTO public.access_logs (member_id, gym_id, device_id, result, reason, scan_type)
    VALUES (v_member.id, p_gym_id, p_device_id, v_result, v_reason, v_scan_type)
    RETURNING id INTO v_log_id;

    RETURN jsonb_build_object(
        'result', v_result,
        'reason', v_reason,
        'scan_type', v_scan_type,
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

REVOKE ALL ON FUNCTION public.verify_and_redeem_access_qr(text, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_redeem_access_qr(text, uuid, uuid, text) TO service_role;
