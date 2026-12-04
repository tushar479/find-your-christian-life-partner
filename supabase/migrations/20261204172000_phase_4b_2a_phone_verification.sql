BEGIN;

ALTER TABLE private.phone_verification_challenges
  ADD COLUMN verification_claim_id uuid,
  ADD COLUMN verification_claim_expires_at timestamptz,
  ADD COLUMN verification_check_count integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT phone_verification_challenge_claim_pair_valid
    CHECK (
      (verification_claim_id IS NULL)
      = (verification_claim_expires_at IS NULL)
    ),
  ADD CONSTRAINT phone_verification_challenge_claim_status_valid
    CHECK (
      status IN ('pending', 'verified')
      OR verification_claim_id IS NULL
    ),
  ADD CONSTRAINT phone_verification_challenges_id_user_id_unique
    UNIQUE (id, user_id),
  ADD CONSTRAINT phone_verification_challenges_check_count_valid
    CHECK (verification_check_count >= 0);

CREATE INDEX phone_verification_challenges_phone_idx
  ON private.phone_verification_challenges (phone_e164, id);

CREATE TABLE private.phone_verification_send_events (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  challenge_id uuid NOT NULL,
  user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE CASCADE,
  reserved_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT phone_verification_send_event_challenge_owner_fk
    FOREIGN KEY (challenge_id, user_id)
    REFERENCES private.phone_verification_challenges(id, user_id)
    ON DELETE CASCADE
);

ALTER TABLE private.phone_verification_send_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.phone_verification_send_events
  FROM PUBLIC, anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE private.phone_verification_send_events
  TO service_role;

CREATE INDEX phone_verification_send_events_reserved_at_idx
  ON private.phone_verification_send_events (reserved_at);

CREATE INDEX phone_verification_send_events_user_reserved_at_idx
  ON private.phone_verification_send_events (user_id, reserved_at);

CREATE INDEX phone_verification_send_events_challenge_reserved_at_idx
  ON private.phone_verification_send_events (challenge_id, reserved_at);

COMMENT ON TABLE private.phone_verification_send_events IS
  'Private rolling send-rate ledger. The challenge reference supplies the phone binding; no phone value, OTP, provider credential, or provider response is duplicated here.';

COMMENT ON COLUMN private.phone_verification_challenges.verification_claim_id IS
  'Opaque server-side claim token used to serialize verification checks and reject stale completion attempts.';

COMMENT ON COLUMN private.phone_verification_challenges.verification_claim_expires_at IS
  'Expiry of the current verification-check claim.';

COMMENT ON COLUMN private.phone_verification_challenges.verification_check_count IS
  'Total provider verification checks claimed for this challenge, including checks whose provider result is unavailable; capped at five to prevent unbounded retries.';

CREATE FUNCTION private.clear_phone_verification_claim()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IN ('expired', 'invalidated', 'failed') THEN
    NEW.verification_claim_id := NULL;
    NEW.verification_claim_expires_at := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.clear_phone_verification_claim()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER phone_verification_challenges_clear_claim
BEFORE UPDATE OF status ON private.phone_verification_challenges
FOR EACH ROW
EXECUTE FUNCTION private.clear_phone_verification_claim();

