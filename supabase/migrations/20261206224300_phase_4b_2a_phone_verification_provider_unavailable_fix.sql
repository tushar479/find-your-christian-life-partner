BEGIN;

CREATE OR REPLACE FUNCTION public.release_phone_verification_check(
  p_user_id uuid,
  p_challenge_id uuid,
  p_claim_id uuid,
  p_failure_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
  v_eligibility_code text;
  v_challenge private.phone_verification_challenges%ROWTYPE;
  v_next_status text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL
     OR p_challenge_id IS NULL
     OR p_claim_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
  END IF;

  IF p_failure_code IS NULL
     OR p_failure_code NOT IN (
       'invalid_code',
       'provider_unavailable',
       'provider_expired'
     ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'invalid_verification_failure_code';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text, 0)
  );

  v_eligibility_code :=
    private.lock_phone_verification_member(p_user_id);

  IF v_eligibility_code IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', v_eligibility_code
    );
  END IF;

  SELECT challenge.*
  INTO v_challenge
  FROM private.phone_verification_challenges AS challenge
  WHERE challenge.id = p_challenge_id
    AND challenge.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_not_found'
    );
  END IF;

  v_now := pg_catalog.clock_timestamp();

  IF v_challenge.expires_at IS NULL OR v_challenge.expires_at <= v_now THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'expired',
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_expired'
    );
  END IF;

  IF v_challenge.status <> 'pending'
     OR v_challenge.verification_claim_id IS DISTINCT FROM p_claim_id
     OR v_challenge.verification_claim_expires_at IS NULL
     OR v_challenge.verification_claim_expires_at <= v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'stale_claim'
    );
  END IF;

  v_next_status := CASE
    WHEN p_failure_code = 'provider_expired' THEN 'expired'
    WHEN p_failure_code = 'invalid_code'
      AND v_challenge.attempt_count >= 5 THEN 'failed'
    ELSE 'pending'
  END;

  UPDATE private.phone_verification_challenges AS challenge
  SET
    status = v_next_status,
    attempt_count = CASE
      WHEN p_failure_code = 'provider_unavailable'
        THEN GREATEST(challenge.attempt_count - 1, 0)
      ELSE challenge.attempt_count
    END,
    last_error_code = p_failure_code,
    verification_claim_id = NULL,
    verification_claim_expires_at = NULL,
    updated_at = v_now
  WHERE challenge.id = p_challenge_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'code', CASE
      WHEN v_next_status = 'failed' THEN 'attempt_limit'
      WHEN v_next_status = 'expired' THEN 'challenge_expired'
      ELSE p_failure_code
    END
  );
END;
$function$;

COMMIT;
