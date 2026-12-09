-- Batch S1B membership lifecycle security tests.
-- Run only against an isolated disposable Supabase database after applying
-- the database migrations. Do not run against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
VALUES
  ('73000000-0000-0000-0000-000000000001', 'batch-s1b-member@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('73000000-0000-0000-0000-000000000002', 'batch-s1b-expired@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('73000000-0000-0000-0000-000000000003', 'batch-s1b-unapproved@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('73000000-0000-0000-0000-000000000004', 'batch-s1b-suspended@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('73000000-0000-0000-0000-000000000005', 'batch-s1b-unlinked@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET account_status = 'active'
WHERE id IN (
  '73000000-0000-0000-0000-000000000002',
  '73000000-0000-0000-0000-000000000003',
  '73000000-0000-0000-0000-000000000005'
);

UPDATE public.users
SET account_status = 'suspended'
WHERE id = '73000000-0000-0000-0000-000000000004';

INSERT INTO public.profiles (user_id, profile_status)
VALUES
  ('73000000-0000-0000-0000-000000000001', 'approved'),
  ('73000000-0000-0000-0000-000000000002', 'approved'),
  ('73000000-0000-0000-0000-000000000003', 'under_review'),
  ('73000000-0000-0000-0000-000000000004', 'approved'),
  ('73000000-0000-0000-0000-000000000005', 'approved');

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_payment_id,
  status,
  paid_at
)
VALUES
  (
    '73100000-0000-0000-0000-000000000001',
    '73000000-0000-0000-0000-000000000001',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-member-initial',
    'batch-s1b-provider-initial',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000002',
    '73000000-0000-0000-0000-000000000001',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-member-renewal',
    'batch-s1b-provider-renewal',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000003',
    '73000000-0000-0000-0000-000000000001',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-member-pending',
    NULL,
    'pending',
    NULL
  ),
  (
    '73100000-0000-0000-0000-000000000004',
    '73000000-0000-0000-0000-000000000001',
    'test_provider',
    'registration',
    10000,
    'USD',
    'batch-s1b-member-registration',
    'batch-s1b-provider-registration',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000005',
    '73000000-0000-0000-0000-000000000002',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-expired-prior',
    'batch-s1b-provider-expired-prior',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000006',
    '73000000-0000-0000-0000-000000000002',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-expired-renewal',
    'batch-s1b-provider-expired-renewal',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000007',
    '73000000-0000-0000-0000-000000000003',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-unapproved-payment',
    'batch-s1b-provider-unapproved',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000008',
    '73000000-0000-0000-0000-000000000004',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-suspended-payment',
    'batch-s1b-provider-suspended',
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000009',
    '73000000-0000-0000-0000-000000000001',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-paid-without-provider-reference',
    NULL,
    'paid',
    pg_catalog.now()
  ),
  (
    '73100000-0000-0000-0000-000000000010',
    '73000000-0000-0000-0000-000000000005',
    'test_provider',
    'membership',
    10000,
    'USD',
    'batch-s1b-unlinked-payment',
    NULL,
    'paid',
    pg_catalog.now()
  );

INSERT INTO private.memberships (
  user_id,
  verified_payment_id,
  starts_at,
  expires_at
)
SELECT
  '73000000-0000-0000-0000-000000000002',
  '73100000-0000-0000-0000-000000000005',
  period.starts_at,
  period.starts_at + INTERVAL '12 months'
FROM (
  SELECT pg_catalog.statement_timestamp() - INTERVAL '13 months' AS starts_at
) AS period;

INSERT INTO private.memberships (
  user_id,
  verified_payment_id,
  starts_at,
  expires_at
)
SELECT
  fixture.user_id,
  fixture.payment_id,
  period.starts_at,
  period.starts_at + INTERVAL '12 months'
FROM (
  VALUES
    (
      '73000000-0000-0000-0000-000000000003'::uuid,
      '73100000-0000-0000-0000-000000000007'::uuid
    ),
    (
      '73000000-0000-0000-0000-000000000004'::uuid,
      '73100000-0000-0000-0000-000000000008'::uuid
    )
) AS fixture(user_id, payment_id)
CROSS JOIN (
  SELECT
    pg_catalog.statement_timestamp() - INTERVAL '1 minute' AS starts_at
) AS period;

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'anon',
    'private.memberships',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.memberships',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.memberships',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.memberships',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.memberships',
    'DELETE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.memberships',
    'INSERT'
  ),
  'membership records are not directly accessible or mutable'
);

