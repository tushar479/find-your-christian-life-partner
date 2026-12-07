BEGIN;

ALTER TABLE public.payments
  ADD COLUMN membership_price_quote_id uuid,
  ADD COLUMN checkout_initiated_at timestamptz,
  ADD COLUMN provider_billing_country text,
  ADD COLUMN provider_billing_country_verified_at timestamptz,
  ADD COLUMN stripe_checkout_state_event_created_at timestamptz;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_membership_quote_fk
    FOREIGN KEY (membership_price_quote_id)
    REFERENCES private.membership_price_quotes (id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT payments_provider_billing_country_fk
    FOREIGN KEY (provider_billing_country)
    REFERENCES private.iso_3166_1_alpha2 (country_code)
    ON DELETE RESTRICT,
  ADD CONSTRAINT payments_membership_quote_time_consistent
    CHECK (
      (membership_price_quote_id IS NULL)
      = (checkout_initiated_at IS NULL)
    ),
  ADD CONSTRAINT payments_billing_country_time_consistent
    CHECK (
      (provider_billing_country IS NULL)
      = (provider_billing_country_verified_at IS NULL)
    );

CREATE UNIQUE INDEX payments_membership_quote_unique
  ON public.payments (membership_price_quote_id)
  WHERE membership_price_quote_id IS NOT NULL;

CREATE FUNCTION private.validate_membership_payment_quote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote private.membership_price_quotes%ROWTYPE;
  v_now timestamptz := pg_catalog.statement_timestamp();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.membership_price_quote_id IS NOT NULL
       AND (
         NEW.membership_price_quote_id
           IS DISTINCT FROM OLD.membership_price_quote_id
         OR NEW.user_id IS DISTINCT FROM OLD.user_id
         OR NEW.payment_type IS DISTINCT FROM OLD.payment_type
         OR NEW.provider IS DISTINCT FROM OLD.provider
         OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
         OR NEW.currency IS DISTINCT FROM OLD.currency
         OR NEW.checkout_initiated_at
           IS DISTINCT FROM OLD.checkout_initiated_at
       )
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_payment_quote_is_immutable';
    END IF;

    IF OLD.membership_price_quote_id IS NULL
       AND NEW.membership_price_quote_id IS NOT NULL
       AND OLD.provider_checkout_session_id IS NOT NULL
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_payment_quote_cannot_change_after_checkout';
    END IF;
  END IF;

  IF NEW.payment_type = 'membership'
     AND NEW.membership_price_quote_id IS NULL
     AND NEW.provider = 'stripe'
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'membership_payment_quote_required';
  END IF;

  IF NEW.payment_type = 'membership'
     AND NEW.membership_price_quote_id IS NOT NULL
  THEN
    SELECT quote.*
    INTO v_quote
    FROM private.membership_price_quotes AS quote
    WHERE quote.id = NEW.membership_price_quote_id;

    IF NOT FOUND
       OR v_quote.user_id IS DISTINCT FROM NEW.user_id
       OR v_quote.term_months IS DISTINCT FROM 12
       OR v_quote.payable_amount_minor IS DISTINCT FROM NEW.amount_minor
       OR v_quote.currency IS DISTINCT FROM NEW.currency
    THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'membership_payment_quote_mismatch';
    END IF;

    IF TG_OP = 'INSERT' THEN
      NEW.checkout_initiated_at := v_now;
    ELSIF OLD.membership_price_quote_id IS NULL THEN
      NEW.checkout_initiated_at := v_now;
    END IF;

    IF NEW.checkout_initiated_at IS NULL
       OR v_quote.created_at > NEW.checkout_initiated_at
       OR v_quote.expires_at <= NEW.checkout_initiated_at
    THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'membership_payment_quote_not_checkoutable';
    END IF;
  ELSIF NEW.membership_price_quote_id IS NOT NULL
        OR NEW.checkout_initiated_at IS NOT NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'non_membership_payment_cannot_reference_quote';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.validate_membership_payment_quote()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payments_validate_membership_quote
BEFORE INSERT OR UPDATE OF
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  membership_price_quote_id,
  checkout_initiated_at
ON public.payments
FOR EACH ROW
EXECUTE FUNCTION private.validate_membership_payment_quote();

CREATE FUNCTION private.prevent_stripe_payment_identifier_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.provider = 'stripe'
     AND (
       NEW.provider IS DISTINCT FROM OLD.provider
       OR (
         OLD.provider_checkout_session_id IS NOT NULL
         AND NEW.provider_checkout_session_id
           IS DISTINCT FROM OLD.provider_checkout_session_id
       )
       OR (
         OLD.provider_payment_id IS NOT NULL
         AND NEW.provider_payment_id IS DISTINCT FROM OLD.provider_payment_id
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'stripe_payment_identifier_is_immutable';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_stripe_payment_identifier_reassignment()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payments_prevent_stripe_identifier_reassignment
BEFORE UPDATE OF
  provider,
  provider_checkout_session_id,
  provider_payment_id
ON public.payments
FOR EACH ROW
EXECUTE FUNCTION private.prevent_stripe_payment_identifier_reassignment();

CREATE FUNCTION private.validate_membership_quote_before_activation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_quote private.membership_price_quotes%ROWTYPE;
BEGIN
  SELECT payment.*
  INTO v_payment
  FROM public.payments AS payment
  WHERE payment.id = NEW.verified_payment_id;

  IF NOT FOUND
     OR v_payment.user_id IS DISTINCT FROM NEW.user_id
     OR v_payment.payment_type IS DISTINCT FROM 'membership'
     OR v_payment.status IS DISTINCT FROM 'paid'
     OR v_payment.paid_at IS NULL
     OR v_payment.provider_payment_id IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_quote_not_verified';
  END IF;

  IF v_payment.provider IS DISTINCT FROM 'stripe' THEN
    RETURN NEW;
  END IF;

  IF v_payment.membership_price_quote_id IS NULL
     OR v_payment.checkout_initiated_at IS NULL
     OR v_payment.provider_billing_country IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_quote_not_verified';
  END IF;

  SELECT quote.*
  INTO v_quote
  FROM private.membership_price_quotes AS quote
  WHERE quote.id = v_payment.membership_price_quote_id;

  IF NOT FOUND
     OR v_quote.user_id IS DISTINCT FROM v_payment.user_id
     OR v_quote.payable_amount_minor IS DISTINCT FROM v_payment.amount_minor
     OR v_quote.currency IS DISTINCT FROM v_payment.currency
     OR v_quote.term_months IS DISTINCT FROM 12
     OR v_quote.expires_at <= v_payment.checkout_initiated_at
     OR v_quote.country_code IS DISTINCT FROM v_payment.provider_billing_country
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payment_quote_not_verified';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.validate_membership_quote_before_activation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER memberships_require_verified_quote
BEFORE INSERT ON private.memberships
FOR EACH ROW
EXECUTE FUNCTION private.validate_membership_quote_before_activation();

CREATE OR REPLACE FUNCTION public.activate_membership_from_verified_payment(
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
  v_quote private.membership_price_quotes%ROWTYPE;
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

  IF v_payment.provider = 'stripe' THEN
    SELECT quote.*
    INTO v_quote
    FROM private.membership_price_quotes AS quote
    WHERE quote.id = v_payment.membership_price_quote_id;

    IF NOT FOUND
       OR v_payment.checkout_initiated_at IS NULL
       OR v_payment.provider_billing_country IS NULL
       OR v_payment.provider_billing_country_verified_at IS NULL
       OR v_quote.user_id IS DISTINCT FROM v_payment.user_id
       OR v_quote.payable_amount_minor IS DISTINCT FROM v_payment.amount_minor
       OR v_quote.currency IS DISTINCT FROM v_payment.currency
       OR v_quote.term_months IS DISTINCT FROM 12
       OR v_quote.expires_at <= v_payment.checkout_initiated_at
       OR v_quote.country_code IS DISTINCT FROM v_payment.provider_billing_country
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_payment_quote_not_verified';
    END IF;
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

CREATE OR REPLACE FUNCTION public.current_user_has_active_membership()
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
        AND (
          payment.provider <> 'stripe'
          OR EXISTS (
            SELECT 1
            FROM private.membership_price_quotes AS quote
            WHERE quote.id = payment.membership_price_quote_id
              AND quote.user_id = payment.user_id
              AND quote.payable_amount_minor = payment.amount_minor
              AND quote.currency = payment.currency
              AND quote.term_months = 12
              AND quote.expires_at > payment.checkout_initiated_at
              AND quote.country_code = payment.provider_billing_country
              AND payment.provider_billing_country_verified_at IS NOT NULL
          )
        )
    );
$function$;

CREATE TABLE private.stripe_payment_disputes (
  provider_dispute_id text PRIMARY KEY,
  payment_id uuid NOT NULL
    REFERENCES public.payments (id)
    ON DELETE RESTRICT,
  status text NOT NULL,
  event_created_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT stripe_payment_disputes_id_valid
    CHECK (
      provider_dispute_id = pg_catalog.btrim(provider_dispute_id)
      AND provider_dispute_id ~ '^dp_[A-Za-z0-9]+$'
    ),
  CONSTRAINT stripe_payment_disputes_status_valid
    CHECK (status IN ('open', 'won', 'lost'))
);

CREATE INDEX stripe_payment_disputes_payment_status_idx
  ON private.stripe_payment_disputes (payment_id, status);

ALTER TABLE private.stripe_payment_disputes ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.stripe_payment_disputes
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE private.stripe_webhook_events (
  event_id text PRIMARY KEY,
  payload_sha256 text NOT NULL,
  event_type text NOT NULL,
  event_created_at timestamptz NOT NULL,
  payment_id uuid
    REFERENCES public.payments (id)
    ON DELETE RESTRICT,
  processing_status text NOT NULL DEFAULT 'processing',
  attempt_count integer NOT NULL DEFAULT 1,
  received_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  processing_started_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  processed_at timestamptz,
  result_code text,
  last_error_code text,
  CONSTRAINT stripe_webhook_events_id_valid
    CHECK (
      event_id = pg_catalog.btrim(event_id)
      AND event_id ~ '^evt_[A-Za-z0-9]+$'
    ),
  CONSTRAINT stripe_webhook_events_payload_hash_valid
    CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT stripe_webhook_events_type_valid
    CHECK (
      event_type IN (
        'checkout.session.completed',
        'checkout.session.async_payment_succeeded',
        'checkout.session.async_payment_failed',
        'checkout.session.expired',
        'charge.refunded',
        'charge.dispute.created',
        'charge.dispute.closed'
      )
    ),
  CONSTRAINT stripe_webhook_events_state_valid
    CHECK (
      processing_status IN ('processing', 'processed', 'retryable', 'rejected')
    ),
  CONSTRAINT stripe_webhook_events_attempt_count_positive
    CHECK (attempt_count > 0),
  CONSTRAINT stripe_webhook_events_completion_consistent
    CHECK (
      (processing_status IN ('processed', 'rejected'))
      = (processed_at IS NOT NULL)
    ),
  CONSTRAINT stripe_webhook_events_result_consistent
    CHECK (
      (processing_status IN ('processed', 'rejected'))
      = (result_code IS NOT NULL)
    )
);

CREATE INDEX stripe_webhook_events_retryable_idx
  ON private.stripe_webhook_events (received_at, event_id)
  WHERE processing_status = 'retryable';

ALTER TABLE private.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.stripe_webhook_events
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.complete_stripe_webhook_event(
  p_event_id text,
  p_payment_id uuid,
  p_processing_status text,
  p_result_code text,
  p_error_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_processing_status NOT IN ('processed', 'rejected', 'retryable')
     OR p_result_code IS NULL
     OR p_result_code !~ '^[a-z][a-z0-9_]{0,79}$'
     OR (
       p_error_code IS NOT NULL
       AND p_error_code !~ '^[0-9A-Z]{5}$'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'stripe_event_result_invalid';
  END IF;

  UPDATE private.stripe_webhook_events AS event
  SET payment_id = COALESCE(p_payment_id, event.payment_id),
      processing_status = p_processing_status,
      processed_at = CASE
        WHEN p_processing_status IN ('processed', 'rejected')
          THEN pg_catalog.statement_timestamp()
        ELSE NULL
      END,
      result_code = CASE
        WHEN p_processing_status IN ('processed', 'rejected')
          THEN p_result_code
        ELSE NULL
      END,
      last_error_code = p_error_code
  WHERE event.event_id = p_event_id;

  IF p_processing_status = 'processed' AND p_payment_id IS NOT NULL THEN
    INSERT INTO public.audit_log (
      actor_kind,
      action_type,
      target_type,
      target_id,
      reason_code
    )
    VALUES (
      'system',
      'stripe_event_processed',
      'payment',
      p_payment_id,
      p_result_code
    );
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'status', p_processing_status,
    'code', p_result_code
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.complete_stripe_webhook_event(
  text,
  uuid,
  text,
  text,
  text
)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.process_verified_stripe_payment_event(
  p_event_id text,
  p_payload_sha256 text,
  p_event_type text,
  p_event_created_at timestamptz,
  p_payment_id uuid,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_payment_status text,
  p_amount_minor bigint,
  p_currency text,
  p_billing_country text,
  p_dispute_id text,
  p_dispute_status text,
  p_refunds jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_event private.stripe_webhook_events%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_quote private.membership_price_quotes%ROWTYPE;
  v_dispute private.stripe_payment_disputes%ROWTYPE;
  v_refund jsonb;
  v_refund_id text;
  v_refund_amount bigint;
  v_refund_status text;
  v_refund_reason text;
  v_refund_existing public.payment_refunds%ROWTYPE;
  v_successful_refunds bigint;
  v_event_error_code text;
  v_country text;
  v_activation_eligible boolean;
  v_result_code text;
  v_payment_state text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'stripe_event_service_role_required';
  END IF;

  IF p_event_id IS NULL
     OR p_event_id !~ '^evt_[A-Za-z0-9]+$'
     OR p_payload_sha256 IS NULL
     OR p_payload_sha256 !~ '^[0-9a-f]{64}$'
     OR p_event_type IS NULL
     OR p_event_type NOT IN (
       'checkout.session.completed',
       'checkout.session.async_payment_succeeded',
       'checkout.session.async_payment_failed',
       'checkout.session.expired',
       'charge.refunded',
       'charge.dispute.created',
       'charge.dispute.closed'
     )
     OR p_event_created_at IS NULL
     OR p_payment_id IS NULL
     OR p_checkout_session_id IS NULL
     OR p_checkout_session_id !~ '^cs_[A-Za-z0-9_]+$'
     OR p_payment_status IS NULL
     OR p_payment_status NOT IN ('paid', 'unpaid')
     OR p_amount_minor IS NULL
     OR p_amount_minor <= 0
     OR p_currency IS NULL
     OR p_currency !~ '^[A-Z]{3}$'
     OR (
       p_payment_intent_id IS NOT NULL
       AND p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$'
     )
     OR (
       p_billing_country IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM private.iso_3166_1_alpha2 AS country
         WHERE country.country_code = p_billing_country
       )
     )
     OR (
       p_dispute_id IS NOT NULL
       AND p_dispute_id !~ '^dp_[A-Za-z0-9]+$'
     )
     OR (
       p_refunds IS NOT NULL
       AND pg_catalog.jsonb_typeof(p_refunds) IS DISTINCT FROM 'array'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'stripe_event_input_invalid';
  END IF;

  INSERT INTO private.stripe_webhook_events (
    event_id,
    payload_sha256,
    event_type,
    event_created_at
  )
  VALUES (
    p_event_id,
    p_payload_sha256,
    p_event_type,
    p_event_created_at
  )
  ON CONFLICT (event_id) DO NOTHING;

  SELECT event.*
  INTO v_event
  FROM private.stripe_webhook_events AS event
  WHERE event.event_id = p_event_id
  FOR UPDATE;

  IF v_event.payload_sha256 IS DISTINCT FROM p_payload_sha256
     OR v_event.event_type IS DISTINCT FROM p_event_type
     OR v_event.event_created_at IS DISTINCT FROM p_event_created_at
     OR (
       v_event.payment_id IS NOT NULL
       AND v_event.payment_id IS DISTINCT FROM p_payment_id
     )
  THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'rejected',
      'code', 'event_identity_conflict'
    );
  END IF;

  IF v_event.processing_status = 'processed' THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'duplicate',
      'code', v_event.result_code
    );
  ELSIF v_event.processing_status = 'rejected' THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'rejected',
      'code', v_event.result_code
    );
  END IF;

  UPDATE private.stripe_webhook_events AS event
  SET processing_status = 'processing',
      attempt_count = event.attempt_count
        + CASE WHEN v_event.processing_status = 'retryable' THEN 1 ELSE 0 END,
      processing_started_at = v_now,
      processed_at = NULL,
      result_code = NULL,
      last_error_code = NULL
  WHERE event.event_id = p_event_id;

  BEGIN
    SELECT payment.*
    INTO v_payment
    FROM public.payments AS payment
    WHERE payment.id = p_payment_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        NULL,
        'rejected',
        'payment_not_found'
      );
    END IF;

    UPDATE private.stripe_webhook_events AS event
    SET payment_id = v_payment.id
    WHERE event.event_id = p_event_id;

    SELECT quote.*
    INTO v_quote
    FROM private.membership_price_quotes AS quote
    WHERE quote.id = v_payment.membership_price_quote_id;

    IF v_payment.provider IS DISTINCT FROM 'stripe'
       OR v_payment.payment_type IS DISTINCT FROM 'membership'
       OR v_payment.membership_price_quote_id IS NULL
       OR v_payment.checkout_initiated_at IS NULL
       OR v_payment.provider_checkout_session_id
         IS DISTINCT FROM p_checkout_session_id
       OR v_payment.provider_payment_id IS NOT NULL
         AND p_payment_intent_id IS NOT NULL
         AND v_payment.provider_payment_id
           IS DISTINCT FROM p_payment_intent_id
       OR NOT FOUND
       OR v_quote.user_id IS DISTINCT FROM v_payment.user_id
       OR v_quote.payable_amount_minor IS DISTINCT FROM v_payment.amount_minor
       OR v_quote.currency IS DISTINCT FROM v_payment.currency
       OR v_quote.term_months IS DISTINCT FROM 12
       OR v_quote.expires_at <= v_payment.checkout_initiated_at
       OR v_payment.amount_minor IS DISTINCT FROM p_amount_minor
       OR v_payment.currency IS DISTINCT FROM p_currency
       OR v_quote.payable_amount_minor IS DISTINCT FROM p_amount_minor
       OR v_quote.currency IS DISTINCT FROM p_currency
    THEN
      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'rejected',
        'payment_quote_mismatch'
      );
    END IF;

    v_country := COALESCE(
      p_billing_country,
      v_payment.provider_billing_country
    );

    IF p_payment_intent_id IS NULL
       AND p_event_type NOT IN (
         'checkout.session.completed',
         'checkout.session.async_payment_failed',
         'checkout.session.expired'
       )
    THEN
      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'rejected',
        'payment_intent_required'
      );
    END IF;

    IF p_event_type IN (
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded',
      'checkout.session.async_payment_failed',
      'checkout.session.expired'
    )
       AND v_payment.stripe_checkout_state_event_created_at IS NOT NULL
       AND p_event_created_at < v_payment.stripe_checkout_state_event_created_at
    THEN
      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'processed',
        'stale_checkout_event'
      );
    END IF;

    IF p_event_type IN (
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded'
    )
    THEN
      IF p_event_type = 'checkout.session.async_payment_succeeded'
         AND p_payment_status <> 'paid'
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'checkout_status_conflict'
        );
      END IF;

      IF p_payment_status = 'unpaid' THEN
        IF v_payment.status IN ('created', 'pending') THEN
          UPDATE public.payments AS payment
          SET status = 'pending',
              stripe_checkout_state_event_created_at = p_event_created_at,
              updated_at = v_now
          WHERE payment.id = v_payment.id;
        END IF;

        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'processed',
          CASE
            WHEN v_payment.status IN ('created', 'pending')
              THEN 'payment_pending'
            ELSE 'checkout_terminal_state_preserved'
          END
        );
      END IF;

      IF p_payment_intent_id IS NULL THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'payment_intent_required'
        );
      END IF;

      IF v_payment.provider_billing_country IS NOT NULL
         AND p_billing_country IS NOT NULL
         AND v_payment.provider_billing_country
           IS DISTINCT FROM p_billing_country
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'billing_country_conflict'
        );
      END IF;

      UPDATE public.payments AS payment
      SET status = CASE
            WHEN payment.status IN ('refunded', 'partially_refunded', 'disputed')
              THEN payment.status
            ELSE 'paid'
          END,
          paid_at = CASE
            WHEN payment.status IN ('refunded', 'partially_refunded', 'disputed')
              THEN payment.paid_at
            ELSE COALESCE(payment.paid_at, v_now)
          END,
          provider_payment_id = COALESCE(
            payment.provider_payment_id,
            p_payment_intent_id
          ),
          provider_billing_country = COALESCE(
            payment.provider_billing_country,
            p_billing_country
          ),
          provider_billing_country_verified_at = CASE
            WHEN payment.provider_billing_country IS NULL
                 AND p_billing_country IS NOT NULL
              THEN v_now
            ELSE payment.provider_billing_country_verified_at
          END,
          stripe_checkout_state_event_created_at = p_event_created_at,
          updated_at = v_now
      WHERE payment.id = v_payment.id;

      SELECT account.role = 'member'::public.user_role
             AND account.account_status IN (
               'pending'::public.account_status,
               'active'::public.account_status
             )
             AND profile.profile_status = 'approved'::public.profile_status
      INTO v_activation_eligible
      FROM public.users AS account
      JOIN public.profiles AS profile
        ON profile.user_id = account.id
      WHERE account.id = v_payment.user_id;

      IF v_activation_eligible
         AND v_country IS NOT NULL
         AND v_country = v_quote.country_code
         AND v_payment.status NOT IN ('refunded', 'partially_refunded', 'disputed')
      THEN
        PERFORM 1
        FROM public.activate_membership_from_verified_payment(v_payment.id);
        v_result_code := 'payment_paid_and_membership_activated';
      ELSIF v_country IS DISTINCT FROM v_quote.country_code THEN
        v_result_code := 'payment_paid_country_review_required';
      ELSIF NOT COALESCE(v_activation_eligible, false) THEN
        v_result_code := 'payment_paid_member_ineligible';
      ELSE
        v_result_code := 'payment_paid_membership_not_activated';
      END IF;

      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'processed',
        v_result_code
      );
    ELSIF p_event_type IN (
      'checkout.session.async_payment_failed',
      'checkout.session.expired'
    )
    THEN
      IF p_payment_status = 'paid' THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'checkout_status_conflict'
        );
      END IF;

      IF v_payment.status IN ('created', 'pending') THEN
        UPDATE public.payments AS payment
        SET status = CASE
              WHEN p_event_type = 'checkout.session.expired'
                THEN 'cancelled'
              ELSE 'failed'
            END,
            stripe_checkout_state_event_created_at = p_event_created_at,
            updated_at = v_now
        WHERE payment.id = v_payment.id;
      END IF;

      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'processed',
        CASE
          WHEN v_payment.status NOT IN ('created', 'pending')
            THEN 'checkout_terminal_state_preserved'
          WHEN p_event_type = 'checkout.session.expired'
            THEN 'checkout_expired'
          ELSE 'checkout_payment_failed'
        END
      );
    ELSIF p_event_type = 'charge.refunded' THEN
      IF p_payment_status <> 'paid'
         OR p_payment_intent_id IS NULL
         OR p_refunds IS NULL
         OR pg_catalog.jsonb_array_length(p_refunds) = 0
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'refund_payload_invalid'
        );
      END IF;

      FOR v_refund IN
        SELECT refund_item.value
        FROM pg_catalog.jsonb_array_elements(p_refunds) AS refund_item(value)
      LOOP
        v_refund_id := v_refund ->> 'id';
        v_refund_status := v_refund ->> 'status';
        v_refund_reason := NULLIF(v_refund ->> 'reason', '');

        IF v_refund_id IS NULL
           OR v_refund_id !~ '^re_[A-Za-z0-9]+$'
           OR v_refund_status NOT IN (
             'created',
             'pending',
             'succeeded',
             'failed',
             'cancelled'
           )
           OR COALESCE(v_refund ->> 'amount', '') !~ '^[1-9][0-9]*$'
           OR (
             v_refund_reason IS NOT NULL
             AND pg_catalog.char_length(v_refund_reason) > 80
           )
        THEN
          RETURN private.complete_stripe_webhook_event(
            p_event_id,
            v_payment.id,
            'rejected',
            'refund_payload_invalid'
          );
        END IF;

        v_refund_amount := (v_refund ->> 'amount')::bigint;
        IF v_refund_amount <= 0 OR v_refund_amount > p_amount_minor THEN
          RETURN private.complete_stripe_webhook_event(
            p_event_id,
            v_payment.id,
            'rejected',
            'refund_amount_invalid'
          );
        END IF;

        SELECT refund.*
        INTO v_refund_existing
        FROM public.payment_refunds AS refund
        WHERE refund.provider = 'stripe'
          AND refund.provider_refund_id = v_refund_id
        FOR UPDATE;

        IF FOUND
           AND (
             v_refund_existing.payment_id IS DISTINCT FROM v_payment.id
             OR v_refund_existing.amount_minor IS DISTINCT FROM v_refund_amount
           )
        THEN
          RETURN private.complete_stripe_webhook_event(
            p_event_id,
            v_payment.id,
            'rejected',
            'refund_identity_conflict'
          );
        END IF;
      END LOOP;

      IF (
        SELECT pg_catalog.count(*)
        FROM pg_catalog.jsonb_array_elements(p_refunds) AS refund_item(value)
      ) <> (
        SELECT pg_catalog.count(DISTINCT refund_item.value ->> 'id')
        FROM pg_catalog.jsonb_array_elements(p_refunds) AS refund_item(value)
      )
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'refund_payload_duplicate_id'
        );
      END IF;

      FOR v_refund IN
        SELECT refund_item.value
        FROM pg_catalog.jsonb_array_elements(p_refunds) AS refund_item(value)
      LOOP
        v_refund_id := v_refund ->> 'id';
        v_refund_amount := (v_refund ->> 'amount')::bigint;
        v_refund_status := v_refund ->> 'status';
        v_refund_reason := NULLIF(v_refund ->> 'reason', '');

        SELECT refund.*
        INTO v_refund_existing
        FROM public.payment_refunds AS refund
        WHERE refund.provider = 'stripe'
          AND refund.provider_refund_id = v_refund_id
        FOR UPDATE;

        IF FOUND THEN
          IF v_refund_existing.payment_id IS DISTINCT FROM v_payment.id
             OR v_refund_existing.amount_minor IS DISTINCT FROM v_refund_amount
          THEN
            RETURN private.complete_stripe_webhook_event(
              p_event_id,
              v_payment.id,
              'rejected',
              'refund_identity_conflict'
            );
          END IF;

          IF v_refund_existing.status IS DISTINCT FROM 'succeeded'
             AND (
               v_refund_status = 'succeeded'
               OR v_refund_existing.status IN ('created', 'pending')
             )
          THEN
            UPDATE public.payment_refunds AS refund
            SET status = v_refund_status,
                reason_code = COALESCE(refund.reason_code, v_refund_reason),
                updated_at = v_now
            WHERE refund.id = v_refund_existing.id;
          END IF;
        ELSE
          INSERT INTO public.payment_refunds (
            payment_id,
            provider,
            provider_refund_id,
            amount_minor,
            status,
            reason_code
          )
          VALUES (
            v_payment.id,
            'stripe',
            v_refund_id,
            v_refund_amount,
            v_refund_status,
            v_refund_reason
          );
        END IF;
      END LOOP;

      SELECT COALESCE(pg_catalog.sum(refund.amount_minor), 0)
      INTO v_successful_refunds
      FROM public.payment_refunds AS refund
      WHERE refund.payment_id = v_payment.id
        AND refund.status = 'succeeded';

      IF v_successful_refunds > v_payment.amount_minor THEN
        RAISE EXCEPTION USING
          ERRCODE = '23514',
          MESSAGE = 'stripe_refund_total_exceeds_payment';
      END IF;

      UPDATE public.payments AS payment
      SET status = CASE
            WHEN payment.status = 'disputed' THEN 'disputed'
            WHEN payment.status = 'refunded'
                 OR v_successful_refunds >= payment.amount_minor
              THEN 'refunded'
            WHEN payment.status = 'partially_refunded'
                 OR v_successful_refunds > 0
              THEN 'partially_refunded'
            ELSE 'paid'
          END,
          paid_at = COALESCE(payment.paid_at, v_now),
          provider_payment_id = COALESCE(
            payment.provider_payment_id,
            p_payment_intent_id
          ),
          updated_at = v_now
      WHERE payment.id = v_payment.id;

      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'processed',
        'refunds_recorded'
      );
    ELSIF p_event_type IN (
      'charge.dispute.created',
      'charge.dispute.closed'
    )
    THEN
      IF p_payment_status <> 'paid'
         OR p_payment_intent_id IS NULL
         OR p_dispute_id IS NULL
         OR p_dispute_status IS NULL
         OR (
           p_event_type = 'charge.dispute.created'
           AND p_dispute_status NOT IN ('open', 'under_review')
         )
         OR (
           p_event_type = 'charge.dispute.closed'
           AND p_dispute_status NOT IN ('won', 'lost')
         )
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'dispute_payload_invalid'
        );
      END IF;

      SELECT dispute.*
      INTO v_dispute
      FROM private.stripe_payment_disputes AS dispute
      WHERE dispute.provider_dispute_id = p_dispute_id
      FOR UPDATE;

      IF FOUND AND v_dispute.payment_id IS DISTINCT FROM v_payment.id THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'dispute_payment_conflict'
        );
      END IF;

      IF FOUND AND p_event_created_at < v_dispute.event_created_at THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'processed',
          'stale_dispute_event'
        );
      END IF;

      IF FOUND
         AND v_dispute.status IN ('won', 'lost')
         AND p_event_type = 'charge.dispute.created'
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'processed',
          'closed_dispute_state_preserved'
        );
      END IF;

      IF NOT FOUND THEN
        INSERT INTO private.stripe_payment_disputes (
          provider_dispute_id,
          payment_id,
          status,
          event_created_at
        )
        VALUES (
          p_dispute_id,
          v_payment.id,
          CASE
            WHEN p_event_type = 'charge.dispute.created' THEN 'open'
            ELSE p_dispute_status
          END,
          p_event_created_at
        );
      ELSE
        UPDATE private.stripe_payment_disputes AS dispute
        SET status = CASE
              WHEN p_event_type = 'charge.dispute.created' THEN 'open'
              ELSE p_dispute_status
            END,
            event_created_at = p_event_created_at
        WHERE dispute.provider_dispute_id = p_dispute_id;
      END IF;

      IF p_event_type = 'charge.dispute.created' THEN
        UPDATE public.payments AS payment
        SET status = 'disputed',
            paid_at = COALESCE(payment.paid_at, v_now),
            provider_payment_id = COALESCE(
              payment.provider_payment_id,
              p_payment_intent_id
            ),
            updated_at = v_now
        WHERE payment.id = v_payment.id
          AND payment.status IS DISTINCT FROM 'disputed';

        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'processed',
          'payment_disputed'
        );
      END IF;

      SELECT COALESCE(pg_catalog.sum(refund.amount_minor), 0)
      INTO v_successful_refunds
      FROM public.payment_refunds AS refund
      WHERE refund.payment_id = v_payment.id
        AND refund.status = 'succeeded';

      IF EXISTS (
        SELECT 1
        FROM private.stripe_payment_disputes AS dispute
        WHERE dispute.payment_id = v_payment.id
          AND dispute.status IN ('open', 'lost')
      ) THEN
        v_payment_state := 'disputed';
      ELSIF v_successful_refunds >= v_payment.amount_minor THEN
        v_payment_state := 'refunded';
      ELSIF v_successful_refunds > 0 THEN
        v_payment_state := 'partially_refunded';
      ELSE
        v_payment_state := 'paid';
      END IF;

      IF v_payment.provider_billing_country IS NOT NULL
         AND p_billing_country IS NOT NULL
         AND v_payment.provider_billing_country
           IS DISTINCT FROM p_billing_country
      THEN
        RETURN private.complete_stripe_webhook_event(
          p_event_id,
          v_payment.id,
          'rejected',
          'billing_country_conflict'
        );
      END IF;

      UPDATE public.payments AS payment
      SET status = v_payment_state,
          paid_at = COALESCE(payment.paid_at, v_now),
          provider_payment_id = COALESCE(
            payment.provider_payment_id,
            p_payment_intent_id
          ),
          provider_billing_country = COALESCE(
            payment.provider_billing_country,
            p_billing_country
          ),
          provider_billing_country_verified_at = CASE
            WHEN payment.provider_billing_country IS NULL
                 AND p_billing_country IS NOT NULL
              THEN v_now
            ELSE payment.provider_billing_country_verified_at
          END,
          updated_at = v_now
      WHERE payment.id = v_payment.id;

      IF v_payment_state = 'paid'
         AND p_dispute_status = 'won'
         AND COALESCE(p_billing_country, v_payment.provider_billing_country)
           = v_quote.country_code
      THEN
        SELECT account.role = 'member'::public.user_role
               AND account.account_status IN (
                 'pending'::public.account_status,
                 'active'::public.account_status
               )
               AND profile.profile_status = 'approved'::public.profile_status
        INTO v_activation_eligible
        FROM public.users AS account
        JOIN public.profiles AS profile
          ON profile.user_id = account.id
        WHERE account.id = v_payment.user_id;

        IF v_activation_eligible THEN
          PERFORM 1
          FROM public.activate_membership_from_verified_payment(v_payment.id);
        END IF;
      END IF;

      RETURN private.complete_stripe_webhook_event(
        p_event_id,
        v_payment.id,
        'processed',
        CASE
          WHEN v_payment_state = 'disputed' THEN 'dispute_entitlement_blocked'
          WHEN v_payment_state IN ('refunded', 'partially_refunded')
            THEN 'dispute_closed_with_refund'
          WHEN p_dispute_status = 'won'
               AND COALESCE(p_billing_country, v_payment.provider_billing_country)
                 IS DISTINCT FROM v_quote.country_code
            THEN 'dispute_won_country_review_required'
          WHEN p_dispute_status = 'won'
               AND NOT COALESCE(v_activation_eligible, false)
            THEN 'dispute_won_member_ineligible'
          WHEN p_dispute_status = 'won'
            THEN 'dispute_won'
          ELSE 'dispute_lost'
        END
      );
    END IF;

    RETURN private.complete_stripe_webhook_event(
      p_event_id,
      v_payment.id,
      'rejected',
      'event_type_unsupported'
    );
  EXCEPTION
    WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_event_error_code = RETURNED_SQLSTATE;
      UPDATE private.stripe_webhook_events AS event
      SET payment_id = COALESCE(v_payment.id, event.payment_id),
          processing_status = 'retryable',
          processed_at = NULL,
          result_code = NULL,
          last_error_code = v_event_error_code
      WHERE event.event_id = p_event_id;

      RETURN pg_catalog.jsonb_build_object(
        'status', 'retryable',
        'code', 'event_processing_failed'
      );
  END;
END;
$function$;

REVOKE ALL ON FUNCTION public.process_verified_stripe_payment_event(
  text,
  text,
  text,
  timestamptz,
  uuid,
  text,
  text,
  text,
  bigint,
  text,
  text,
  text,
  text,
  jsonb
)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.process_verified_stripe_payment_event(
  text,
  text,
  text,
  timestamptz,
  uuid,
  text,
  text,
  text,
  bigint,
  text,
  text,
  text,
  text,
  jsonb
)
  TO service_role;

COMMENT ON FUNCTION public.process_verified_stripe_payment_event(
  text,
  text,
  text,
  timestamptz,
  uuid,
  text,
  text,
  text,
  bigint,
  text,
  text,
  text,
  text,
  jsonb
) IS
  'Idempotently records and applies a verified Stripe event to its quote-linked membership payment in one transaction. Signature verification and provider retrieval belong to a future server-side webhook handler.';

COMMIT;