CREATE FUNCTION private.lock_phone_verification_member(
  p_user_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_email_confirmed_at timestamptz;
  v_role public.user_role;
  v_account_status public.account_status;
  v_profile_status public.profile_status;
BEGIN
  SELECT auth_user.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users AS auth_user
  WHERE auth_user.id = p_user_id
  FOR KEY SHARE;

  IF NOT FOUND OR v_email_confirmed_at IS NULL THEN
    RETURN 'email_unconfirmed';
  END IF;

  SELECT account.role, account.account_status
  INTO v_role, v_account_status
  FROM public.users AS account
  WHERE account.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_role <> 'member'::public.user_role
     OR v_account_status NOT IN (
       'pending'::public.account_status,
       'active'::public.account_status
     ) THEN
    RETURN 'account_not_eligible';
  END IF;

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_profile_status NOT IN (
       'draft'::public.profile_status,
       'incomplete'::public.profile_status,
       'changes_required'::public.profile_status,
       'payment_pending'::public.profile_status,
       'approved'::public.profile_status
     ) THEN
    RETURN 'profile_not_eligible';
  END IF;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION private.lock_phone_verification_member(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

DROP FUNCTION public.record_phone_verification(uuid, text);

CREATE FUNCTION public.reserve_phone_verification(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
  v_eligibility_code text;
  v_phone_e164 text;
  v_verified_phone_e164 text;
  v_phone_verified_at timestamptz;
  v_account_send_count bigint;
  v_phone_send_count bigint;
  v_last_phone_send_at timestamptz;
  v_challenge private.phone_verification_challenges%ROWTYPE;
  v_challenge_id uuid;
  v_send_count integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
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

  SELECT
    contact.phone_e164,
    contact.verified_phone_e164,
    contact.phone_verified_at
  INTO
    v_phone_e164,
    v_verified_phone_e164,
    v_phone_verified_at
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_phone_e164 IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_not_available'
    );
  END IF;

  IF v_phone_e164 !~ '^\+[1-9][0-9]{1,14}$' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_not_valid'
    );
  END IF;

  IF v_verified_phone_e164 = v_phone_e164
     AND v_phone_verified_at IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_already_verified'
    );
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'phone-verification:' || v_phone_e164,
      1
    )
  );

  v_now := pg_catalog.clock_timestamp();

  DELETE FROM private.phone_verification_send_events AS event
  WHERE event.reserved_at <= v_now - INTERVAL '15 minutes';

  SELECT pg_catalog.count(*)
  INTO v_account_send_count
  FROM private.phone_verification_send_events AS event
  WHERE event.user_id = p_user_id
    AND event.reserved_at > v_now - INTERVAL '15 minutes';

  IF v_account_send_count >= 5 THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'account_send_limit'
    );
  END IF;

  SELECT
    pg_catalog.count(*),
    pg_catalog.max(event.reserved_at)
  INTO v_phone_send_count, v_last_phone_send_at
  FROM private.phone_verification_send_events AS event
  JOIN private.phone_verification_challenges AS challenge
    ON challenge.id = event.challenge_id
  WHERE challenge.phone_e164 = v_phone_e164
    AND event.reserved_at > v_now - INTERVAL '15 minutes';

  IF v_phone_send_count >= 5 THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_send_limit'
    );
  END IF;

  IF v_last_phone_send_at IS NOT NULL
     AND v_last_phone_send_at > v_now - INTERVAL '60 seconds' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'resend_cooldown',
      'retry_at', v_last_phone_send_at + INTERVAL '60 seconds'
    );
  END IF;

  SELECT challenge.*
  INTO v_challenge
  FROM private.phone_verification_challenges AS challenge
  WHERE challenge.user_id = p_user_id
    AND challenge.status = 'pending'
  ORDER BY challenge.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND
     AND (
       v_challenge.expires_at IS NULL
       OR v_challenge.expires_at <= v_now
     ) THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'expired',
      updated_at = v_now
    WHERE challenge.id = v_challenge.id;
    v_challenge.id := NULL;
  ELSIF FOUND AND v_challenge.phone_e164 IS DISTINCT FROM v_phone_e164 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = v_now,
      updated_at = v_now
    WHERE challenge.id = v_challenge.id;
    v_challenge.id := NULL;
  ELSIF FOUND
     AND v_challenge.verification_claim_expires_at > v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'verification_check_in_progress'
    );
  ELSIF FOUND AND v_challenge.resend_available_at > v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'resend_cooldown',
      'retry_at', v_challenge.resend_available_at
    );
  END IF;

  IF v_challenge.id IS NOT NULL THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      send_count = challenge.send_count + 1,
      expires_at = v_now + INTERVAL '5 minutes',
      resend_available_at = v_now + INTERVAL '60 seconds',
      provider_verification_id = NULL,
      provider_approved_at = NULL,
      verification_claim_id = NULL,
      verification_claim_expires_at = NULL,
      last_error_code = NULL,
      updated_at = v_now
    WHERE challenge.id = v_challenge.id
    RETURNING challenge.id, challenge.send_count
    INTO v_challenge_id, v_send_count;
  ELSE
    INSERT INTO private.phone_verification_challenges (
      user_id,
      phone_e164,
      status,
      send_count,
      created_at,
      expires_at,
      resend_available_at,
      updated_at
    )
    VALUES (
      p_user_id,
      v_phone_e164,
      'pending',
      1,
      v_now,
      v_now + INTERVAL '5 minutes',
      v_now + INTERVAL '60 seconds',
      v_now
    )
    RETURNING id, send_count
    INTO v_challenge_id, v_send_count;
  END IF;

  INSERT INTO private.phone_verification_send_events (
    challenge_id,
    user_id,
    reserved_at
  )
  VALUES (
    v_challenge_id,
    p_user_id,
    v_now
  );

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'code', 'reserved',
    'challenge_id', v_challenge_id,
    'phone_e164', v_phone_e164,
    'expires_at', v_now + INTERVAL '5 minutes',
    'resend_available_at', v_now + INTERVAL '60 seconds',
    'send_count', v_send_count
  );
