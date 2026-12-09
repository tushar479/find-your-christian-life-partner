-- Batch S3 Stripe payment-processing security tests.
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
  ('74000000-0000-4000-8000-000000000001', 'batch-s3-paid@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('74000000-0000-4000-8000-000000000002', 'batch-s3-country@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('74000000-0000-4000-8000-000000000003', 'batch-s3-dispute@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('74000000-0000-4000-8000-000000000004', 'batch-s3-failed@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('74000000-0000-4000-8000-000000000005', 'batch-s3-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('74000000-0000-4000-8000-000000000006', 'batch-s3-unlinked@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET role = 'admin'
WHERE id = '74000000-0000-4000-8000-000000000005';
UPDATE public.users
SET account_status = 'active'
WHERE id = '74000000-0000-4000-8000-000000000006';

INSERT INTO public.profiles (user_id, profile_status)
VALUES
  ('74000000-0000-4000-8000-000000000001', 'approved'),
  ('74000000-0000-4000-8000-000000000002', 'approved'),
  ('74000000-0000-4000-8000-000000000003', 'approved'),
  ('74000000-0000-4000-8000-000000000004', 'approved'),
  ('74000000-0000-4000-8000-000000000006', 'approved');

INSERT INTO private.membership_pricing_versions (
  id,
  region_code,
  currency,
  term_months,
  annual_price_minor,
  enabled,
  effective_from,
  pricing_version,
  created_by
)
VALUES (
  '74100000-0000-4000-8000-000000000001',
  'DE',
  'USD',
  12,
  12000,
  true,
  pg_catalog.statement_timestamp() - INTERVAL '1 minute',
  90001,
  '74000000-0000-4000-8000-000000000001'
);

INSERT INTO private.membership_price_quotes (
  id,
  user_id,
  pricing_version_id,
  country_code,
  pricing_region,
  currency,
  term_months,
  base_amount_minor,
  discount_amount_minor,
  payable_amount_minor,
  pricing_version,
  country_verified,
  created_at,
  expires_at
)
SELECT
  fixture.quote_id,
  fixture.user_id,
  '74100000-0000-4000-8000-000000000001',
  'DE',
  'DE',
  'USD',
  12,
  12000,
  0,
  12000,
  90001,
  false,
  clock.created_at,
  clock.created_at + INTERVAL '15 minutes'
FROM (
  VALUES
    ('74200000-0000-4000-8000-000000000001'::uuid, '74000000-0000-4000-8000-000000000001'::uuid),
    ('74200000-0000-4000-8000-000000000002'::uuid, '74000000-0000-4000-8000-000000000002'::uuid),
    ('74200000-0000-4000-8000-000000000003'::uuid, '74000000-0000-4000-8000-000000000003'::uuid),
    ('74200000-0000-4000-8000-000000000004'::uuid, '74000000-0000-4000-8000-000000000004'::uuid)
) AS fixture(quote_id, user_id)
CROSS JOIN (
  SELECT pg_catalog.statement_timestamp() AS created_at
) AS clock;

INSERT INTO private.membership_price_quotes (
  id,
  user_id,
  pricing_version_id,
  country_code,
  pricing_region,
  currency,
  term_months,
  base_amount_minor,
  discount_amount_minor,
  payable_amount_minor,
  pricing_version,
  country_verified,
  created_at,
  expires_at
)
VALUES
  (
    '74200000-0000-4000-8000-000000000005',
    '74000000-0000-4000-8000-000000000001',
    '74100000-0000-4000-8000-000000000001',
    'DE',
    'DE',
    'USD',
    12,
    12000,
    0,
    12000,
    90001,
    false,
    pg_catalog.statement_timestamp() - INTERVAL '16 minutes',
    pg_catalog.statement_timestamp() - INTERVAL '1 minute'
  ),
  (
    '74200000-0000-4000-8000-000000000006',
    '74000000-0000-4000-8000-000000000006',
    '74100000-0000-4000-8000-000000000001',
    'DE',
    'DE',
    'USD',
    12,
    12000,
    0,
    12000,
    90001,
    false,
    pg_catalog.statement_timestamp() - INTERVAL '1 minute',
    pg_catalog.statement_timestamp() + INTERVAL '15 minutes'
  );

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_checkout_session_id,
  membership_price_quote_id,
  status
)
VALUES
  (
    '74300000-0000-4000-8000-000000000001',
    '74000000-0000-4000-8000-000000000001',
    'stripe',
    'membership',
    12000,
    'USD',
    'batch-s3-paid',
    'cs_test_s3paid',
    '74200000-0000-4000-8000-000000000001',
    'pending'
  ),
  (
    '74300000-0000-4000-8000-000000000002',
    '74000000-0000-4000-8000-000000000002',
    'stripe',
    'membership',
    12000,
    'USD',
    'batch-s3-country',
    'cs_test_s3country',
    '74200000-0000-4000-8000-000000000002',
    'pending'
  ),
  (
    '74300000-0000-4000-8000-000000000003',
    '74000000-0000-4000-8000-000000000003',
    'stripe',
    'membership',
    12000,
    'USD',
    'batch-s3-dispute',
    'cs_test_s3dispute',
    '74200000-0000-4000-8000-000000000003',
    'pending'
  ),
  (
    '74300000-0000-4000-8000-000000000004',
    '74000000-0000-4000-8000-000000000004',
    'stripe',
    'membership',
    12000,
    'USD',
    'batch-s3-failed',
    'cs_test_s3failed',
    '74200000-0000-4000-8000-000000000004',
    'pending'
  ),
  (
    '74300000-0000-4000-8000-000000000005',
    '74000000-0000-4000-8000-000000000006',
    'stripe',
    'membership',
    12000,
    'USD',
    'batch-s3-unlinked',
    'cs_test_s3unlinked',
    '74200000-0000-4000-8000-000000000006',
    'pending'
  );

UPDATE public.payments
SET
  status = 'paid',
  paid_at = pg_catalog.statement_timestamp(),
  provider_payment_id = 'pi_s3unlinked',
  provider_billing_country = 'DE',
  provider_billing_country_verified_at = pg_catalog.statement_timestamp()
WHERE id = '74300000-0000-4000-8000-000000000005';

SELECT ok(
  pg_catalog.has_column_privilege(
    'service_role',
    'public.users',
    'id',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'service_role',
    'public.users',
    'role',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'service_role',
    'public.users',
    'account_status',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'service_role',
    'public.profiles',
    'user_id',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'service_role',
    'public.profiles',
    'profile_status',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.users',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.profiles',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'service_role',
    'public.users',
    'deleted_at',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'service_role',
    'public.profiles',
    'date_of_birth',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'service_role',
    'public.payments',
    'provider_billing_country',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.users',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.users',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.users',
    'DELETE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.profiles',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.profiles',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.profiles',
    'DELETE'
  ),
  'service role can read only the required eligibility columns'
);

SELECT ok(
  (
    SELECT role.rolbypassrls
    FROM pg_catalog.pg_roles AS role
    WHERE role.rolname = 'service_role'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS schema
      ON schema.oid = relation.relnamespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      COALESCE(
        relation.relacl,
        pg_catalog.acldefault('r', relation.relowner)
      )
    ) AS privilege
    WHERE schema.nspname = 'public'
      AND relation.relname IN ('users', 'profiles')
      AND privilege.grantee = 0
      AND privilege.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
  )
  AND NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS attribute
    JOIN pg_catalog.pg_class AS relation
      ON relation.oid = attribute.attrelid
    JOIN pg_catalog.pg_namespace AS schema
      ON schema.oid = relation.relnamespace
    CROSS JOIN LATERAL pg_catalog.aclexplode(attribute.attacl) AS privilege
    WHERE schema.nspname = 'public'
      AND relation.relname IN ('users', 'profiles')
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
      AND privilege.grantee = 0
      AND privilege.privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
  )
  AND NOT pg_catalog.has_column_privilege(
    'anon',
    'public.users',
    'id',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'anon',
    'public.users',
    'account_status',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'anon',
    'public.profiles',
    'user_id',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'anon',
    'public.profiles',
    'profile_status',
    'SELECT'
  ),
  'service role bypasses RLS without public or anonymous grants'
);

