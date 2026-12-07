BEGIN;

ALTER TABLE public.payments
  DROP CONSTRAINT payments_type_valid;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_type_valid
  CHECK (payment_type IN ('registration', 'membership'));

CREATE FUNCTION private.prevent_payment_user_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'payment_user_id_immutable';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_payment_user_reassignment()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payments_prevent_user_reassignment
BEFORE UPDATE OF user_id ON public.payments
FOR EACH ROW
EXECUTE FUNCTION private.prevent_payment_user_reassignment();

CREATE TABLE private.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  verified_payment_id uuid NOT NULL
    REFERENCES public.payments (id)
    ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT memberships_verified_payment_unique
    UNIQUE (verified_payment_id),
  CONSTRAINT memberships_period_valid
    CHECK (expires_at > starts_at)
);

ALTER TABLE private.memberships ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.memberships
  FROM PUBLIC, anon, authenticated, service_role;

CREATE INDEX memberships_user_period_idx
  ON private.memberships (user_id, starts_at, expires_at);

COMMENT ON TABLE private.memberships IS
  'Append-only membership periods created only from independently verified membership payments.';

CREATE FUNCTION private.prevent_membership_period_overlap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'membership-period:' || NEW.user_id::text,
      0
    )
  );

  IF NEW.expires_at IS DISTINCT FROM NEW.starts_at + INTERVAL '12 months' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_period_must_be_twelve_months';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM private.memberships AS existing
    WHERE existing.user_id = NEW.user_id
      AND existing.starts_at < NEW.expires_at
      AND NEW.starts_at < existing.expires_at
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_period_overlap';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_membership_period_overlap()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER memberships_prevent_period_overlap
BEFORE INSERT ON private.memberships
FOR EACH ROW
EXECUTE FUNCTION private.prevent_membership_period_overlap();

CREATE FUNCTION private.prevent_membership_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = 'membership_record_immutable';
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_membership_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER memberships_prevent_mutation
BEFORE UPDATE OR DELETE ON private.memberships
FOR EACH ROW
EXECUTE FUNCTION private.prevent_membership_mutation();

CREATE FUNCTION public.activate_membership_from_verified_payment(
  p_payment_id uuid
)
RETURNS TABLE (
  membership_id uuid,
  user_id uuid,
  starts_at timestamptz,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_payment public.payments%ROWTYPE;
  v_user_role public.user_role;
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_existing private.memberships%ROWTYPE;
  v_latest_expiry timestamptz;
  v_starts_at timestamptz;
  v_expires_at timestamptz;
  v_membership_id uuid;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'membership_activation_service_role_required';
  END IF;

  IF p_payment_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_reference_required';
  END IF;

  SELECT payment.*
  INTO v_payment
  FROM public.payments AS payment
  WHERE payment.id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_not_found';
  END IF;

  IF v_payment.payment_type IS DISTINCT FROM 'membership'
     OR v_payment.status IS DISTINCT FROM 'paid'
     OR v_payment.paid_at IS NULL
     OR v_payment.paid_at > v_now
     OR v_payment.provider_payment_id IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_not_verified';
  END IF;

  SELECT account.role, account.account_status
  INTO v_user_role, v_account_status
  FROM public.users AS account
  WHERE account.id = v_payment.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_account_not_found';
  END IF;

  IF v_user_role IS DISTINCT FROM 'member'::public.user_role THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_member_role_required';
  END IF;

  IF v_account_status NOT IN (
    'pending'::public.account_status,
    'active'::public.account_status
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_account_not_eligible';
  END IF;

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = v_payment.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_profile_not_found';
  END IF;

  IF v_profile_status IS DISTINCT FROM 'approved'::public.profile_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_profile_not_approved';
  END IF;

  SELECT membership.*
  INTO v_existing
  FROM private.memberships AS membership
  WHERE membership.verified_payment_id = p_payment_id;

  IF FOUND THEN
    UPDATE public.users AS account
    SET account_status = 'active'::public.account_status
    WHERE account.id = v_payment.user_id
      AND account.account_status = 'pending'::public.account_status;

    RETURN QUERY
    SELECT
      v_existing.id,
      v_existing.user_id,
      v_existing.starts_at,
      v_existing.expires_at;
    RETURN;
  END IF;

  SELECT pg_catalog.max(membership.expires_at)
  INTO v_latest_expiry
  FROM private.memberships AS membership
  WHERE membership.user_id = v_payment.user_id;

  v_starts_at := GREATEST(
    v_now,
    COALESCE(v_latest_expiry, v_now)
  );
  v_expires_at := v_starts_at + INTERVAL '12 months';

  INSERT INTO private.memberships (
    user_id,
    verified_payment_id,
    starts_at,
    expires_at
  )
  VALUES (
    v_payment.user_id,
    p_payment_id,
    v_starts_at,
    v_expires_at
  )
  RETURNING id INTO v_membership_id;

  UPDATE public.users AS account
  SET account_status = 'active'::public.account_status
  WHERE account.id = v_payment.user_id
    AND account.account_status = 'pending'::public.account_status;

  INSERT INTO public.audit_log (
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code
  )
  VALUES (
    'system',
    'membership_activated',
    'membership',
    v_membership_id,
    'verified_payment'
  );

  RETURN QUERY
  SELECT
    v_membership_id,
    v_payment.user_id,
    v_starts_at,
    v_expires_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.activate_membership_from_verified_payment(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.activate_membership_from_verified_payment(uuid)
  TO service_role;

CREATE FUNCTION public.current_user_has_active_membership()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM private.memberships AS membership
      JOIN public.payments AS payment
        ON payment.id = membership.verified_payment_id
      JOIN public.users AS account
        ON account.id = membership.user_id
      JOIN public.profiles AS profile
        ON profile.user_id = membership.user_id
      WHERE membership.user_id = auth.uid()
        AND membership.starts_at <= pg_catalog.statement_timestamp()
        AND membership.expires_at > pg_catalog.statement_timestamp()
        AND payment.payment_type = 'membership'
        AND payment.status = 'paid'
        AND payment.paid_at IS NOT NULL
        AND payment.provider_payment_id IS NOT NULL
        AND account.role = 'member'::public.user_role
        AND account.account_status = 'active'::public.account_status
        AND profile.profile_status = 'approved'::public.profile_status
    );
$function$;

REVOKE ALL ON FUNCTION public.current_user_has_active_membership()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_has_active_membership()
  TO authenticated;

COMMENT ON FUNCTION public.activate_membership_from_verified_payment(uuid) IS
  'Activates or idempotently returns a 12-month membership only for a service-role caller and a provider-referenced paid membership payment.';

COMMENT ON FUNCTION public.current_user_has_active_membership() IS
  'Returns current-user membership eligibility using account, approved-profile, verified-payment, and time-window checks.';

COMMIT;
