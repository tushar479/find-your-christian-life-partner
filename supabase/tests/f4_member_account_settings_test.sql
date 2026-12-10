-- F4 member account-settings security assertions.
-- Run only against an isolated disposable database with the F4 migration applied.
-- This transaction rolls back its synthetic authentication and account fixtures.

BEGIN;

SELECT plan(18);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid = pg_catalog.to_regprocedure(
      'public.request_own_account_deletion()'
    )
      AND proc.prorettype = 'text'::regtype
      AND proc.prosecdef
      AND COALESCE(proc.proconfig, ARRAY[]::text[])
        @> ARRAY['search_path=""']::text[]
  )
  AND pg_catalog.has_function_privilege(
    'authenticated', 'public.request_own_account_deletion()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.request_own_account_deletion()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role', 'public.request_own_account_deletion()', 'EXECUTE'
  ),
  'deletion request RPC is a locked-down authenticated security definer'
);

INSERT INTO auth.users (
  id, email, email_confirmed_at, raw_user_meta_data
)
VALUES
  ('84000000-0000-4000-8000-000000000001', 'pending-member@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('84000000-0000-4000-8000-000000000002', 'active-member@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('84000000-0000-4000-8000-000000000003', 'administrator@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('84000000-0000-4000-8000-000000000004', 'unconfirmed-member@example.invalid', NULL, '{}'::jsonb),
  ('84000000-0000-4000-8000-000000000005', 'deleted-member@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users AS account
SET
  role = CASE
    WHEN account.id = '84000000-0000-4000-8000-000000000003'
      THEN 'admin'::public.user_role
    ELSE 'member'::public.user_role
  END,
  account_status = CASE account.id
    WHEN '84000000-0000-4000-8000-000000000001'
      THEN 'pending'::public.account_status
    WHEN '84000000-0000-4000-8000-000000000002'
      THEN 'active'::public.account_status
    WHEN '84000000-0000-4000-8000-000000000005'
      THEN 'deleted'::public.account_status
    ELSE 'active'::public.account_status
  END,
  deleted_at = CASE
    WHEN account.id = '84000000-0000-4000-8000-000000000005'
      THEN pg_catalog.statement_timestamp()
    ELSE NULL
  END
WHERE account.id BETWEEN
  '84000000-0000-4000-8000-000000000001'::uuid
  AND '84000000-0000-4000-8000-000000000005'::uuid;

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  application_idempotency_key,
  status,
  paid_at
)
VALUES (
  '85000000-0000-4000-8000-000000000001',
  '84000000-0000-4000-8000-000000000001',
  'stripe',
  'membership',
  12000,
  'USD',
  'f4-member-deletion-preservation-payment',
  'paid',
  pg_catalog.statement_timestamp()
);

INSERT INTO public.payment_refunds (
  id, payment_id, provider, amount_minor, status
)
VALUES (
  '85000000-0000-4000-8000-000000000002',
  '85000000-0000-4000-8000-000000000001',
  'stripe',
  1000,
  'created'
);

INSERT INTO private.memberships (
  id, user_id, verified_payment_id, starts_at, expires_at
)
VALUES (
  '85000000-0000-4000-8000-000000000003',
  '84000000-0000-4000-8000-000000000001',
  '85000000-0000-4000-8000-000000000001',
  pg_catalog.statement_timestamp(),
  pg_catalog.statement_timestamp() + INTERVAL '12 months'
);

INSERT INTO public.consent_documents (
  id, consent_type, version, content_hash, document_url, effective_at, is_current
)
VALUES (
  '85000000-0000-4000-8000-000000000004',
  'privacy',
  'f4-member-settings-preservation-v1',
  pg_catalog.repeat('a', 64),
  'https://example.invalid/f4-privacy',
  pg_catalog.statement_timestamp(),
  false
);

INSERT INTO public.consent_records (id, user_id, document_id)
VALUES (
  '85000000-0000-4000-8000-000000000005',
  '84000000-0000-4000-8000-000000000001',
  '85000000-0000-4000-8000-000000000004'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.request_own_account_deletion(),
  'requested',
  'a confirmed pending member can submit a deletion request'
);
RESET ROLE;

SELECT is(
  (
    SELECT account.account_status
    FROM public.users AS account
    WHERE account.id = '84000000-0000-4000-8000-000000000001'
  ),
  'deletion_requested'::public.account_status,
  'the request marks the member account deletion_requested'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.audit_log AS audit
    WHERE audit.actor_user_id = '84000000-0000-4000-8000-000000000001'
      AND audit.action_type = 'member_deletion_requested'
      AND audit.target_id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the first request appends one audit event'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.payments AS payment
    WHERE payment.id = '85000000-0000-4000-8000-000000000001'
      AND payment.user_id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the deletion request preserves the member payment record'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.payment_refunds AS refund
    WHERE refund.id = '85000000-0000-4000-8000-000000000002'
      AND refund.payment_id = '85000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the deletion request preserves refund evidence'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM private.memberships AS membership
    WHERE membership.id = '85000000-0000-4000-8000-000000000003'
      AND membership.user_id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the deletion request preserves membership payment evidence'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.consent_records AS record
    WHERE record.id = '85000000-0000-4000-8000-000000000005'
      AND record.user_id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the deletion request preserves consent evidence'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM auth.users AS auth_account
    WHERE auth_account.id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'the deletion request preserves the Supabase Auth identity'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.request_own_account_deletion(),
  'already_requested',
  'a repeated request is idempotent'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.audit_log AS audit
    WHERE audit.actor_user_id = '84000000-0000-4000-8000-000000000001'
      AND audit.action_type = 'member_deletion_requested'
      AND audit.target_id = '84000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'a repeated request does not append another audit event'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000002',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.request_own_account_deletion(),
  'requested',
  'an active confirmed member can submit a deletion request'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000003', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000003',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  NULL,
  'an administrator cannot request member-account deletion through this RPC'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000004', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000004',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  NULL,
  'an unconfirmed member cannot request account deletion'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000005', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000005',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', pg_catalog.floor(
          pg_catalog.date_part('epoch', pg_catalog.statement_timestamp())
        )::bigint
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  NULL,
  'a deleted member cannot request deletion again'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"84000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  'recent_authentication_required',
  'a session without password-authentication evidence cannot submit a deletion request'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '84000000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  pg_catalog.jsonb_build_object(
    'sub', '84000000-0000-4000-8000-000000000002',
    'role', 'authenticated',
    'amr', pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'method', 'password',
        'timestamp', 1
      )
    )
  )::text,
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  'recent_authentication_required',
  'a stale session cannot submit a deletion request'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.request_own_account_deletion()$$,
  '42501',
  NULL,
  'anonymous users cannot execute the deletion request RPC'
);
RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
