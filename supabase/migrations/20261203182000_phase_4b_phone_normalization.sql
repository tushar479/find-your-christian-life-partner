BEGIN;

ALTER TABLE public.private_contacts
  ADD COLUMN phone_country_iso text;

ALTER TABLE public.private_contacts
  ADD CONSTRAINT private_contacts_phone_country_iso_valid
    CHECK (
      phone_country_iso IS NULL
      OR phone_country_iso ~ '^[A-Z]{2}$'
    ),
  ADD CONSTRAINT private_contacts_phone_country_consistent
    CHECK (
      phone_country_iso IS NULL
      OR (
        phone_country_code IS NOT NULL
        AND phone_number IS NOT NULL
        AND phone_e164 IS NOT NULL
        AND phone_e164 = phone_country_code || phone_number
      )
    );

CREATE TABLE private.phone_verification_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL,
  provider_verification_id text,
  status text NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0,
  send_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  expires_at timestamptz,
  resend_available_at timestamptz,
  provider_approved_at timestamptz,
  verified_at timestamptz,
  invalidated_at timestamptz,
  last_error_code text,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT phone_verification_challenge_phone_valid
    CHECK (phone_e164 ~ '^\+[1-9][0-9]{1,14}$'),
  CONSTRAINT phone_verification_challenge_status_valid
    CHECK (status IN (
      'pending',
      'verified',
      'expired',
      'invalidated',
      'failed'
    )),
  CONSTRAINT phone_verification_challenge_counts_valid
    CHECK (attempt_count >= 0 AND send_count >= 0),
  CONSTRAINT phone_verification_challenge_verified_valid
    CHECK (
      (status = 'verified' AND verified_at IS NOT NULL)
      OR (status <> 'verified' AND verified_at IS NULL)
    ),
  CONSTRAINT phone_verification_challenge_invalidated_valid
    CHECK (
      (status = 'invalidated' AND invalidated_at IS NOT NULL)
      OR (status <> 'invalidated' AND invalidated_at IS NULL)
    )
);

CREATE UNIQUE INDEX phone_verification_challenges_provider_id_unique
  ON private.phone_verification_challenges(provider_verification_id)
  WHERE provider_verification_id IS NOT NULL;

CREATE UNIQUE INDEX phone_verification_challenges_one_pending
  ON private.phone_verification_challenges(user_id)
  WHERE status = 'pending';

CREATE INDEX phone_verification_challenges_user_status_idx
  ON private.phone_verification_challenges(user_id, status);

ALTER TABLE private.phone_verification_challenges ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.phone_verification_challenges
  FROM PUBLIC, anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE private.phone_verification_challenges
  TO service_role;

COMMENT ON TABLE private.phone_verification_challenges IS
  'Private Phase 4B phone-challenge state. No OTP values or raw provider responses are stored.';

CREATE OR REPLACE FUNCTION private.invalidate_phone_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW.phone_country_iso IS DISTINCT FROM OLD.phone_country_iso
     OR NEW.phone_country_code IS DISTINCT FROM OLD.phone_country_code
     OR NEW.phone_number IS DISTINCT FROM OLD.phone_number
     OR NEW.phone_e164 IS DISTINCT FROM OLD.phone_e164
  THEN
    NEW.verified_phone_e164 := NULL;
    NEW.phone_verified_at := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS private_contacts_invalidate_phone_verification
  ON public.private_contacts;

CREATE TRIGGER private_contacts_invalidate_phone_verification
BEFORE INSERT OR UPDATE OF
  phone_country_iso,
  phone_country_code,
  phone_number,
  phone_e164,
  verified_phone_e164,
  phone_verified_at
ON public.private_contacts
FOR EACH ROW
EXECUTE FUNCTION private.invalidate_phone_verification();

REVOKE INSERT, UPDATE ON TABLE public.private_contacts
  FROM PUBLIC, anon, authenticated;

GRANT INSERT (
  legal_first_name,
  legal_middle_name,
  legal_last_name
) ON TABLE public.private_contacts TO authenticated;

GRANT UPDATE (
  legal_first_name,
  legal_middle_name,
  legal_last_name
) ON TABLE public.private_contacts TO authenticated;

REVOKE INSERT (
  phone_country_iso,
  phone_country_code,
  phone_number,
  phone_e164,
  verified_phone_e164,
  phone_verified_at
) ON TABLE public.private_contacts FROM authenticated;

REVOKE UPDATE (
  phone_country_iso,
  phone_country_code,
  phone_number,
  phone_e164,
  verified_phone_e164,
  phone_verified_at
) ON TABLE public.private_contacts FROM authenticated;

