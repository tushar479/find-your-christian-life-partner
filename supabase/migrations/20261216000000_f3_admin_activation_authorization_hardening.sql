BEGIN;

-- Recovery and lockout prevention:
-- This transaction verifies the fixed administrator below and aborts if any
-- identity, role, status, email-confirmation, deletion, function-security, or
-- grant precondition differs. It does not update the account or write an audit
-- event. A pending account requires separate verified authorization and a
-- separately reviewed forward-only change; do not broaden this migration.
-- After commit, verify the administrator helper before normal login. This
-- migration does not seed or bootstrap a platform owner. Other pending,
-- suspended, or deleted administrators remain unable to pass the hardened
-- helper and must be handled individually through authorized recovery.

DO $function_precondition$
DECLARE
  v_function_oid oid := pg_catalog.to_regprocedure(
    'public.is_current_user_admin()'
  )::oid;
BEGIN
  IF v_function_oid IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_proc AS proc
       WHERE proc.oid = v_function_oid
         AND proc.prorettype = 'boolean'::regtype
         AND proc.prosecdef
         AND COALESCE(proc.proconfig, ARRAY[]::text[])
           @> ARRAY['search_path=""']::text[]
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', v_function_oid, 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', v_function_oid, 'EXECUTE'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'admin_authorization_function_precondition_failed';
  END IF;
END;
$function_precondition$;

DO $verify_expected_admin$
DECLARE
  v_expected_user_id CONSTANT uuid :=
    '83ec2cf6-395c-478f-8c0f-1b010c3c3c2a';
  v_expected_email CONSTANT text := 'tushar479@gmail.com';
  v_account public.users%ROWTYPE;
  v_email text;
  v_email_confirmed_at timestamptz;
BEGIN
  SELECT account.*
  INTO v_account
  FROM public.users AS account
  JOIN auth.users AS auth_account
    ON auth_account.id = account.id
  WHERE account.id = v_expected_user_id
  FOR UPDATE OF account, auth_account;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'expected_admin_activation_precondition_failed';
  END IF;

  SELECT pg_catalog.lower(pg_catalog.btrim(auth_account.email)),
         auth_account.email_confirmed_at
  INTO v_email, v_email_confirmed_at
  FROM auth.users AS auth_account
  WHERE auth_account.id = v_expected_user_id;

  IF NOT FOUND
     OR v_account.id IS DISTINCT FROM v_expected_user_id
     OR v_email IS DISTINCT FROM v_expected_email
     OR v_account.role IS DISTINCT FROM 'admin'::public.user_role
     OR v_account.account_status IS DISTINCT FROM 'active'::public.account_status
     OR v_email_confirmed_at IS NULL
     OR v_account.deleted_at IS NOT NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'expected_admin_authorization_precondition_failed';
  END IF;
END;
$verify_expected_admin$;

-- CREATE OR REPLACE preserves the existing function ACL and signature.
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.users AS account
      WHERE account.id = auth.uid()
        AND account.role = 'admin'::public.user_role
        AND account.account_status = 'active'::public.account_status
        AND account.deleted_at IS NULL
    );
$function$;

COMMIT;