END;
$function$;

CREATE FUNCTION public.attach_phone_verification_provider(
  p_user_id uuid,
  p_challenge_id uuid,
  p_provider_verification_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
  v_eligibility_code text;
  v_phone_e164 text;
  v_challenge private.phone_verification_challenges%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL
     OR p_challenge_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
  END IF;

  IF p_provider_verification_id IS NULL
     OR p_provider_verification_id <> pg_catalog.btrim(
       p_provider_verification_id
     )
     OR pg_catalog.char_length(p_provider_verification_id) NOT BETWEEN 1 AND 255 THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'invalid_provider_verification_id';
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

  SELECT contact.phone_e164
  INTO v_phone_e164
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_phone_e164 IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_not_available'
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

  IF v_challenge.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_not_active'
    );
  END IF;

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

  IF v_challenge.phone_e164 IS DISTINCT FROM v_phone_e164 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = v_now,
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_changed'
    );
  END IF;

  IF v_challenge.provider_verification_id IS NOT NULL THEN
    IF v_challenge.provider_verification_id =
      p_provider_verification_id THEN
      RETURN pg_catalog.jsonb_build_object(
        'ok', true,
        'code', 'provider_attached'
      );
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'provider_verification_conflict'
    );
  END IF;

  BEGIN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      provider_verification_id = p_provider_verification_id,
      updated_at = v_now
    WHERE challenge.id = p_challenge_id
      AND challenge.status = 'pending';
  EXCEPTION
    WHEN unique_violation THEN
      RETURN pg_catalog.jsonb_build_object(
        'ok', false,
        'code', 'provider_verification_conflict'
      );
  END;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'code', 'provider_attached'
  );
END;
$function$;