SELECT ok(
  NOT pg_catalog.has_column_privilege(
    'anon',
    'public.users',
    'role',
    'SELECT'
  )
  AND NOT pg_catalog.has_column_privilege(
    'authenticated',
    'public.users',
    'role',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'authenticated',
    'public.users',
    'account_status',
    'SELECT'
  )
  AND pg_catalog.has_column_privilege(
    'authenticated',
    'public.profiles',
    'profile_status',
    'SELECT'
  )
  AND (
    SELECT relation.relrowsecurity
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS schema
      ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relname = 'users'
  )
  AND (
    SELECT relation.relrowsecurity
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS schema
      ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relname = 'profiles'
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'users'
      AND policy.policyname = 'users_select_own'
      AND policy.cmd = 'SELECT'
      AND policy.roles = ARRAY['authenticated'::name]
      AND policy.qual ILIKE '%auth.uid%'
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'profiles'
      AND policy.policyname = 'profiles_select_own'
      AND policy.cmd = 'SELECT'
      AND policy.roles = ARRAY['authenticated'::name]
      AND policy.qual ILIKE '%auth.uid%'
  ),
  'ordinary members retain limited columns and owner-only RLS policies'
);

SELECT ok(
  pg_catalog.has_table_privilege(
    'service_role',
    'public.payments',
    'SELECT'
  )
  AND pg_catalog.has_table_privilege(
    'service_role',
    'public.payments',
    'INSERT'
  )
  AND pg_catalog.has_table_privilege(
    'service_role',
    'public.payments',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.payments',
    'DELETE'
  )
  AND pg_catalog.has_table_privilege(
    'service_role',
    'public.payment_refunds',
    'SELECT'
  )
  AND pg_catalog.has_table_privilege(
    'service_role',
    'public.payment_refunds',
    'INSERT'
  )
  AND pg_catalog.has_table_privilege(
    'service_role',
    'public.payment_refunds',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.payment_refunds',
    'DELETE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.memberships',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.membership_price_quotes',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.stripe_webhook_events',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.stripe_payment_disputes',
    'SELECT'
  ),
  'existing payment operations remain available without direct private-table access'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'service_role',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'service_role',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.activate_membership_from_verified_payment(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.get_own_membership_price_quote(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.get_own_membership_price_quote(uuid)',
    'EXECUTE'
  ),
  'S2 and S3 RPC execution remains limited to its intended roles'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'anon',
    'private.stripe_webhook_events',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.stripe_webhook_events',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.stripe_webhook_events',
    'SELECT'
  )
  AND pg_catalog.has_function_privilege(
    'service_role',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.process_verified_stripe_payment_event(text,text,text,timestamptz,uuid,text,text,text,bigint,text,text,text,text,jsonb)',
    'EXECUTE'
  ),
  'event ledger is private and processing is service-role-only'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT pg_catalog.count(account.id)::integer
    FROM public.users AS account
  ),
  1,
  'authenticated members can read only their own account row'
);
SELECT is(
  (
    SELECT pg_catalog.count(profile.user_id)::integer
    FROM public.profiles AS profile
  ),
  1,
  'authenticated members can read only their own profile row'
);
SELECT throws_ok(
  $$SELECT account.role FROM public.users AS account$$,
  '42501',
  NULL,
  'authenticated members cannot read account role'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      payment_type,
      amount_minor,
      currency,
      application_idempotency_key
    )
    VALUES (
      '74000000-0000-4000-8000-000000000001',
      'stripe',
      'membership',
      12000,
      'USD',
      'batch-s3-payment-without-quote'
    )$$,
  '23514',
  'membership_payment_quote_required',
  'Stripe membership payments require a quote association'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      payment_type,
      amount_minor,
      currency,
      application_idempotency_key,
      membership_price_quote_id
    )
    VALUES (
      '74000000-0000-4000-8000-000000000002',
      'stripe',
      'membership',
      12000,
      'USD',
      'batch-s3-quote-owner-mismatch',
      '74200000-0000-4000-8000-000000000001'
    )$$,
  '23514',
  'membership_payment_quote_mismatch',
  'payment owner must match the immutable quote owner'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      payment_type,
      amount_minor,
      currency,
      application_idempotency_key,
      membership_price_quote_id
    )
    VALUES (
      '74000000-0000-4000-8000-000000000001',
      'stripe',
      'membership',
      11999,
      'USD',
      'batch-s3-quote-amount-mismatch',
      '74200000-0000-4000-8000-000000000001'
    )$$,
  '23514',
  'membership_payment_quote_mismatch',
  'payment amount must match the quote snapshot'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      payment_type,
      amount_minor,
      currency,
      application_idempotency_key,
      membership_price_quote_id
    )
    VALUES (
      '74000000-0000-4000-8000-000000000001',
      'stripe',
      'membership',
      12000,
      'USD',
      'batch-s3-duplicate-quote',
      '74200000-0000-4000-8000-000000000001'
    )$$,
  '23505',
  'duplicate key value violates unique constraint "payments_membership_quote_unique"',
  'one membership quote cannot be attached to multiple payment attempts'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      payment_type,
      amount_minor,
      currency,
      application_idempotency_key,
      membership_price_quote_id
    )
    VALUES (
      '74000000-0000-4000-8000-000000000001',
      'stripe',
      'membership',
      12000,
      'USD',
      'batch-s3-expired-quote',
      '74200000-0000-4000-8000-000000000005'
    )$$,
  '23514',
  'membership_payment_quote_not_checkoutable',
  'expired quote cannot initiate a new Stripe checkout'
);

