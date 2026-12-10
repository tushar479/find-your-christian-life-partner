BEGIN;

CREATE FUNCTION public.request_own_account_deletion()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_status public.account_status;
  v_deleted_at timestamptz;
  v_email_confirmed boolean;
  v_amr jsonb := auth.jwt() -> 'amr';
  v_password_auth_epoch bigint;
  v_now_epoch bigint :=
    pg_catalog.floor(
      pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
    )::bigint;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_access_required';
  END IF;

  SELECT pg_catalog.max(
    CASE
      WHEN method_entry.value ->> 'timestamp' ~ '^[0-9]{1,12}$'
        THEN (method_entry.value ->> 'timestamp')::bigint
    END
  )
  INTO v_password_auth_epoch
  FROM pg_catalog.jsonb_array_elements(
    CASE
      WHEN pg_catalog.jsonb_typeof(v_amr) = 'array' THEN v_amr
      ELSE '[]'::jsonb
    END
  ) AS method_entry(value)
  WHERE method_entry.value ->> 'method' = 'password';

  IF v_password_auth_epoch IS NULL
     OR v_password_auth_epoch > v_now_epoch
     OR v_password_auth_epoch < v_now_epoch - 300
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'recent_authentication_required';
  END IF;

  SELECT
    account.role,
    account.account_status,
    account.deleted_at,
    auth_account.email_confirmed_at IS NOT NULL
  INTO
    v_role,
    v_status,
    v_deleted_at,
    v_email_confirmed
  FROM public.users AS account
  JOIN auth.users AS auth_account ON auth_account.id = account.id
  WHERE account.id = v_user_id
  FOR UPDATE OF account;

  IF NOT FOUND
     OR v_role <> 'member'::public.user_role
     OR v_deleted_at IS NOT NULL
     OR NOT COALESCE(v_email_confirmed, false)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_access_required';
  END IF;

  IF v_status = 'deletion_requested'::public.account_status THEN
    RETURN 'already_requested';
  END IF;

  IF v_status NOT IN (
    'pending'::public.account_status,
    'active'::public.account_status,
    'suspended'::public.account_status
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_deletion_request_unavailable';
  END IF;

  UPDATE public.users AS account
  SET
    account_status = 'deletion_requested'::public.account_status,
    updated_at = pg_catalog.now()
  WHERE account.id = v_user_id;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code,
    member_message
  )
  VALUES (
    v_user_id,
    'member',
    'member_deletion_requested',
    'member',
    v_user_id,
    'member_requested_deletion',
    'The member requested account deletion.'
  );

  RETURN 'requested';
END;
$function$;

REVOKE ALL ON FUNCTION public.request_own_account_deletion()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_own_account_deletion()
  TO authenticated;

COMMENT ON FUNCTION public.request_own_account_deletion() IS
  'Marks the authenticated, confirmed member account deletion_requested and appends one audit event; does not delete data or alter payment and membership history.';

COMMIT;