CREATE FUNCTION public.update_member_phone(
  p_user_id uuid,
  p_operation text,
  p_country_iso text DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_phone_e164 text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_email_confirmed_at timestamptz;
  v_old_contact public.private_contacts%ROWTYPE;
  v_changed boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_operation_required';
  END IF;

  IF p_operation IS NULL OR p_operation NOT IN ('set', 'clear') THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'invalid_phone_operation';
  END IF;

  IF p_operation = 'set' THEN
    IF p_country_iso IS NULL
       OR p_country_iso !~ '^[A-Z]{2}$'
       OR p_country_code IS NULL
       OR p_country_code !~ '^\+[1-9][0-9]{0,2}$'
       OR p_phone_number IS NULL
       OR p_phone_number !~ '^[0-9]{4,14}$'
       OR p_phone_e164 IS NULL
       OR p_phone_e164 !~ '^\+[1-9][0-9]{1,14}$'
       OR p_phone_e164 IS DISTINCT FROM p_country_code || p_phone_number THEN
      RAISE EXCEPTION USING
        ERRCODE = '22023',
        MESSAGE = 'invalid_normalized_phone';
    END IF;
  ELSIF p_country_iso IS NOT NULL
     OR p_country_code IS NOT NULL
     OR p_phone_number IS NOT NULL
     OR p_phone_e164 IS NOT NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'clear_operation_must_not_include_phone_values';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text, 0)
  );

  SELECT auth_user.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users AS auth_user
  WHERE auth_user.id = p_user_id
  FOR KEY SHARE;

  IF NOT FOUND OR v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'confirmed_member_required';
  END IF;

  SELECT account.account_status
  INTO v_account_status
  FROM public.users AS account
  WHERE account.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_account_status NOT IN (
       'pending'::public.account_status,
          'active'::public.account_status
     ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'account_not_eligible_for_phone_update';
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
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  SELECT contact.*
  INTO v_old_contact
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF p_operation = 'clear' THEN
    v_changed := FOUND AND (
      v_old_contact.phone_country_iso IS NOT NULL
      OR v_old_contact.phone_country_code IS NOT NULL
      OR v_old_contact.phone_number IS NOT NULL
      OR v_old_contact.phone_e164 IS NOT NULL
      OR v_old_contact.verified_phone_e164 IS NOT NULL
      OR v_old_contact.phone_verified_at IS NOT NULL
    );

    IF v_changed THEN
      UPDATE public.private_contacts AS contact
      SET
        phone_country_iso = NULL,
        phone_country_code = NULL,
        phone_number = NULL,
        phone_e164 = NULL,
        verified_phone_e164 = NULL,
        phone_verified_at = NULL,
        updated_at = pg_catalog.now()
      WHERE contact.user_id = p_user_id;
    END IF;
  ELSE
    v_changed := NOT FOUND
      OR v_old_contact.phone_country_iso IS DISTINCT FROM p_country_iso
      OR v_old_contact.phone_country_code IS DISTINCT FROM p_country_code
      OR v_old_contact.phone_number IS DISTINCT FROM p_phone_number
      OR v_old_contact.phone_e164 IS DISTINCT FROM p_phone_e164;

    INSERT INTO public.private_contacts AS existing_contact (
      user_id,
      phone_country_iso,
      phone_country_code,
      phone_number,
      phone_e164
    )
    VALUES (
      p_user_id,
      p_country_iso,
      p_country_code,
      p_phone_number,
      p_phone_e164
    )
    ON CONFLICT (user_id) DO UPDATE
    SET
      phone_country_iso = EXCLUDED.phone_country_iso,
      phone_country_code = EXCLUDED.phone_country_code,
      phone_number = EXCLUDED.phone_number,
      phone_e164 = EXCLUDED.phone_e164,
      updated_at = pg_catalog.now()
    WHERE existing_contact.phone_country_iso
        IS DISTINCT FROM EXCLUDED.phone_country_iso
       OR existing_contact.phone_country_code
        IS DISTINCT FROM EXCLUDED.phone_country_code
       OR existing_contact.phone_number
        IS DISTINCT FROM EXCLUDED.phone_number
       OR existing_contact.phone_e164
        IS DISTINCT FROM EXCLUDED.phone_e164;
  END IF;

  IF v_changed THEN
    UPDATE private.phone_verification_challenges AS challenge
    SET
      status = 'invalidated',
      invalidated_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
    WHERE challenge.user_id = p_user_id
      AND challenge.status = 'pending';

    IF p_operation = 'set' THEN
      INSERT INTO public.audit_log (
        actor_user_id,
        actor_kind,
        action_type,
        target_type,
        target_id
      )
      VALUES (
        p_user_id,
        'member',
        'phone_updated',
        'private_contacts',
        p_user_id
      );
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object('changed', v_changed);
END;
$function$;

REVOKE ALL ON FUNCTION public.update_member_phone(
  uuid,
  text,
  text,
  text,
  text,
  text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_member_phone(
  uuid,
  text,
  text,
  text,
  text,
  text
) TO service_role;

COMMENT ON COLUMN public.private_contacts.phone_country_iso IS
  'ISO alpha-2 country context selected by the member; never inferred only from calling code.';
COMMENT ON FUNCTION public.update_member_phone(
  uuid,
  text,
  text,
  text,
  text,
  text
) IS
  'Service-role-only phone write. The server action binds p_user_id to an authenticated, email-confirmed member and sends normalized values produced by libphonenumber-js.';

COMMIT;