SELECT ok(
  NOT pg_catalog.has_function_privilege(
    'anon',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'service_role',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  ),
  'only service role can execute the activation operation'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.payments',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.payments',
    'UPDATE'
  ),
  'members cannot forge payment records or verified payment status'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.current_user_has_active_membership()',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.current_user_has_active_membership()',
    'EXECUTE'
  ),
  'membership entitlement helper is available only to authenticated users'
);

SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SET LOCAL ROLE service_role;

SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000003'
    )$$,
  'P0001',
  'membership_payment_not_verified',
  'pending payment cannot activate a membership'
);
SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000009'
    )$$,
  'P0001',
  'membership_payment_not_verified',
  'paid status without a provider payment reference is not sufficient'
);
SELECT throws_ok(
  $$UPDATE public.payments
    SET user_id = '73000000-0000-0000-0000-000000000002'
    WHERE id = '73100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'payment_user_id_immutable',
  'payment ownership cannot be reassigned'
);
SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000004'
    )$$,
  'P0001',
  'membership_payment_not_verified',
  'registration payment cannot activate a membership'
);
SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000007'
    )$$,
  'P0001',
  'membership_profile_not_approved',
  'unapproved profile cannot receive membership activation'
);
SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000008'
    )$$,
  'P0001',
  'membership_account_not_eligible',
  'suspended account cannot receive membership activation'
);

SELECT lives_ok(
  $$UPDATE public.payments
    SET status = 'paid',
        paid_at = pg_catalog.now(),
        provider_payment_id = 'batch-s1b-provider-status-update'
    WHERE id = '73100000-0000-0000-0000-000000000003'$$,
  'legitimate payment status updates remain allowed'
);
SELECT is(
  (
    SELECT payment.status::text
    FROM public.payments AS payment
    WHERE payment.id = '73100000-0000-0000-0000-000000000003'
  ),
  'paid',
  'payment status update is persisted'
);

SELECT lives_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000001'
    )$$,
  'verified membership payment activates an approved eligible member'
);
SELECT lives_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000001'
    )$$,
  'repeated activation returns the existing membership'
);

RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '73100000-0000-0000-0000-000000000001'
  ),
  1,
  'one verified payment creates at most one membership period'
);

SET LOCAL ROLE service_role;

SELECT lives_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000002'
    )$$,
  'a second verified payment creates a renewal period'
);

RESET ROLE;

SELECT is(
  (
    SELECT renewal.starts_at
    FROM private.memberships AS renewal
    WHERE renewal.verified_payment_id =
      '73100000-0000-0000-0000-000000000002'
  ),
  (
    SELECT initial.expires_at
    FROM private.memberships AS initial
    WHERE initial.verified_payment_id =
      '73100000-0000-0000-0000-000000000001'
  ),
  'renewal begins when the existing membership expires'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '73000000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"73000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  true,
  'active membership is available to the member at query time'
);

SELECT is(
  (
    SELECT account.account_status::text
    FROM public.users AS account
    WHERE account.id = '73000000-0000-0000-0000-000000000001'
  ),
  'active',
  'verified membership activation activates the eligible account'
);

SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '73000000-0000-0000-0000-000000000001'
  ),
  'approved',
  'membership activation preserves profile approval'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '73000000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"73000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  false,
  'expired membership does not grant discovery entitlement'
);