CREATE FUNCTION public.claim_phone_verification_check(
  p_user_id uuid,
  p_challenge_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
  v_eligibility_code text;
  v_phone_e164 text;
  v_verified_phone_e164 text;
  v_phone_verified_at timestamptz;
  v_challenge private.phone_verification_challenges%ROWTYPE;
  v_claim_id uuid;
  v_claim_expires_at timestamptz;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL
     OR p_challenge_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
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

  SELECT
    contact.phone_e164,
    contact.verified_phone_e164,
    contact.phone_verified_at
  INTO
    v_phone_e164,
    v_verified_phone_e164,
    v_phone_verified_at
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_not_available'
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

  IF v_challenge.status = 'verified'
     AND v_verified_phone_e164 = v_phone_e164
     AND v_challenge.phone_e164 = v_phone_e164
     AND v_phone_verified_at IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_already_verified'
    );
  END IF;

  IF v_challenge.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_not_active'
    );
  END IF;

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

  IF v_phone_e164 IS NULL
     OR v_challenge.phone_e164 IS DISTINCT FROM v_phone_e164 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = v_now,
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_changed'
    );
  END IF;

  IF v_verified_phone_e164 = v_phone_e164
     AND v_phone_verified_at IS NOT NULL THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = v_now,
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_already_verified'
    );
  END IF;

  IF v_challenge.provider_verification_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'provider_not_ready'
    );
  END IF;

  IF v_challenge.verification_claim_expires_at > v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'verification_check_in_progress'
    );
  END IF;

  IF v_challenge.attempt_count >= 5 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'failed',
      last_error_code = 'attempt_limit',
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'attempt_limit'
    );
  END IF;

  IF v_challenge.verification_check_count >= 5 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'failed',
      last_error_code = 'verification_check_limit',
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'verification_check_limit'
    );
  END IF;

  v_claim_id := pg_catalog.gen_random_uuid();
  v_claim_expires_at := v_now + INTERVAL '60 seconds';

  UPDATE private.phone_verification_challenges AS challenge
  SET
    attempt_count = challenge.attempt_count + 1,
    verification_check_count = challenge.verification_check_count + 1,
    verification_claim_id = v_claim_id,
    verification_claim_expires_at = v_claim_expires_at,
    updated_at = v_now
  WHERE challenge.id = p_challenge_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'code', 'claimed',
    'challenge_id', p_challenge_id,
    'phone_e164', v_phone_e164,
    'provider_verification_id', v_challenge.provider_verification_id,
    'claim_id', v_claim_id,
    'claim_expires_at', v_claim_expires_at,
    'attempt_count', v_challenge.attempt_count + 1
  );
END;
$function$;

