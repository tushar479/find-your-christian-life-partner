BEGIN;

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  provider text NOT NULL,
  payment_type text NOT NULL DEFAULT 'registration',
  amount_minor bigint NOT NULL,
  currency text NOT NULL,
  application_idempotency_key text NOT NULL,
  provider_checkout_session_id text,
  provider_payment_id text,
  status text NOT NULL DEFAULT 'created',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT payments_provider_valid
    CHECK (
      provider = pg_catalog.btrim(provider)
      AND provider ~ '^[a-z][a-z0-9_-]{0,63}$'
    ),
  CONSTRAINT payments_type_valid
    CHECK (payment_type = 'registration'),
  CONSTRAINT payments_amount_positive
    CHECK (amount_minor > 0),
  CONSTRAINT payments_currency_valid
    CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT payments_application_idempotency_key_valid
    CHECK (
      application_idempotency_key =
        pg_catalog.btrim(application_idempotency_key)
      AND application_idempotency_key <> ''
      AND pg_catalog.char_length(application_idempotency_key) <= 200
    ),
  CONSTRAINT payments_provider_checkout_session_id_valid
    CHECK (
      provider_checkout_session_id IS NULL
      OR (
        provider_checkout_session_id =
          pg_catalog.btrim(provider_checkout_session_id)
        AND provider_checkout_session_id <> ''
        AND pg_catalog.char_length(provider_checkout_session_id) <= 255
      )
    ),
  CONSTRAINT payments_provider_payment_id_valid
    CHECK (
      provider_payment_id IS NULL
      OR (
        provider_payment_id = pg_catalog.btrim(provider_payment_id)
        AND provider_payment_id <> ''
        AND pg_catalog.char_length(provider_payment_id) <= 255
      )
    ),
  CONSTRAINT payments_status_valid
    CHECK (
      status IN (
        'created',
        'pending',
        'paid',
        'failed',
        'cancelled',
        'refunded',
        'partially_refunded',
        'disputed'
      )
    ),
  CONSTRAINT payments_paid_at_consistent
    CHECK (
      (status IN ('paid', 'refunded', 'partially_refunded', 'disputed'))
      = (paid_at IS NOT NULL)
    ),
  CONSTRAINT payments_idempotency_key_unique
    UNIQUE (application_idempotency_key)
);

CREATE UNIQUE INDEX payments_provider_checkout_session_unique
  ON public.payments (provider, provider_checkout_session_id)
  WHERE provider_checkout_session_id IS NOT NULL;

CREATE UNIQUE INDEX payments_provider_payment_unique
  ON public.payments (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE INDEX payments_owner_status_created_idx
  ON public.payments (user_id, status, created_at DESC);

CREATE TABLE public.payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL
    REFERENCES public.payments (id)
    ON DELETE RESTRICT,
  provider text NOT NULL,
  provider_refund_id text,
  amount_minor bigint NOT NULL,
  status text NOT NULL DEFAULT 'created',
  reason_code text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT payment_refunds_provider_valid
    CHECK (
      provider = pg_catalog.btrim(provider)
      AND provider ~ '^[a-z][a-z0-9_-]{0,63}$'
    ),
  CONSTRAINT payment_refunds_provider_refund_id_valid
    CHECK (
      provider_refund_id IS NULL
      OR (
        provider_refund_id = pg_catalog.btrim(provider_refund_id)
        AND provider_refund_id <> ''
        AND pg_catalog.char_length(provider_refund_id) <= 255
      )
    ),
  CONSTRAINT payment_refunds_amount_positive
    CHECK (amount_minor > 0),
  CONSTRAINT payment_refunds_status_valid
    CHECK (status IN ('created', 'pending', 'succeeded', 'failed', 'cancelled')),
  CONSTRAINT payment_refunds_reason_code_valid
    CHECK (
      reason_code IS NULL
      OR (
        reason_code = pg_catalog.btrim(reason_code)
        AND reason_code <> ''
        AND pg_catalog.char_length(reason_code) <= 80
      )
    )
);

CREATE UNIQUE INDEX payment_refunds_provider_id_unique
  ON public.payment_refunds (provider, provider_refund_id)
  WHERE provider_refund_id IS NOT NULL;

