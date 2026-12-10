-- F3 administrator activation and authorization hardening assertions.
-- Run only against an isolated disposable database with the activation
-- migration applied. Seed the expected administrator as the exact active,
-- confirmed-email fixture before applying that migration.
-- This transaction rolls back its synthetic authorization fixtures.

BEGIN;

SELECT no_plan();

SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN auth.users AS auth_account ON auth_account.id = account.id
    WHERE account.id = '83ec2cf6-395c-478f-8c0f-1b010c3c3c2a'
      AND pg_catalog.lower(pg_catalog.btrim(auth_account.email)) =
        'tushar479@gmail.com'
      AND account.role = 'admin'::public.user_role
      AND account.account_status = 'active'::public.account_status
      AND auth_account.email_confirmed_at IS NOT NULL
      AND account.deleted_at IS NULL
  ),
  'the exact confirmed administrator is active and not deleted'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated', 'public.is_current_user_admin()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.is_current_user_admin()', 'EXECUTE'
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid = pg_catalog.to_regprocedure(
      'public.is_current_user_admin()'
    )
      AND proc.prorettype = 'boolean'::regtype
      AND proc.prosecdef
      AND COALESCE(proc.proconfig, ARRAY[]::text[])
        @> ARRAY['search_path=""']::text[]
  ),
  'administrator helper retains its signature, security mode, search path, and authenticated-only access'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid = pg_catalog.to_regprocedure(
      'private.f3_active_owner(uuid)'
    )
      AND proc.prosrc ILIKE '%private.f3_active_admin%'
      AND proc.prosrc ILIKE '%private.platform_owner%'
  ),
  'F3 owner authorization still requires an active administrator and the singleton owner record'
);

INSERT INTO auth.users (
  id, email, email_confirmed_at, raw_user_meta_data
)
VALUES
  ('82000000-0000-4000-8000-000000000001', 'pending-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82000000-0000-4000-8000-000000000002', 'active-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82000000-0000-4000-8000-000000000003', 'suspended-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82000000-0000-4000-8000-000000000004', 'deleted-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82000000-0000-4000-8000-000000000005', 'ordinary-member@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users AS account
SET role = CASE
      WHEN account.id <> '82000000-0000-4000-8000-000000000005'
        THEN 'admin'::public.user_role
      ELSE 'member'::public.user_role
    END,
    account_status = CASE account.id
      WHEN '82000000-0000-4000-8000-000000000002'
        THEN 'active'::public.account_status
      WHEN '82000000-0000-4000-8000-000000000003'
        THEN 'suspended'::public.account_status
      WHEN '82000000-0000-4000-8000-000000000004'
        THEN 'deleted'::public.account_status
      WHEN '82000000-0000-4000-8000-000000000005'
        THEN 'active'::public.account_status
      ELSE 'pending'::public.account_status
    END,
    deleted_at = CASE
      WHEN account.id = '82000000-0000-4000-8000-000000000004'
        THEN pg_catalog.statement_timestamp()
      ELSE NULL
    END
WHERE account.id IN (
  '82000000-0000-4000-8000-000000000001',
  '82000000-0000-4000-8000-000000000002',
  '82000000-0000-4000-8000-000000000003',
  '82000000-0000-4000-8000-000000000004',
  '82000000-0000-4000-8000-000000000005'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82000000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  NOT public.is_current_user_admin(),
  'a pending administrator is denied'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82000000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.is_current_user_admin(),
  'an active, non-deleted administrator is authorized'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82000000-0000-4000-8000-000000000003', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  NOT public.is_current_user_admin(),
  'a suspended administrator is denied'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82000000-0000-4000-8000-000000000004', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82000000-0000-4000-8000-000000000004","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  NOT public.is_current_user_admin(),
  'a deleted administrator is denied'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82000000-0000-4000-8000-000000000005', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82000000-0000-4000-8000-000000000005","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  NOT public.is_current_user_admin(),
  'an ordinary member is denied'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.is_current_user_admin()$$,
  '42501',
  NULL,
  'anonymous users cannot execute the administrator helper'
);
RESET ROLE;

SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = '82000000-0000-4000-8000-000000000001'
      AND account.role = 'admin'::public.user_role
      AND account.account_status = 'pending'::public.account_status
      AND account.deleted_at IS NULL
  ),
  'other pending administrators remain unchanged'
);

SELECT * FROM finish();

ROLLBACK;
