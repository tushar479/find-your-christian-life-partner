BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE private.platform_owner (
  singleton_id smallint PRIMARY KEY DEFAULT 1,
  owner_user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT platform_owner_singleton CHECK (singleton_id = 1)
);

CREATE TABLE private.admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  normalized_email text NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.users (id) ON DELETE RESTRICT,
  accepted_at timestamptz,
  accepted_by uuid REFERENCES public.users (id) ON DELETE RESTRICT,
  CONSTRAINT admin_invitations_email_valid
    CHECK (
      normalized_email = pg_catalog.lower(pg_catalog.btrim(normalized_email))
      AND normalized_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
      AND pg_catalog.char_length(normalized_email) <= 320
    ),
  CONSTRAINT admin_invitations_hash_valid
    CHECK (pg_catalog.octet_length(token_hash) = 32),
  CONSTRAINT admin_invitations_expiry_valid
    CHECK (expires_at > created_at),
  CONSTRAINT admin_invitations_revocation_consistent
    CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
  CONSTRAINT admin_invitations_acceptance_consistent
    CHECK ((accepted_at IS NULL) = (accepted_by IS NULL)),
  CONSTRAINT admin_invitations_terminal_state_exclusive
    CHECK (revoked_at IS NULL OR accepted_at IS NULL)
);

CREATE INDEX admin_invitations_email_expiry_idx
  ON private.admin_invitations (normalized_email, expires_at);

CREATE TABLE private.admin_operation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  actor_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  target_user_id uuid REFERENCES public.users (id) ON DELETE RESTRICT,
  invitation_id uuid REFERENCES private.admin_invitations (id) ON DELETE RESTRICT,
  invited_email text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT admin_operation_history_event_valid
    CHECK (event_type IN (
      'owner_bootstrapped',
      'invitation_created',
      'invitation_revoked',
      'invitation_accepted',
      'administrator_revoked'
    )),
  CONSTRAINT admin_operation_history_email_valid
    CHECK (
      invited_email IS NULL
      OR (
        invited_email = pg_catalog.lower(pg_catalog.btrim(invited_email))
        AND pg_catalog.char_length(invited_email) <= 320
      )
    ),
  CONSTRAINT admin_operation_history_reason_valid
    CHECK (reason IS NULL OR pg_catalog.char_length(reason) <= 2000)
);

CREATE INDEX admin_operation_history_target_idx
  ON private.admin_operation_history (target_user_id, created_at DESC, id DESC);
CREATE INDEX admin_operation_history_created_idx
  ON private.admin_operation_history (created_at DESC, id DESC);

CREATE TABLE private.member_admin_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  action_type text NOT NULL,
  previous_account_status public.account_status NOT NULL,
  resulting_account_status public.account_status NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT member_admin_history_action_valid
    CHECK (action_type IN ('member_suspended', 'member_reactivated')),
  CONSTRAINT member_admin_history_reason_valid
    CHECK (
      reason = pg_catalog.btrim(reason)
      AND reason ~ '[^[:space:]]'
      AND pg_catalog.char_length(reason) <= 2000
    )
);

CREATE INDEX member_admin_history_member_idx
  ON private.member_admin_history (member_user_id, created_at DESC, id DESC);

CREATE TABLE private.payment_country_mismatch_reviews (
  payment_id uuid PRIMARY KEY
    REFERENCES public.payments (id) ON DELETE RESTRICT,
  membership_price_quote_id uuid NOT NULL
    REFERENCES private.membership_price_quotes (id) ON DELETE RESTRICT,
  quote_country_code text NOT NULL
    REFERENCES private.iso_3166_1_alpha2 (country_code) ON DELETE RESTRICT,
  verified_country_code text NOT NULL
    REFERENCES private.iso_3166_1_alpha2 (country_code) ON DELETE RESTRICT,
  country_verified_at timestamptz NOT NULL,
  provider_payment_reference text,
  quote_amount_minor bigint NOT NULL,
  quote_currency text NOT NULL,
  review_status text NOT NULL,
  reviewer_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT payment_country_mismatch_countries_differ
    CHECK (quote_country_code <> verified_country_code),
  CONSTRAINT payment_country_mismatch_reference_valid
    CHECK (
      provider_payment_reference IS NULL
      OR (
        provider_payment_reference = pg_catalog.btrim(provider_payment_reference)
        AND provider_payment_reference <> ''
        AND pg_catalog.char_length(provider_payment_reference) <= 255
      )
    ),
  CONSTRAINT payment_country_mismatch_amount_valid
    CHECK (quote_amount_minor > 0),
  CONSTRAINT payment_country_mismatch_currency_valid
    CHECK (quote_currency ~ '^[A-Z]{3}$'),
  CONSTRAINT payment_country_mismatch_status_valid
    CHECK (review_status IN (
      'pending',
      'additional_info_required',
      'refund_recommended',
      'closed'
    )),
  CONSTRAINT payment_country_mismatch_reason_valid
    CHECK (
      reason = pg_catalog.btrim(reason)
      AND reason ~ '[^[:space:]]'
      AND pg_catalog.char_length(reason) <= 2000
    )
);

CREATE INDEX payment_country_mismatch_reviews_status_idx
  ON private.payment_country_mismatch_reviews (
    review_status,
    reviewed_at DESC,
    payment_id
  );

ALTER TABLE private.platform_owner ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.admin_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.admin_operation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_admin_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.payment_country_mismatch_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  private.platform_owner,
  private.admin_invitations,
  private.admin_operation_history,
  private.member_admin_history,
  private.payment_country_mismatch_reviews
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.prevent_f3_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = 'f3_history_is_append_only';
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_f3_append_only_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER platform_owner_identity_immutable
BEFORE UPDATE OR DELETE ON private.platform_owner
FOR EACH ROW
EXECUTE FUNCTION private.prevent_f3_append_only_mutation();