SELECT throws_ok(
  $$UPDATE public.payments
    SET amount_minor = 1
    WHERE id = '74300000-0000-4000-8000-000000000001'$$,
  'P0001',
  'membership_payment_quote_is_immutable',
  'quoted payment amount cannot be reassigned'
);

SELECT throws_ok(
  $$UPDATE public.payments
    SET provider_checkout_session_id = 'cs_test_s3replacement'
    WHERE id = '74300000-0000-4000-8000-000000000001'$$,
  'P0001',
  'stripe_payment_identifier_is_immutable',
  'Stripe Checkout session cannot be reassigned'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3paid',
      pg_catalog.repeat('a', 64),
      'checkout.session.completed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'status'
  ),
  'processed',
  'verified payment event is processed transactionally'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3paid',
      pg_catalog.repeat('a', 64),
      'checkout.session.completed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'status'
  ),
  'duplicate',
  'repeated Stripe event delivery is idempotent'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3paid',
      pg_catalog.repeat('b', 64),
      'checkout.session.completed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'code'
  ),
  'event_identity_conflict',
  'event identifier cannot be replayed with a different payload digest'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '74300000-0000-4000-8000-000000000001'
  ),
  1,
  'verified quote-backed payment creates one membership'
);

RESET ROLE;

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order
)
VALUES
  (
    '74400000-0000-4000-8000-000000000001',
    '74000000-0000-4000-8000-000000000001',
    '74000000-0000-4000-8000-000000000001/74400000-0000-4000-8000-000000000001.webp',
    true,
    1
  ),
  (
    '74400000-0000-4000-8000-000000000002',
    '74000000-0000-4000-8000-000000000001',
    '74000000-0000-4000-8000-000000000001/74400000-0000-4000-8000-000000000002.webp',
    false,
    2
  ),
  (
    '74400000-0000-4000-8000-000000000003',
    '74000000-0000-4000-8000-000000000001',
    '74000000-0000-4000-8000-000000000001/74400000-0000-4000-8000-000000000003.webp',
    false,
    3
  );