RESET ROLE;
SELECT is(
  private.is_active_paid_member('73000000-0000-0000-0000-000000000001'),
  true,
  'shared entitlement predicate accepts a current verified membership'
);
SELECT is(
  private.is_active_paid_member('73000000-0000-0000-0000-000000000002'),
  false,
  'shared entitlement predicate rejects an expired membership'
);
SELECT is(
  private.is_active_paid_member('73000000-0000-0000-0000-000000000003'),
  false,
  'shared entitlement predicate rejects an unapproved profile'
);
SELECT is(
  private.is_active_paid_member('73000000-0000-0000-0000-000000000004'),
  false,
  'shared entitlement predicate rejects a suspended account'
);
SELECT is(
  private.is_active_paid_member('73000000-0000-0000-0000-000000000005'),
  false,
  'paid payment without a membership link or provider reference grants no entitlement'
);
SELECT ok(
  NOT pg_catalog.has_function_privilege(
    'authenticated',
    'private.is_active_paid_member(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'private.is_active_paid_member(uuid)',
    'EXECUTE'
  ),
  'shared private entitlement predicate grants no direct member or service-role execution'
);
SELECT set_config(
  'request.jwt.claim.sub',
  '73000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"73000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT account.account_status::text
    FROM public.users AS account
    WHERE account.id = '73000000-0000-0000-0000-000000000002'
  ),
  'active',
  'membership expiry does not deactivate the account'
);

SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '73000000-0000-0000-0000-000000000002'
  ),
  'approved',
  'membership expiry preserves the approved profile'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles AS profile
    WHERE profile.user_id = '73000000-0000-0000-0000-000000000001'
  ),
  0,
  'expired member cannot read another member profile'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SET LOCAL ROLE service_role;

SELECT lives_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '73100000-0000-0000-0000-000000000006'
    )$$,
  'expired member can renew without overlapping the expired period'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '73000000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"73000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  true,
  'verified renewal restores query-time membership entitlement'
);
RESET ROLE;

SELECT throws_ok(
  $$INSERT INTO private.memberships (
      user_id,
      verified_payment_id,
      starts_at,
      expires_at
    )
    SELECT
      existing.user_id,
      '73100000-0000-0000-0000-000000000009',
      existing.starts_at + INTERVAL '1 month',
      existing.starts_at + INTERVAL '13 months'
    FROM private.memberships AS existing
    WHERE existing.verified_payment_id =
      '73100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'membership_period_overlap',
  'database rejects overlapping membership periods'
);

SELECT ok(
  (
    SELECT membership.starts_at >=
      pg_catalog.statement_timestamp() - INTERVAL '1 minute'
      AND membership.starts_at <=
      pg_catalog.statement_timestamp() + INTERVAL '1 minute'
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '73100000-0000-0000-0000-000000000006'
  ),
  'renewal after expiry starts immediately'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM private.memberships AS first_period
    JOIN private.memberships AS second_period
      ON second_period.user_id = first_period.user_id
     AND second_period.id > first_period.id
    WHERE first_period.starts_at < second_period.expires_at
      AND second_period.starts_at < first_period.expires_at
  ),
  'sequential fixture membership periods do not overlap'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM private.memberships AS membership
    WHERE membership.expires_at IS DISTINCT FROM
      membership.starts_at + INTERVAL '12 months'
  ),
  'all membership periods last twelve calendar months'
);

SELECT throws_ok(
  $$UPDATE private.memberships
    SET expires_at = expires_at + INTERVAL '1 day'
    WHERE verified_payment_id = '73100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'membership_record_immutable',
  'membership periods cannot be directly changed'
);

SELECT throws_ok(
  $$DELETE FROM private.memberships
    WHERE verified_payment_id = '73100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'membership_record_immutable',
  'membership periods cannot be directly deleted'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_type = 'membership'
      AND audit.action_type = 'membership_activated'
  ),
  3,
  'each new membership period is recorded in the existing audit log'
);

SELECT * FROM finish();
ROLLBACK;