CREATE INDEX payment_refunds_payment_status_idx
  ON public.payment_refunds (payment_id, status);

CREATE FUNCTION private.validate_payment_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_existing_refunds bigint;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.payment_id IS DISTINCT FROM OLD.payment_id THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'refund_payment_cannot_change';
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.status = 'succeeded'
     AND (
       NEW.status IS DISTINCT FROM OLD.status
       OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
       OR NEW.provider IS DISTINCT FROM OLD.provider
       OR NEW.provider_refund_id IS DISTINCT FROM OLD.provider_refund_id
       OR NEW.reason_code IS DISTINCT FROM OLD.reason_code
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'successful_refund_is_immutable';
  END IF;

  SELECT payment.*
  INTO v_payment
  FROM public.payments AS payment
  WHERE payment.id = NEW.payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'refund_payment_not_found';
  END IF;

  IF v_payment.provider IS DISTINCT FROM NEW.provider THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'refund_provider_must_match_payment';
  END IF;

  IF NEW.status = 'succeeded' THEN
    IF v_payment.paid_at IS NULL THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'refund_requires_successful_payment';
    END IF;

    SELECT COALESCE(pg_catalog.sum(refund.amount_minor), 0)
    INTO v_existing_refunds
    FROM public.payment_refunds AS refund
    WHERE refund.payment_id = NEW.payment_id
      AND refund.status = 'succeeded'
      AND refund.id IS DISTINCT FROM NEW.id;

    IF v_existing_refunds + NEW.amount_minor > v_payment.amount_minor THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'refund_total_exceeds_captured_amount';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.validate_payment_refund()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payment_refunds_validate_total
BEFORE INSERT OR UPDATE OF payment_id, provider, amount_minor, status
ON public.payment_refunds
FOR EACH ROW
EXECUTE FUNCTION private.validate_payment_refund();

CREATE TRIGGER payment_refunds_set_updated_at
BEFORE UPDATE ON public.payment_refunds
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

CREATE FUNCTION private.refresh_payment_refund_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_payment_id uuid := NEW.payment_id;
  v_payment public.payments%ROWTYPE;
  v_successful_refunds bigint;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.amount_minor IS NOT DISTINCT FROM OLD.amount_minor
  THEN
    RETURN NEW;
  END IF;

  SELECT payment.*
  INTO v_payment
  FROM public.payments AS payment
  WHERE payment.id = v_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'refund_payment_not_found';
  END IF;

  SELECT COALESCE(pg_catalog.sum(refund.amount_minor), 0)
  INTO v_successful_refunds
  FROM public.payment_refunds AS refund
  WHERE refund.payment_id = v_payment_id
    AND refund.status = 'succeeded';

  IF v_payment.status <> 'disputed' AND v_payment.paid_at IS NOT NULL THEN
    UPDATE public.payments AS payment
    SET status = CASE
      WHEN v_successful_refunds >= v_payment.amount_minor THEN 'refunded'
      WHEN v_successful_refunds > 0 THEN 'partially_refunded'
      ELSE 'paid'
    END
    WHERE payment.id = v_payment_id
      AND payment.status IS DISTINCT FROM CASE
        WHEN v_successful_refunds >= v_payment.amount_minor THEN 'refunded'
        WHEN v_successful_refunds > 0 THEN 'partially_refunded'
        ELSE 'paid'
      END;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.refresh_payment_refund_status()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payment_refunds_refresh_payment_status
AFTER INSERT OR UPDATE OF status, amount_minor
ON public.payment_refunds
FOR EACH ROW
EXECUTE FUNCTION private.refresh_payment_refund_status();

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_kind text NOT NULL,
  action_type text NOT NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  reason_code text,
  member_message text,
  internal_notes text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT audit_log_actor_kind_valid
    CHECK (actor_kind IN ('member', 'admin', 'system')),
  CONSTRAINT audit_log_action_type_valid
    CHECK (
      action_type = pg_catalog.btrim(action_type)
      AND action_type ~ '^[a-z][a-z0-9_]{0,79}$'
    ),
  CONSTRAINT audit_log_target_type_valid
    CHECK (
      target_type = pg_catalog.btrim(target_type)
      AND target_type ~ '^[a-z][a-z0-9_]{0,79}$'
    ),
  CONSTRAINT audit_log_reason_code_valid
    CHECK (
      reason_code IS NULL
      OR (
        reason_code = pg_catalog.btrim(reason_code)
        AND reason_code <> ''
        AND pg_catalog.char_length(reason_code) <= 80
      )
    ),
  CONSTRAINT audit_log_member_message_valid
    CHECK (
      member_message IS NULL
      OR pg_catalog.char_length(member_message) <= 2000
    ),
  CONSTRAINT audit_log_internal_notes_valid
    CHECK (
      internal_notes IS NULL
      OR pg_catalog.char_length(internal_notes) <= 4000
    )
);