CREATE TRIGGER admin_operation_history_immutable
BEFORE UPDATE OR DELETE ON private.admin_operation_history
FOR EACH ROW
EXECUTE FUNCTION private.prevent_f3_append_only_mutation();

CREATE TRIGGER member_admin_history_immutable
BEFORE UPDATE OR DELETE ON private.member_admin_history
FOR EACH ROW
EXECUTE FUNCTION private.prevent_f3_append_only_mutation();

CREATE FUNCTION private.prevent_payment_country_evidence_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.payment_id IS DISTINCT FROM OLD.payment_id
     OR NEW.membership_price_quote_id
          IS DISTINCT FROM OLD.membership_price_quote_id
     OR NEW.quote_country_code IS DISTINCT FROM OLD.quote_country_code
     OR NEW.verified_country_code IS DISTINCT FROM OLD.verified_country_code
     OR NEW.country_verified_at IS DISTINCT FROM OLD.country_verified_at
     OR NEW.provider_payment_reference
          IS DISTINCT FROM OLD.provider_payment_reference
     OR NEW.quote_amount_minor IS DISTINCT FROM OLD.quote_amount_minor
     OR NEW.quote_currency IS DISTINCT FROM OLD.quote_currency
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'payment_country_review_evidence_is_immutable';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_payment_country_evidence_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER payment_country_review_evidence_immutable
BEFORE UPDATE ON private.payment_country_mismatch_reviews
FOR EACH ROW
EXECUTE FUNCTION private.prevent_payment_country_evidence_mutation();

CREATE FUNCTION private.f3_active_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.users AS account
      WHERE account.id = p_user_id
        AND account.role = 'admin'::public.user_role
        AND account.account_status = 'active'::public.account_status
        AND account.deleted_at IS NULL
    );
$function$;