CREATE FUNCTION public.release_phone_verification_check(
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
        THEN pg_catalog.greatest(challenge.attempt_count - 1, 0)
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

CREATE UNIQUE INDEX audit_log_phone_verification_challenge_once
  ON public.audit_log (target_id)
  WHERE target_type = 'phone_verification_challenge'
    AND action_type = 'phone_verification_succeeded';

CREATE FUNCTION public.record_phone_verification(
  p_user_id uuid,
  p_challenge_id uuid,
  p_claim_id uuid,
  p_provider_verification_id text,
  p_provider_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz;
  v_eligibility_code text;
  v_phone_e164 text;
  v_challenge private.phone_verification_challenges%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL
     OR p_challenge_id IS NULL
     OR p_claim_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
  END IF;

  IF p_provider_status IS DISTINCT FROM 'approved'
     OR p_provider_verification_id IS NULL
     OR p_provider_verification_id <> pg_catalog.btrim(
       p_provider_verification_id
     )
     OR pg_catalog.char_length(p_provider_verification_id) NOT BETWEEN 1 AND 255 THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'provider_approval_required'
    );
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

  SELECT contact.phone_e164
  INTO v_phone_e164
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_phone_e164 IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_not_available'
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

  IF v_challenge.status = 'verified' THEN
    IF v_challenge.verification_claim_id = p_claim_id
       AND v_challenge.provider_verification_id =
         p_provider_verification_id
       AND v_challenge.phone_e164 = v_phone_e164
       AND EXISTS (
         SELECT 1
         FROM public.private_contacts AS contact
         WHERE contact.user_id = p_user_id
           AND contact.phone_e164 = v_phone_e164
           AND contact.verified_phone_e164 = v_phone_e164
           AND contact.phone_verified_at IS NOT NULL
       ) THEN
      RETURN pg_catalog.jsonb_build_object(
        'ok', true,
        'code', 'already_verified'
      );
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_not_active'
    );
  END IF;

  IF v_challenge.status <> 'pending' THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'challenge_not_active'
    );
  END IF;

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

  IF v_challenge.phone_e164 IS DISTINCT FROM v_phone_e164 THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = v_now,
      updated_at = v_now
    WHERE challenge.id = p_challenge_id;

    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_changed'
    );
  END IF;

  IF v_challenge.verification_claim_id IS DISTINCT FROM p_claim_id
     OR v_challenge.verification_claim_expires_at IS NULL
     OR v_challenge.verification_claim_expires_at <= v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'stale_claim'
    );
  END IF;

  IF v_challenge.provider_verification_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'provider_not_ready'
    );
  END IF;

  IF v_challenge.provider_verification_id
    IS DISTINCT FROM p_provider_verification_id THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'provider_verification_mismatch'
    );
  END IF;

  UPDATE public.private_contacts AS contact
  SET
    verified_phone_e164 = v_phone_e164,
    phone_verified_at = v_now,
    updated_at = v_now
  WHERE contact.user_id = p_user_id
    AND contact.phone_e164 = v_phone_e164;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'phone_changed'
    );
  END IF;

  UPDATE private.phone_verification_challenges AS challenge
  SET
    status = 'verified',
    provider_verification_id = p_provider_verification_id,
    provider_approved_at = v_now,
    verified_at = v_now,
    last_error_code = NULL,
    updated_at = v_now
  WHERE challenge.id = p_challenge_id
    AND challenge.status = 'pending'
    AND challenge.verification_claim_id = p_claim_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'phone_verification_state_changed';
  END IF;

  INSERT INTO public.audit_log (
    actor_kind,
    action_type,
    target_type,
    target_id
  )
  VALUES (
    'system',
    'phone_verification_succeeded',
    'phone_verification_challenge',
    p_challenge_id
  )
  ON CONFLICT DO NOTHING;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'code', 'verified'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_phone_verification(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_phone_verification(uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.attach_phone_verification_provider(
  uuid,
  uuid,
  text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_phone_verification_provider(
  uuid,
  uuid,
  text
) TO service_role;

REVOKE ALL ON FUNCTION public.claim_phone_verification_check(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_phone_verification_check(uuid, uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.release_phone_verification_check(
  uuid,
  uuid,
  uuid,
  text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_phone_verification_check(
  uuid,
  uuid,
  uuid,
  text
) TO service_role;

REVOKE ALL ON FUNCTION public.record_phone_verification(
  uuid,
  uuid,
  uuid,
  text,
  text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_phone_verification(
  uuid,
  uuid,
  uuid,
  text,
  text
) TO service_role;

COMMENT ON FUNCTION public.reserve_phone_verification(uuid) IS
  'Service-role-only reservation. The server must derive p_user_id from getOnboardingAccess(); this function loads the saved phone and never accepts a caller-supplied phone.';

COMMENT ON FUNCTION public.claim_phone_verification_check(uuid, uuid) IS
  'Service-role-only verification claim. The member ID must be bound by trusted server authentication; provider checks are capped at five. Transient provider failures do not consume an incorrect-code attempt but do consume the check budget.';

COMMENT ON FUNCTION public.attach_phone_verification_provider(
  uuid,
  uuid,
  text
) IS
  'Service-role-only binding of an opaque provider verification identifier to the current pending challenge after a trusted server has created the provider verification.';

COMMENT ON FUNCTION public.release_phone_verification_check(
  uuid,
  uuid,
  uuid,
  text
) IS
  'Service-role-only release for a current verification claim. Accepts only safe internal failure categories.';

COMMENT ON FUNCTION public.record_phone_verification(
  uuid,
  uuid,
  uuid,
  text,
  text
) IS
  'Service-role-only challenge completion. The database cannot independently validate external provider approval; trusted server code may pass approved only after validating the provider response. Completion is atomic and idempotent for the same challenge, claim, and provider SID.';

COMMIT;