UPDATE public.photos
SET
  review_status = 'approved',
  reviewed_at = pg_catalog.now(),
  reviewed_by = '74000000-0000-4000-8000-000000000003'
WHERE id = '74400000-0000-4000-8000-000000000001';

INSERT INTO storage.objects (bucket_id, name)
SELECT 'profile-photos', photo.storage_path
FROM public.photos AS photo
WHERE photo.id IN (
  '74400000-0000-4000-8000-000000000001',
  '74400000-0000-4000-8000-000000000002',
  '74400000-0000-4000-8000-000000000003'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  true,
  'verified successful payment grants active membership entitlement'
);

SELECT lives_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '74500000-0000-4000-8000-000000000001'
    )$$,
  'active paid member can reserve a staged replacement upload'
);
SELECT lives_ok(
  $$SELECT public.set_own_primary_photo(
      '74400000-0000-4000-8000-000000000001'
    )$$,
  'active paid member can retain an approved photo as primary'
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '74400000-0000-4000-8000-000000000002'
    )$$,
  'P0001',
  'photo_not_found',
  'active paid member cannot make a pending replacement primary'
);
SELECT lives_ok(
  $$SELECT public.remove_own_photo(
      '74400000-0000-4000-8000-000000000003'
    )$$,
  'active paid member can remove a pending replacement while keeping the approved photo'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '74400000-0000-4000-8000-000000000001'
    )$$,
  'P0001',
  'active_member_requires_approved_photo',
  'active paid member cannot remove the last approved photo'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.photos AS photo
    WHERE photo.id = '74400000-0000-4000-8000-000000000001'
      AND photo.review_status = 'approved'
      AND photo.removed_at IS NULL
  ),
  1,
  'approved photo remains active during a staged replacement'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000005',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000005","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$SELECT public.admin_review_photo(
      '74400000-0000-4000-8000-000000000002',
      'approved'
    )$$,
  'admin can approve an active paid member replacement photo'
);
RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.photos AS photo
    WHERE photo.user_id = '74000000-0000-4000-8000-000000000001'
      AND photo.removed_at IS NULL
      AND photo.review_status = 'approved'
  ),
  2,
  'approval makes the replacement visible without removing the existing photo'
);
SELECT is(
  (
    SELECT photo.is_primary
    FROM public.photos AS photo
    WHERE photo.id = '74400000-0000-4000-8000-000000000001'
  ),
  true,
  'replacement approval does not switch the primary photo automatically'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3country',
      pg_catalog.repeat('c', 64),
      'checkout.session.completed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000002',
      'cs_test_s3country',
      'pi_s3country',
      'paid',
      12000,
      'USD',
      'CA',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'code'
  ),
  'payment_paid_country_review_required',
  'country mismatch records payment without activating membership'
);

SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '74300000-0000-4000-8000-000000000002'
    )$$,
  'P0001',
  'membership_payment_quote_not_verified',
  'country-mismatched payment cannot activate through the existing RPC'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '74300000-0000-4000-8000-000000000002'
  ),
  0,
  'billing country mismatch creates no membership period'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3dispute',
      pg_catalog.repeat('d', 64),
      'checkout.session.completed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000003',
      'cs_test_s3dispute',
      'pi_s3dispute',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'status'
  ),
  'processed',
  'disputed-member payment begins from a verified paid event'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3disputeopen',
      pg_catalog.repeat('e', 64),
      'charge.dispute.created',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000003',
      'cs_test_s3dispute',
      'pi_s3dispute',
      'paid',
      12000,
      'USD',
      'DE',
      'dp_s3dispute',
      'open',
      '[]'::jsonb
    ) ->> 'code'
  ),
  'payment_disputed',
  'open dispute removes payment entitlement'
);

SELECT is(
  (
    SELECT payment.status
    FROM public.payments AS payment
    WHERE payment.id = '74300000-0000-4000-8000-000000000003'
  ),
  'disputed',
  'open dispute is reflected in the payment ledger'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3disputeclosed',
      pg_catalog.repeat('f', 64),
      'charge.dispute.closed',
      pg_catalog.transaction_timestamp() + INTERVAL '1 second',
      '74300000-0000-4000-8000-000000000003',
      'cs_test_s3dispute',
      'pi_s3dispute',
      'paid',
      12000,
      'USD',
      'DE',
      'dp_s3dispute',
      'won',
      '[]'::jsonb
    ) ->> 'code'
  ),
  'dispute_won',
  'won dispute restores verified payment state without duplicating membership'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '74300000-0000-4000-8000-000000000003'
  ),
  1,
  'dispute retries do not duplicate membership periods'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3failed',
      pg_catalog.repeat('1', 64),
      'checkout.session.async_payment_failed',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000004',
      'cs_test_s3failed',
      NULL,
      'unpaid',
      12000,
      'USD',
      NULL,
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'code'
  ),
  'checkout_payment_failed',
  'failed asynchronous checkout does not activate membership'
);