CREATE FUNCTION private.f3_active_owner(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.f3_active_admin(p_user_id)
    AND EXISTS (
      SELECT 1
      FROM private.platform_owner AS owner_identity
      WHERE owner_identity.singleton_id = 1
        AND owner_identity.owner_user_id = p_user_id
    );
$function$;

REVOKE ALL ON FUNCTION private.f3_active_admin(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.f3_active_owner(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.bootstrap_platform_owner(p_owner_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'service_role_required';
  END IF;

  IF p_owner_user_id IS NULL
     OR NOT private.f3_active_admin(p_owner_user_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'active_admin_required_for_owner_bootstrap';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM private.platform_owner AS owner_identity
    WHERE owner_identity.singleton_id = 1
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'platform_owner_bootstrap_already_completed';
  END IF;

  INSERT INTO private.platform_owner (singleton_id, owner_user_id)
  VALUES (1, p_owner_user_id);

  INSERT INTO private.admin_operation_history (
    event_type,
    actor_user_id,
    target_user_id,
    reason
  )
  VALUES (
    'owner_bootstrapped',
    p_owner_user_id,
    p_owner_user_id,
    'One-time platform owner bootstrap'
  );

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code
  )
  VALUES (
    p_owner_user_id,
    'admin',
    'platform_owner_bootstrapped',
    'platform_owner',
    p_owner_user_id,
    'one_time_bootstrap'
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.bootstrap_platform_owner(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_platform_owner(uuid) TO service_role;

CREATE FUNCTION public.is_current_user_platform_owner()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'authenticated_user_required';
  END IF;

  RETURN private.f3_active_owner(v_user_id);
END;
$function$;

CREATE FUNCTION public.admin_list_administrators(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  admin_user_id uuid,
  email text,
  account_status text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_search text := NULLIF(pg_catalog.lower(pg_catalog.btrim(p_search)), '');
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
     OR (p_search IS NOT NULL AND (
       p_search <> pg_catalog.btrim(p_search)
       OR pg_catalog.char_length(p_search) > 200
       OR p_search ~ '[[:cntrl:]]'
     ))
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'admin_page_invalid';
  END IF;

  RETURN QUERY
  SELECT account.id, auth_account.email::text, account.account_status::text,
         account.created_at, auth_account.last_sign_in_at
  FROM public.users AS account
  JOIN auth.users AS auth_account ON auth_account.id = account.id
  WHERE account.role = 'admin'::public.user_role
    AND (v_search IS NULL OR pg_catalog.lower(auth_account.email) LIKE
      '%' || v_search || '%')
  ORDER BY account.created_at DESC, account.id
  LIMIT p_limit OFFSET p_offset;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'administrator_listed', 'administrator_list',
    v_actor_id, 'owner_review'
  );
END;
$function$;

CREATE FUNCTION public.create_admin_invitation(
  p_email text,
  p_token_hash bytea,
  p_expires_at timestamptz
)
RETURNS TABLE (
  invitation_id uuid,
  normalized_email text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_email text := pg_catalog.lower(pg_catalog.btrim(p_email));
  v_invitation_id uuid;
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_email IS NULL
     OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     OR pg_catalog.char_length(v_email) > 320
     OR p_token_hash IS NULL
     OR pg_catalog.octet_length(p_token_hash) <> 32
     OR p_expires_at IS NULL
     OR p_expires_at <= pg_catalog.statement_timestamp()
     OR p_expires_at > pg_catalog.statement_timestamp() + INTERVAL '30 days'
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'admin_invitation_invalid';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('admin-invitation:' || v_email, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM auth.users AS auth_account
    JOIN public.users AS account ON account.id = auth_account.id
    WHERE pg_catalog.lower(pg_catalog.btrim(auth_account.email)) = v_email
      AND account.role = 'admin'::public.user_role
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'administrator_already_exists';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM private.admin_invitations AS invitation
    WHERE invitation.normalized_email = v_email
      AND invitation.revoked_at IS NULL
      AND invitation.accepted_at IS NULL
      AND invitation.expires_at > pg_catalog.statement_timestamp()
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'active_invitation_already_exists';
  END IF;

  INSERT INTO private.admin_invitations (
    normalized_email, token_hash, invited_by, expires_at
  )
  VALUES (v_email, p_token_hash, v_actor_id, p_expires_at)
  RETURNING id INTO v_invitation_id;

  INSERT INTO private.admin_operation_history (
    event_type, actor_user_id, invitation_id, invited_email
  )
  VALUES ('invitation_created', v_actor_id, v_invitation_id, v_email);

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'admin_invitation_created', 'admin_invitation',
    v_invitation_id, 'owner_invitation'
  );

  RETURN QUERY SELECT v_invitation_id, v_email, p_expires_at;
END;
$function$;

CREATE FUNCTION public.revoke_admin_invitation(
  p_invitation_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_email text;
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_invitation_id IS NULL
     OR p_reason IS NULL
     OR p_reason <> pg_catalog.btrim(p_reason)
     OR p_reason !~ '[^[:space:]]'
     OR pg_catalog.char_length(p_reason) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invitation_revocation_invalid';
  END IF;

  UPDATE private.admin_invitations AS invitation
  SET revoked_at = pg_catalog.statement_timestamp(),
      revoked_by = v_actor_id
  WHERE invitation.id = p_invitation_id
    AND invitation.revoked_at IS NULL
    AND invitation.accepted_at IS NULL
    AND invitation.expires_at > pg_catalog.statement_timestamp()
  RETURNING invitation.normalized_email INTO v_email;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'active_invitation_not_found';
  END IF;

  INSERT INTO private.admin_operation_history (
    event_type, actor_user_id, invitation_id, invited_email, reason
  )
  VALUES (
    'invitation_revoked', v_actor_id, p_invitation_id, v_email, p_reason
  );

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id,
    reason_code, internal_notes
  )
  VALUES (
    v_actor_id, 'admin', 'admin_invitation_revoked', 'admin_invitation',
    p_invitation_id, 'owner_revocation', p_reason
  );

  RETURN true;
END;
$function$;

CREATE FUNCTION public.list_admin_invitations(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  invitation_id uuid,
  normalized_email text,
  invitation_status text,
  created_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  accepted_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'admin_invitation_page_invalid';
  END IF;

  RETURN QUERY
  SELECT invitation.id,
         invitation.normalized_email,
         CASE
           WHEN invitation.revoked_at IS NOT NULL THEN 'revoked'
           WHEN invitation.accepted_at IS NOT NULL THEN 'accepted'
           WHEN invitation.expires_at <= pg_catalog.statement_timestamp()
             THEN 'expired'
           ELSE 'pending'
         END,
         invitation.created_at,
         invitation.expires_at,
         invitation.revoked_at,
         invitation.accepted_at
  FROM private.admin_invitations AS invitation
  ORDER BY invitation.created_at DESC, invitation.id DESC
  LIMIT p_limit OFFSET p_offset;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'admin_invitations_listed',
    'admin_invitation_list', v_actor_id, 'owner_review'
  );
END;
$function$;

CREATE FUNCTION public.accept_admin_invitation(
  p_token text,
  p_confirm_existing_member boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_invitation private.admin_invitations%ROWTYPE;
  v_account public.users%ROWTYPE;
  v_was_existing_member boolean := false;
  v_token_hash bytea;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'authenticated_user_required';
  END IF;

  IF p_token IS NULL
     OR pg_catalog.char_length(p_token) NOT BETWEEN 32 AND 256
     OR p_token !~ '^[A-Za-z0-9_-]+$'
     OR p_confirm_existing_member IS NULL
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'admin_invitation_invalid';
  END IF;

  SELECT pg_catalog.lower(pg_catalog.btrim(auth_account.email))
  INTO v_email
  FROM auth.users AS auth_account
  WHERE auth_account.id = v_user_id
    AND auth_account.email_confirmed_at IS NOT NULL;

  IF v_email IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'verified_email_required';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('admin-invitation:' || v_email, 0)
  );

  v_token_hash := extensions.digest(
    pg_catalog.convert_to(p_token, 'UTF8'),
    'sha256'
  );

  SELECT invitation.*
  INTO v_invitation
  FROM private.admin_invitations AS invitation
  WHERE invitation.token_hash = v_token_hash
  FOR UPDATE;

  IF NOT FOUND
     OR v_invitation.normalized_email <> v_email
     OR v_invitation.expires_at <= pg_catalog.statement_timestamp()
     OR v_invitation.revoked_at IS NOT NULL
     OR v_invitation.accepted_at IS NOT NULL
  THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'admin_invitation_unavailable';
  END IF;

  SELECT account.*
  INTO v_account
  FROM public.users AS account
  WHERE account.id = v_user_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_account.role <> 'member'::public.user_role
       OR v_account.account_status NOT IN (
         'active'::public.account_status,
         'pending'::public.account_status
       )
       OR v_account.deleted_at IS NOT NULL
       OR NOT p_confirm_existing_member
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'existing_member_promotion_requires_explicit_confirmation';
    END IF;
    v_was_existing_member := true;

    UPDATE public.users AS account
    SET role = 'admin'::public.user_role,
        account_status = 'active'::public.account_status
    WHERE account.id = v_user_id;
  ELSE
    INSERT INTO public.users (id, role, account_status)
    VALUES (
      v_user_id,
      'admin'::public.user_role,
      'active'::public.account_status
    );
  END IF;

  UPDATE private.admin_invitations AS invitation
  SET accepted_at = pg_catalog.statement_timestamp(),
      accepted_by = v_user_id
  WHERE invitation.id = v_invitation.id;

  INSERT INTO private.admin_operation_history (
    event_type, actor_user_id, target_user_id, invitation_id, invited_email,
    reason
  )
  VALUES (
    'invitation_accepted', v_user_id, v_user_id, v_invitation.id,
    v_invitation.normalized_email,
    CASE WHEN v_was_existing_member
      THEN 'Existing member explicitly confirmed administrator promotion'
      ELSE 'New administrator accepted invitation'
    END
  );

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_user_id, 'admin', 'admin_invitation_accepted', 'administrator',
    v_user_id,
    CASE WHEN v_was_existing_member
      THEN 'explicit_member_promotion'
      ELSE 'invitation_acceptance'
    END
  );

  RETURN v_user_id;
END;
$function$;

CREATE FUNCTION public.revoke_administrator(
  p_admin_user_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_admin_user_id IS NULL
     OR p_reason IS NULL
     OR p_reason <> pg_catalog.btrim(p_reason)
     OR p_reason !~ '[^[:space:]]'
     OR pg_catalog.char_length(p_reason) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'administrator_revocation_invalid';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM private.platform_owner AS owner_identity
    WHERE owner_identity.owner_user_id = p_admin_user_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'platform_owner_cannot_be_revoked';
  END IF;

  UPDATE public.users AS account
  SET role = 'member'::public.user_role
  WHERE account.id = p_admin_user_id
    AND account.role = 'admin'::public.user_role;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'administrator_not_found';
  END IF;

  INSERT INTO private.admin_operation_history (
    event_type, actor_user_id, target_user_id, reason
  )
  VALUES ('administrator_revoked', v_actor_id, p_admin_user_id, p_reason);

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id,
    reason_code, internal_notes
  )
  VALUES (
    v_actor_id, 'admin', 'administrator_revoked', 'administrator',
    p_admin_user_id, 'owner_revocation', p_reason
  );

  RETURN true;
END;
$function$;

CREATE FUNCTION public.list_admin_history(
  p_admin_user_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  history_id uuid,
  event_type text,
  actor_user_id uuid,
  target_user_id uuid,
  invitation_id uuid,
  invited_email text,
  reason text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_owner(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'owner_access_required';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'admin_history_page_invalid';
  END IF;

  RETURN QUERY
  SELECT history.id, history.event_type, history.actor_user_id,
         history.target_user_id, history.invitation_id,
         history.invited_email, history.reason, history.created_at
  FROM private.admin_operation_history AS history
  WHERE p_admin_user_id IS NULL
     OR history.target_user_id = p_admin_user_id
  ORDER BY history.created_at DESC, history.id DESC
  LIMIT p_limit OFFSET p_offset;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'administrator_history_viewed', 'administrator',
    COALESCE(p_admin_user_id, v_actor_id), 'owner_review'
  );
END;
$function$;

CREATE FUNCTION public.admin_search_members(
  p_search text DEFAULT NULL,
  p_account_status text DEFAULT NULL,
  p_profile_status text DEFAULT NULL,
  p_membership_status text DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25
)
RETURNS TABLE (
  member_user_id uuid,
  account_status text,
  profile_status text,
  display_first_name text,
  country_code text,
  created_at timestamptz,
  membership_status text,
  membership_starts_at timestamptz,
  membership_expires_at timestamptz,
  deletion_requested boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_search text := NULLIF(pg_catalog.lower(pg_catalog.btrim(p_search)), '');
  v_now timestamptz := pg_catalog.statement_timestamp();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000
     OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100
     OR (p_account_status IS NOT NULL AND p_account_status NOT IN (
       'pending', 'active', 'suspended', 'deletion_requested', 'deleted'
     ))
     OR (p_profile_status IS NOT NULL AND p_profile_status NOT IN (
       'draft', 'incomplete', 'payment_pending', 'under_review',
       'changes_required', 'approved', 'rejected', 'suspended', 'none'
     ))
     OR (p_membership_status IS NOT NULL AND p_membership_status NOT IN (
       'active', 'scheduled', 'expired', 'inactive', 'none'
     ))
     OR (p_search IS NOT NULL AND (
       p_search <> pg_catalog.btrim(p_search)
       OR pg_catalog.char_length(p_search) > 200
       OR p_search ~ '[[:cntrl:]]'
     ))
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_search_invalid';
  END IF;

  RETURN QUERY
  SELECT account.id, account.account_status::text,
         profile.profile_status::text, profile.display_first_name,
         profile.country_code, account.created_at,
         CASE
           WHEN private.is_active_paid_member(account.id) THEN 'active'
           WHEN latest_membership.starts_at > v_now THEN 'scheduled'
           WHEN latest_membership.id IS NOT NULL
             AND latest_membership.expires_at <= v_now THEN 'expired'
           WHEN latest_membership.id IS NOT NULL THEN 'inactive'
           ELSE 'none'
         END::text,
         latest_membership.starts_at,
         latest_membership.expires_at,
         account.account_status = 'deletion_requested'::public.account_status
  FROM public.users AS account
  LEFT JOIN public.profiles AS profile ON profile.user_id = account.id
  LEFT JOIN LATERAL (
    SELECT membership.id, membership.starts_at, membership.expires_at
    FROM private.memberships AS membership
    WHERE membership.user_id = account.id
    ORDER BY membership.starts_at DESC, membership.id DESC
    LIMIT 1
  ) AS latest_membership ON true
  WHERE account.role = 'member'::public.user_role
    AND (p_account_status IS NULL OR account.account_status::text = p_account_status)
    AND (
      p_profile_status IS NULL
      OR COALESCE(profile.profile_status::text, 'none') = p_profile_status
    )
    AND (
      p_membership_status IS NULL
      OR CASE
        WHEN private.is_active_paid_member(account.id) THEN 'active'
        WHEN latest_membership.starts_at > v_now THEN 'scheduled'
        WHEN latest_membership.id IS NOT NULL
          AND latest_membership.expires_at <= v_now THEN 'expired'
        WHEN latest_membership.id IS NOT NULL THEN 'inactive'
        ELSE 'none'
      END = p_membership_status
    )
    AND (
      v_search IS NULL
      OR pg_catalog.lower(account.id::text) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(profile.display_first_name, ''))
           LIKE '%' || v_search || '%'
    )
  ORDER BY account.created_at DESC, account.id
  LIMIT p_page_size
  OFFSET ((p_page - 1) * p_page_size);

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'member_search', 'member_search', v_actor_id,
    COALESCE(p_account_status, 'all_statuses')
  );
END;
$function$;

CREATE FUNCTION public.admin_get_member_details(p_member_user_id uuid)
RETURNS TABLE (
  member_user_id uuid,
  account_status text,
  profile_status text,
  display_first_name text,
  country_code text,
  created_at timestamptz,
  updated_at timestamptz,
  membership_status text,
  membership_starts_at timestamptz,
  membership_expires_at timestamptz,
  deletion_requested boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.statement_timestamp();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_member_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_id_required';
  END IF;

  RETURN QUERY
  SELECT account.id, account.account_status::text,
         profile.profile_status::text, profile.display_first_name,
         profile.country_code, account.created_at, account.updated_at,
         CASE
           WHEN private.is_active_paid_member(account.id) THEN 'active'
           WHEN latest_membership.starts_at > v_now THEN 'scheduled'
           WHEN latest_membership.id IS NOT NULL
             AND latest_membership.expires_at <= v_now THEN 'expired'
           WHEN latest_membership.id IS NOT NULL THEN 'inactive'
           ELSE 'none'
         END::text,
         latest_membership.starts_at,
         latest_membership.expires_at,
         account.account_status = 'deletion_requested'::public.account_status
  FROM public.users AS account
  LEFT JOIN public.profiles AS profile ON profile.user_id = account.id
  LEFT JOIN LATERAL (
    SELECT membership.id, membership.starts_at, membership.expires_at
    FROM private.memberships AS membership
    WHERE membership.user_id = account.id
    ORDER BY membership.starts_at DESC, membership.id DESC
    LIMIT 1
  ) AS latest_membership ON true
  WHERE account.id = p_member_user_id
    AND account.role = 'member'::public.user_role;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'member_not_found';
  END IF;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'member_details_viewed', 'member',
    p_member_user_id, 'admin_review'
  );
END;
$function$;

CREATE FUNCTION public.admin_get_member_history(
  p_member_user_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  history_id uuid,
  action_type text,
  previous_account_status text,
  resulting_account_status text,
  reason text,
  actor_user_id uuid,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_member_user_id IS NULL
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
     OR NOT EXISTS (
       SELECT 1
       FROM public.users AS account
       WHERE account.id = p_member_user_id
         AND account.role = 'member'::public.user_role
     )
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_history_invalid';
  END IF;

  RETURN QUERY
  SELECT history.history_id, history.action_type,
         history.previous_account_status, history.resulting_account_status,
         history.reason, history.actor_user_id, history.created_at
  FROM (
    SELECT member_history.id AS history_id,
           member_history.action_type,
           member_history.previous_account_status::text
             AS previous_account_status,
           member_history.resulting_account_status::text
             AS resulting_account_status,
           member_history.reason,
           member_history.actor_user_id,
           member_history.created_at
    FROM private.member_admin_history AS member_history
    WHERE member_history.member_user_id = p_member_user_id

    UNION ALL

    SELECT audit.id,
           audit.action_type,
           NULL::text,
           NULL::text,
           COALESCE(audit.internal_notes, audit.reason_code),
           audit.actor_user_id,
           audit.created_at
    FROM public.audit_log AS audit
    WHERE (
      (
        audit.target_type IN ('member', 'profile')
        AND audit.target_id = p_member_user_id
      )
      OR (
        audit.target_type = 'payment'
        AND EXISTS (
          SELECT 1
          FROM public.payments AS payment
          WHERE payment.id = audit.target_id
            AND payment.user_id = p_member_user_id
        )
      )
    )
      AND audit.action_type NOT IN ('member_suspended', 'member_reactivated')
  ) AS history
  ORDER BY history.created_at DESC, history.history_id DESC
  LIMIT p_limit OFFSET p_offset;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'member_history_viewed', 'member',
    p_member_user_id, 'admin_review'
  );
END;
$function$;

CREATE FUNCTION public.admin_suspend_member(
  p_member_user_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_previous_status public.account_status;
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_member_user_id IS NULL
     OR p_reason IS NULL
     OR p_reason <> pg_catalog.btrim(p_reason)
     OR p_reason !~ '[^[:space:]]'
     OR pg_catalog.char_length(p_reason) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_suspension_invalid';
  END IF;

  SELECT account.account_status
  INTO v_previous_status
  FROM public.users AS account
  WHERE account.id = p_member_user_id
    AND account.role = 'member'::public.user_role
    AND account.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM private.platform_owner AS owner_identity
      WHERE owner_identity.owner_user_id = account.id
    )
  FOR UPDATE;

  IF NOT FOUND OR v_previous_status = 'suspended'::public.account_status THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'suspendable_member_not_found';
  END IF;

  UPDATE public.users AS account
  SET account_status = 'suspended'::public.account_status
  WHERE account.id = p_member_user_id;

  INSERT INTO private.member_admin_history (
    member_user_id, actor_user_id, action_type, previous_account_status,
    resulting_account_status, reason
  )
  VALUES (
    p_member_user_id, v_actor_id, 'member_suspended', v_previous_status,
    'suspended'::public.account_status, p_reason
  );

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id,
    reason_code, internal_notes
  )
  VALUES (
    v_actor_id, 'admin', 'member_suspended', 'member',
    p_member_user_id, 'admin_suspension', p_reason
  );

  RETURN true;
END;
$function$;

CREATE FUNCTION public.admin_reactivate_member(
  p_member_user_id uuid,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_previous_status public.account_status;
  v_restore_status public.account_status;
  v_latest_action text;
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_member_user_id IS NULL
     OR p_reason IS NULL
     OR p_reason <> pg_catalog.btrim(p_reason)
     OR p_reason !~ '[^[:space:]]'
     OR pg_catalog.char_length(p_reason) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_reactivation_invalid';
  END IF;

  SELECT account.account_status
  INTO v_previous_status
  FROM public.users AS account
  WHERE account.id = p_member_user_id
    AND account.role = 'member'::public.user_role
    AND account.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM private.platform_owner AS owner_identity
      WHERE owner_identity.owner_user_id = account.id
    )
  FOR UPDATE;

  IF NOT FOUND OR v_previous_status <> 'suspended'::public.account_status THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'suspended_member_not_found';
  END IF;

  SELECT history.previous_account_status, history.action_type
  INTO v_restore_status, v_latest_action
  FROM private.member_admin_history AS history
  WHERE history.member_user_id = p_member_user_id
  ORDER BY history.created_at DESC, history.id DESC
  LIMIT 1;

  IF v_restore_status IS NULL OR v_latest_action <> 'member_suspended' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_suspension_history_required';
  END IF;

  UPDATE public.users AS account
  SET account_status = v_restore_status
  WHERE account.id = p_member_user_id;

  INSERT INTO private.member_admin_history (
    member_user_id, actor_user_id, action_type, previous_account_status,
    resulting_account_status, reason
  )
  VALUES (
    p_member_user_id, v_actor_id, 'member_reactivated',
    'suspended'::public.account_status, v_restore_status, p_reason
  );

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id,
    reason_code, internal_notes
  )
  VALUES (
    v_actor_id, 'admin', 'member_reactivated', 'member',
    p_member_user_id, 'admin_reactivation', p_reason
  );

  RETURN true;
END;
$function$;

CREATE FUNCTION public.admin_list_payments(
  p_status text DEFAULT NULL,
  p_payment_type text DEFAULT NULL,
  p_membership_status text DEFAULT NULL,
  p_refund_status text DEFAULT NULL,
  p_dispute_status text DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_provider text DEFAULT NULL,
  p_start_date timestamptz DEFAULT NULL,
  p_end_date timestamptz DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_member_user_id uuid DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25
)
RETURNS TABLE (
  payment_id uuid,
  member_user_id uuid,
  provider text,
  checkout_session_id text,
  payment_intent_id text,
  payment_type text,
  amount_minor bigint,
  currency text,
  payment_status text,
  paid_at timestamptz,
  created_at timestamptz,
  refunded_amount_minor bigint,
  refund_statuses text[],
  dispute_statuses text[],
  membership_status text,
  quote_country_code text,
  verified_country_code text,
  country_verified_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_search text := NULLIF(pg_catalog.lower(pg_catalog.btrim(p_search)), '');
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000
     OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100
     OR (p_status IS NOT NULL AND p_status NOT IN (
       'created', 'pending', 'paid', 'failed', 'cancelled',
       'refunded', 'partially_refunded', 'disputed'
     ))
     OR (p_payment_type IS NOT NULL
       AND p_payment_type NOT IN ('registration', 'membership'))
     OR (p_membership_status IS NOT NULL AND p_membership_status NOT IN (
       'active', 'scheduled', 'expired', 'inactive', 'none'
     ))
     OR (p_refund_status IS NOT NULL AND p_refund_status NOT IN (
       'created', 'pending', 'succeeded', 'failed', 'cancelled'
     ))
     OR (p_dispute_status IS NOT NULL
       AND p_dispute_status NOT IN ('open', 'won', 'lost'))
     OR (p_currency IS NOT NULL AND p_currency !~ '^[A-Z]{3}$')
     OR (p_provider IS NOT NULL AND (
       p_provider <> pg_catalog.btrim(p_provider)
       OR p_provider !~ '^[a-z][a-z0-9_-]{0,63}$'
     ))
     OR (p_start_date IS NOT NULL AND p_end_date IS NOT NULL
       AND p_start_date >= p_end_date)
     OR (p_search IS NOT NULL AND (
       p_search <> pg_catalog.btrim(p_search)
       OR pg_catalog.char_length(p_search) > 200
       OR p_search ~ '[[:cntrl:]]'
     ))
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'payment_page_invalid';
  END IF;

  RETURN QUERY
  SELECT payment.id, payment.user_id, payment.provider,
         payment.provider_checkout_session_id, payment.provider_payment_id,
         payment.payment_type,
         payment.amount_minor, payment.currency, payment.status,
         payment.paid_at, payment.created_at,
         COALESCE(refund.total_amount, 0)::bigint,
         COALESCE(refund.statuses, ARRAY[]::text[]),
         COALESCE(dispute.statuses, ARRAY[]::text[]),
         CASE
           WHEN private.is_active_paid_member(payment.user_id) THEN 'active'
           WHEN membership.starts_at > pg_catalog.statement_timestamp() THEN 'scheduled'
           WHEN membership.id IS NOT NULL
             AND membership.expires_at <= pg_catalog.statement_timestamp()
             THEN 'expired'
           WHEN membership.id IS NOT NULL THEN 'inactive'
           ELSE 'none'
         END::text,
         quote.country_code,
         payment.provider_billing_country,
         payment.provider_billing_country_verified_at
  FROM public.payments AS payment
  LEFT JOIN private.membership_price_quotes AS quote
    ON quote.id = payment.membership_price_quote_id
  LEFT JOIN LATERAL (
    SELECT period.id, period.starts_at, period.expires_at
    FROM private.memberships AS period
    WHERE period.user_id = payment.user_id
    ORDER BY period.starts_at DESC, period.id DESC
    LIMIT 1
  ) AS membership ON true
  LEFT JOIN LATERAL (
    SELECT pg_catalog.sum(refund.amount_minor)
             FILTER (WHERE refund.status = 'succeeded') AS total_amount,
           pg_catalog.array_agg(DISTINCT refund.status ORDER BY refund.status)
             AS statuses
    FROM public.payment_refunds AS refund
    WHERE refund.payment_id = payment.id
  ) AS refund ON true
  LEFT JOIN LATERAL (
    SELECT pg_catalog.array_agg(DISTINCT dispute.status ORDER BY dispute.status)
             AS statuses
    FROM private.stripe_payment_disputes AS dispute
    WHERE dispute.payment_id = payment.id
  ) AS dispute ON true
  WHERE (p_status IS NULL OR payment.status = p_status)
    AND (p_payment_type IS NULL OR payment.payment_type = p_payment_type)
    AND (p_currency IS NULL OR payment.currency = p_currency)
    AND (p_provider IS NULL OR payment.provider = p_provider)
    AND (
      p_start_date IS NULL
      OR COALESCE(payment.paid_at, payment.created_at) >= p_start_date
    )
    AND (
      p_end_date IS NULL
      OR COALESCE(payment.paid_at, payment.created_at) < p_end_date
    )
    AND (
      v_search IS NULL
      OR pg_catalog.lower(payment.id::text) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(payment.user_id::text) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(payment.provider_checkout_session_id, ''))
           LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(payment.provider_payment_id, ''))
           LIKE '%' || v_search || '%'
    )
    AND (
      p_membership_status IS NULL
      OR CASE
        WHEN private.is_active_paid_member(payment.user_id) THEN 'active'
        WHEN membership.starts_at > pg_catalog.statement_timestamp()
          THEN 'scheduled'
        WHEN membership.id IS NOT NULL
          AND membership.expires_at <= pg_catalog.statement_timestamp()
          THEN 'expired'
        WHEN membership.id IS NOT NULL THEN 'inactive'
        ELSE 'none'
      END = p_membership_status
    )
    AND (
      p_refund_status IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.payment_refunds AS refund_filter
        WHERE refund_filter.payment_id = payment.id
          AND refund_filter.status = p_refund_status
      )
    )
    AND (
      p_dispute_status IS NULL
      OR EXISTS (
        SELECT 1
        FROM private.stripe_payment_disputes AS dispute_filter
        WHERE dispute_filter.payment_id = payment.id
          AND dispute_filter.status = p_dispute_status
      )
    )
    AND (p_member_user_id IS NULL OR payment.user_id = p_member_user_id)
  ORDER BY payment.created_at DESC, payment.id
  LIMIT p_page_size OFFSET ((p_page - 1) * p_page_size);

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'payment_listed', 'payment_search',
    COALESCE(p_member_user_id, v_actor_id),
    COALESCE(p_status, 'all_statuses')
  );
END;
$function$;

CREATE FUNCTION public.admin_get_payment_history(
  p_payment_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  event_id uuid,
  event_type text,
  actor_kind text,
  actor_user_id uuid,
  reason_code text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_payment_id IS NULL
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000
     OR NOT EXISTS (
       SELECT 1
       FROM public.payments AS payment
       WHERE payment.id = p_payment_id
     )
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'payment_history_invalid';
  END IF;

  RETURN QUERY
  SELECT audit.id, audit.action_type, audit.actor_kind,
         audit.actor_user_id, audit.reason_code, audit.created_at
  FROM public.audit_log AS audit
  WHERE audit.target_type = 'payment'
    AND audit.target_id = p_payment_id
  ORDER BY audit.created_at DESC, audit.id DESC
  LIMIT p_limit OFFSET p_offset;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'payment_history_viewed', 'payment_history',
    p_payment_id, 'admin_review'
  );
END;
$function$;

CREATE FUNCTION public.admin_list_country_mismatch_reviews(
  p_review_status text DEFAULT NULL,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 25
)
RETURNS TABLE (
  payment_id uuid,
  member_user_id uuid,
  membership_price_quote_id uuid,
  quote_country_code text,
  verified_country_code text,
  country_verified_at timestamptz,
  provider_payment_reference text,
  quote_amount_minor bigint,
  quote_currency text,
  amount_minor bigint,
  currency text,
  payment_status text,
  review_status text,
  reviewer_user_id uuid,
  reviewed_at timestamptz,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000
     OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100
     OR (p_review_status IS NOT NULL AND p_review_status NOT IN (
       'pending', 'additional_info_required', 'refund_recommended', 'closed'
     ))
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'country_review_page_invalid';
  END IF;

  RETURN QUERY
  SELECT payment.id, payment.user_id, quote.id, quote.country_code,
         payment.provider_billing_country,
         payment.provider_billing_country_verified_at,
         payment.provider_payment_id, quote.payable_amount_minor,
         quote.currency, payment.amount_minor, payment.currency,
         payment.status, COALESCE(review.review_status, 'pending'),
         review.reviewer_user_id, review.reviewed_at, review.reason
  FROM public.payments AS payment
  JOIN private.membership_price_quotes AS quote
    ON quote.id = payment.membership_price_quote_id
  LEFT JOIN private.payment_country_mismatch_reviews AS review
    ON review.payment_id = payment.id
  WHERE payment.provider_billing_country_verified_at IS NOT NULL
    AND payment.provider_billing_country IS NOT NULL
    AND quote.country_code IS DISTINCT FROM payment.provider_billing_country
    AND (p_review_status IS NULL OR
      COALESCE(review.review_status, 'pending') = p_review_status)
  ORDER BY COALESCE(review.reviewed_at, payment.created_at) DESC, payment.id
  LIMIT p_page_size OFFSET ((p_page - 1) * p_page_size);

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  )
  VALUES (
    v_actor_id, 'admin', 'country_mismatch_queue_viewed',
    'country_mismatch_queue', v_actor_id,
    COALESCE(p_review_status, 'all_statuses')
  );
END;
$function$;

CREATE FUNCTION public.admin_update_country_mismatch_review(
  p_payment_id uuid,
  p_review_status text,
  p_reason text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_payment public.payments%ROWTYPE;
  v_quote private.membership_price_quotes%ROWTYPE;
BEGIN
  IF v_actor_id IS NULL OR NOT private.f3_active_admin(v_actor_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_access_required';
  END IF;

  IF p_payment_id IS NULL
     OR p_review_status IS NULL
     OR p_review_status NOT IN (
       'pending', 'additional_info_required', 'refund_recommended', 'closed'
     )
     OR p_reason IS NULL
     OR p_reason <> pg_catalog.btrim(p_reason)
     OR p_reason !~ '[^[:space:]]'
     OR pg_catalog.char_length(p_reason) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'country_review_update_invalid';
  END IF;

  SELECT payment.*
  INTO v_payment
  FROM public.payments AS payment
  WHERE payment.id = p_payment_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'payment_not_found';
  END IF;

  SELECT quote.*
  INTO v_quote
  FROM private.membership_price_quotes AS quote
  WHERE quote.id = v_payment.membership_price_quote_id;

  IF NOT FOUND
     OR v_payment.provider_billing_country IS NULL
     OR v_payment.provider_billing_country_verified_at IS NULL
     OR v_quote.country_code = v_payment.provider_billing_country
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'country_mismatch_evidence_not_found';
  END IF;

  INSERT INTO private.payment_country_mismatch_reviews AS existing_review (
    payment_id,
    membership_price_quote_id,
    quote_country_code,
    verified_country_code,
    country_verified_at,
    provider_payment_reference,
    quote_amount_minor,
    quote_currency,
    review_status,
    reviewer_user_id,
    reviewed_at,
    reason
  )
  VALUES (
    v_payment.id,
    v_quote.id,
    v_quote.country_code,
    v_payment.provider_billing_country,
    v_payment.provider_billing_country_verified_at,
    v_payment.provider_payment_id,
    v_quote.payable_amount_minor,
    v_quote.currency,
    p_review_status,
    v_actor_id,
    pg_catalog.statement_timestamp(),
    p_reason
  )
  ON CONFLICT (payment_id) DO UPDATE
  SET review_status = EXCLUDED.review_status,
      reviewer_user_id = EXCLUDED.reviewer_user_id,
      reviewed_at = EXCLUDED.reviewed_at,
      reason = EXCLUDED.reason
  WHERE existing_review.membership_price_quote_id = EXCLUDED.membership_price_quote_id
    AND existing_review.quote_country_code = EXCLUDED.quote_country_code
    AND existing_review.verified_country_code = EXCLUDED.verified_country_code
    AND existing_review.country_verified_at = EXCLUDED.country_verified_at
    AND existing_review.provider_payment_reference
          IS NOT DISTINCT FROM EXCLUDED.provider_payment_reference
    AND existing_review.quote_amount_minor = EXCLUDED.quote_amount_minor
    AND existing_review.quote_currency = EXCLUDED.quote_currency;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'country_mismatch_evidence_changed';
  END IF;

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id,
    reason_code, internal_notes
  )
  VALUES (
    v_actor_id, 'admin', 'country_mismatch_review_updated',
    'payment', p_payment_id, p_review_status, p_reason
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.is_current_user_platform_owner()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.is_current_user_platform_owner()
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_administrators(text, integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_administrators(text, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.create_admin_invitation(text, bytea, timestamptz)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_admin_invitation(text, bytea, timestamptz)
  TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_admin_invitation(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_admin_invitation(uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.list_admin_invitations(integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_admin_invitations(integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.accept_admin_invitation(text, boolean)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.accept_admin_invitation(text, boolean)
  TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_administrator(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_administrator(uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.list_admin_history(uuid, integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_admin_history(uuid, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_search_members(
  text, text, text, text, integer, integer
)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_search_members(
  text, text, text, text, integer, integer
)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_member_details(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_member_details(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_member_history(uuid, integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_member_history(uuid, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_suspend_member(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_suspend_member(uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_reactivate_member(uuid, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reactivate_member(uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_payments(
  text, text, text, text, text, text, text, timestamptz, timestamptz,
  text, uuid, integer, integer
)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_payments(
  text, text, text, text, text, text, text, timestamptz, timestamptz,
  text, uuid, integer, integer
)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_country_mismatch_reviews(text, integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_country_mismatch_reviews(text, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_get_payment_history(uuid, integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_payment_history(uuid, integer, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_country_mismatch_review(uuid, text, text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_country_mismatch_review(uuid, text, text)
  TO authenticated;

COMMENT ON TABLE private.platform_owner IS
  'One-time platform owner identity. It is never seeded; only the service-role bootstrap RPC can insert the singleton.';
COMMENT ON TABLE private.admin_invitations IS
  'Single-use administrator invitations; only a SHA-256 token digest is stored. Raw delivery tokens are never returned or persisted.';
COMMENT ON TABLE private.payment_country_mismatch_reviews IS
  'Administrative review metadata with immutable snapshots of the original quote and verified billing-country evidence; never changes payment or membership records.';
COMMENT ON FUNCTION public.create_admin_invitation(text, bytea, timestamptz) IS
  'Owner-only hash registration; trusted application code must generate a 256-bit random token, hash it with SHA-256, and deliver it through a verified mail provider. No raw token is returned. Keep issuance disabled until that mail workflow exists.';
COMMENT ON FUNCTION public.accept_admin_invitation(text, boolean) IS
  'Atomically accepts a single-use invite only for the authenticated account with a matching confirmed email. Existing active or pending members require explicit confirmation; raw tokens are only accepted as input and never stored.';

COMMIT;