CREATE INDEX audit_log_target_created_idx
  ON public.audit_log (target_type, target_id, created_at DESC);

CREATE INDEX audit_log_actor_created_idx
  ON public.audit_log (actor_user_id, created_at DESC)
  WHERE actor_user_id IS NOT NULL;

CREATE FUNCTION private.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = 'audit_log_is_append_only';
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_audit_log_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER audit_log_reject_update_delete
BEFORE UPDATE OR DELETE ON public.audit_log
FOR EACH ROW
EXECUTE FUNCTION private.prevent_audit_log_mutation();

CREATE FUNCTION private.audit_payment_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN (
      'paid',
      'partially_refunded',
      'refunded',
      'disputed'
    ) THEN
      RETURN NEW;
    END IF;
  ELSIF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.audit_log (
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code
  )
  VALUES (
    'system',
    'payment_status_changed',
    'payment',
    NEW.id,
    NEW.status
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.audit_payment_status_change()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payments_audit_status_change
AFTER INSERT OR UPDATE OF status ON public.payments
FOR EACH ROW
EXECUTE FUNCTION private.audit_payment_status_change();

CREATE FUNCTION private.audit_payment_refund_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_log (
      actor_kind,
      action_type,
      target_type,
      target_id,
      reason_code
    )
    VALUES (
      'system',
      'payment_refund_action',
      'payment',
      NEW.payment_id,
      NEW.reason_code
    );
  ELSIF NEW.status IS DISTINCT FROM OLD.status
        AND NEW.status = 'succeeded'
  THEN
    INSERT INTO public.audit_log (
      actor_kind,
      action_type,
      target_type,
      target_id,
      reason_code
    )
    VALUES (
      'system',
      'payment_refund_confirmed',
      'payment',
      NEW.payment_id,
      NEW.reason_code
    );
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.audit_payment_refund_event()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payment_refunds_audit_event
AFTER INSERT OR UPDATE OF status ON public.payment_refunds
FOR EACH ROW
EXECUTE FUNCTION private.audit_payment_refund_event();

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.payments,
  public.payment_refunds,
  public.audit_log
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT (
  id,
  user_id,
  payment_type,
  amount_minor,
  currency,
  status,
  paid_at,
  created_at,
  updated_at
)
  ON TABLE public.payments
  TO authenticated;

GRANT SELECT (
  id,
  payment_id,
  amount_minor,
  status,
  reason_code,
  created_at,
  updated_at
)
  ON TABLE public.payment_refunds
  TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.payments TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payment_refunds TO service_role;
REVOKE DELETE ON TABLE
  public.payments,
  public.payment_refunds,
  public.audit_log
FROM service_role;

CREATE POLICY payments_select_own
ON public.payments
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY payment_refunds_select_own
ON public.payment_refunds
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.payments AS payment
    WHERE payment.id = payment_id
      AND payment.user_id = (SELECT auth.uid())
  )
);

COMMENT ON TABLE public.payments IS
  'Provider-neutral registration payment attempts; payment credentials are never stored.';
COMMENT ON TABLE public.payment_refunds IS
  'Individual provider refund events; successful cumulative refunds are checked under a payment-row lock.';
COMMENT ON TABLE public.audit_log IS
  'Append-only audit events. Member-facing messages and internal notes are stored separately.';

COMMIT;