SELECT throws_ok(
  $$SELECT * FROM public.activate_membership_from_verified_payment(
      '74300000-0000-4000-8000-000000000004'
    )$$,
  'P0001',
  'membership_payment_not_verified',
  'failed payment cannot activate membership'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3refundretry',
      pg_catalog.repeat('2', 64),
      'charge.refunded',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[
        {"id":"re_s3first","amount":7000,"status":"succeeded"},
        {"id":"re_s3second","amount":7000,"status":"succeeded"}
      ]'::jsonb
    ) ->> 'status'
  ),
  'retryable',
  'failed multi-refund transaction is recorded for retry'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.payment_refunds AS refund
    WHERE refund.payment_id = '74300000-0000-4000-8000-000000000001'
  ),
  0,
  'failed refund transaction rolls back every partial refund write'
);

SELECT is(
  (
    SELECT event.attempt_count
    FROM private.stripe_webhook_events AS event
    WHERE event.event_id = 'evt_s3refundretry'
  ),
  1,
  'first failed processing attempt is retained'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3refundretry',
      pg_catalog.repeat('2', 64),
      'charge.refunded',
      pg_catalog.transaction_timestamp(),
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[
        {"id":"re_s3first","amount":7000,"status":"succeeded"},
        {"id":"re_s3second","amount":7000,"status":"succeeded"}
      ]'::jsonb
    ) ->> 'status'
  ),
  'retryable',
  'repeated failed event delivery remains retryable'
);

SELECT is(
  (
    SELECT event.attempt_count
    FROM private.stripe_webhook_events AS event
    WHERE event.event_id = 'evt_s3refundretry'
  ),
  2,
  'retry attempt count increments'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3refundpartial',
      pg_catalog.repeat('3', 64),
      'charge.refunded',
      pg_catalog.transaction_timestamp() + INTERVAL '2 seconds',
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[{"id":"re_s3partial","amount":1000,"status":"succeeded"}]'::jsonb
    ) ->> 'status'
  ),
  'processed',
  'partial refund event is processed'
);

SELECT is(
  (
    SELECT payment.status
    FROM public.payments AS payment
    WHERE payment.id = '74300000-0000-4000-8000-000000000001'
  ),
  'partially_refunded',
  'successful partial refund changes payment status'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  false,
  'successful partial refund removes membership entitlement at query time'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3refundcomplete',
      pg_catalog.repeat('4', 64),
      'charge.refunded',
      pg_catalog.transaction_timestamp() + INTERVAL '3 seconds',
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[{"id":"re_s3complete","amount":11000,"status":"succeeded"}]'::jsonb
    ) ->> 'status'
  ),
  'processed',
  'additional refund event completes the refund'
);

SELECT is(
  (
    SELECT payment.status
    FROM public.payments AS payment
    WHERE payment.id = '74300000-0000-4000-8000-000000000001'
  ),
  'refunded',
  'successful full refund changes payment status'
);

SELECT is(
  (
    public.process_verified_stripe_payment_event(
      'evt_s3refundlatepayment',
      pg_catalog.repeat('5', 64),
      'checkout.session.async_payment_succeeded',
      pg_catalog.transaction_timestamp() + INTERVAL '4 seconds',
      '74300000-0000-4000-8000-000000000001',
      'cs_test_s3paid',
      'pi_s3paid',
      'paid',
      12000,
      'USD',
      'DE',
      NULL,
      NULL,
      '[]'::jsonb
    ) ->> 'code'
  ),
  'payment_paid_membership_not_activated',
  'later checkout success cannot reactivate a fully refunded payment'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.memberships AS membership
    WHERE membership.verified_payment_id =
      '74300000-0000-4000-8000-000000000001'
  ),
  1,
  'later checkout success does not create a duplicate membership period'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '74000000-0000-4000-8000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"74000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.current_user_has_active_membership(),
  false,
  'successful full refund removes membership entitlement at query time'
);

RESET ROLE;
SELECT is(
  private.is_active_paid_member('74000000-0000-4000-8000-000000000001'),
  false,
  'shared entitlement predicate rejects a fully refunded payment'
);
SELECT is(
  private.is_active_paid_member('74000000-0000-4000-8000-000000000003'),
  false,
  'shared entitlement predicate rejects a disputed payment'
);
SELECT is(
  private.is_active_paid_member('74000000-0000-4000-8000-000000000006'),
  false,
  'verified Stripe payment without a membership link grants no entitlement'
);
SELECT * FROM finish();
ROLLBACK;
