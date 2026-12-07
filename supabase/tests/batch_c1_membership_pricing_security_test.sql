-- Batch C1 membership pricing security tests.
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
  ('62000000-0000-0000-0000-000000000001', 'batch-c1-member@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('62000000-0000-0000-0000-000000000002', 'batch-c1-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('62000000-0000-0000-0000-000000000003', 'batch-c1-unconfirmed@example.invalid', NULL, '{}'::jsonb),
  ('62000000-0000-0000-0000-000000000004', 'batch-c1-unapproved@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('62000000-0000-0000-0000-000000000005', 'batch-c1-active@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('62000000-0000-0000-0000-000000000006', 'batch-c1-viewer@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET role = 'admin'
WHERE id = '62000000-0000-0000-0000-000000000002';

UPDATE public.users
SET account_status = 'active'
WHERE id = '62000000-0000-0000-0000-000000000005';

INSERT INTO public.profiles (user_id, profile_status)
VALUES
  ('62000000-0000-0000-0000-000000000001', 'approved'),
  ('62000000-0000-0000-0000-000000000003', 'approved'),
  ('62000000-0000-0000-0000-000000000004', 'under_review'),
  ('62000000-0000-0000-0000-000000000005', 'approved'),
  ('62000000-0000-0000-0000-000000000006', 'approved');

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.iso_3166_1_alpha2
  ),
  249,
  'country reference contains the complete assigned ISO alpha-2 set'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM private.iso_3166_1_alpha2 AS country
    WHERE country.country_code = 'IN'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM private.iso_3166_1_alpha2 AS country
    WHERE country.country_code = 'ZZ'
  ),
  'reference accepts a valid code and excludes an unassigned code'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'anon',
    'private.membership_pricing_versions',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_pricing_versions',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_pricing_versions',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_pricing_versions',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_pricing_versions',
    'DELETE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.membership_pricing_versions',
    'INSERT'
  ),
  'pricing versions have no direct browser or service-role privileges'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'anon',
    'private.membership_price_quotes',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_price_quotes',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_price_quotes',
    'INSERT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_price_quotes',
    'UPDATE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.membership_price_quotes',
    'DELETE'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'private.membership_price_quotes',
    'INSERT'
  ),
  'quote snapshots have no direct member table access'
);

SELECT ok(
  NOT pg_catalog.has_function_privilege(
    'anon',
    'public.admin_create_membership_pricing_version(text,text,bigint,boolean,timestamptz,timestamptz,text,bigint,text)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.get_membership_quote(text)',
    'EXECUTE'
  ),
  'pricing mutations are not anonymous and member quote RPC is authenticated'
);
SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.get_own_membership_price_quote(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.get_own_membership_price_quote(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.get_own_membership_price_quote(uuid)',
    'EXECUTE'
  ),
  'quote lookup RPC is available only to authenticated users'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'DEFAULT',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp()
    )$$,
  '42501',
  'admin_required',
  'member cannot change regional pricing'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_list_membership_pricing_history('DEFAULT')$$,
  '42501',
  'admin_required',
  'member cannot inspect admin pricing history'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'DEFAULT',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      NULL,
      NULL,
      'test_default'
    )$$,
  'admin can configure the DEFAULT fallback region'
);
SELECT lives_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'IN',
      'INR',
      15000,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      'fixed_minor',
      1000,
      'test_india'
    )$$,
  'admin can configure an INR country override with a fixed discount'
);
SELECT lives_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'CA',
      'CAD',
      20000,
      false,
      pg_catalog.statement_timestamp(),
      NULL,
      NULL,
      NULL,
      'test_disabled'
    )$$,
  'admin can explicitly disable country pricing'
);
SELECT lives_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'US',
      'USD',
      1001,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      'basis_points',
      3333,
      'test_rounding'
    )$$,
  'admin can configure a basis-point discount'
);

SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'IN',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp()
    )$$,
  'P0001',
  'membership_currency_country_mismatch',
  'India cannot be configured with a non-INR currency'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'USA',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp()
    )$$,
  'P0001',
  'membership_pricing_region_invalid',
  'pricing region must use the configured ISO alpha-2 format'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'ZZ',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp()
    )$$,
  'P0001',
  'membership_pricing_region_invalid',
  'pricing RPC rejects a well-formed but unassigned country code'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'FR',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      'fixed_minor',
      10000,
      'invalid_discount'
    )$$,
  'P0001',
  'membership_discount_invalid',
  'fixed discount cannot make annual membership free'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'FR',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      'fixed_minor',
      NULL,
      'incomplete_discount'
    )$$,
  'P0001',
  'membership_discount_invalid',
  'discount type cannot be configured without a value'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'FR',
      'USD',
      10000,
      true,
      pg_catalog.statement_timestamp(),
      NULL,
      'basis_points',
      10000,
      'invalid_discount'
    )$$,
  'P0001',
  'membership_discount_invalid',
  'basis-point discount cannot make annual membership free'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'FR',
      'USD',
      0,
      true,
      pg_catalog.statement_timestamp()
    )$$,
  'P0001',
  'membership_price_invalid',
  'zero-priced membership is rejected'
);

SELECT lives_ok(
  $$SELECT * FROM public.admin_list_membership_pricing_history('DEFAULT')$$,
  'admin can inspect regional pricing history'
);
RESET ROLE;

SELECT throws_ok(
  $$INSERT INTO private.membership_pricing_versions (
      region_code,
      currency,
      annual_price_minor,
      enabled,
      effective_from,
      pricing_version,
      created_by
    )
    VALUES (
      'IN',
      'INR',
      15000,
      true,
      pg_catalog.statement_timestamp() + INTERVAL '1 day',
      99,
      '62000000-0000-0000-0000-000000000002'
    )$$,
  'P0001',
  'membership_pricing_window_overlap',
  'database trigger rejects overlapping pricing windows'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT quote.currency
    FROM public.get_membership_quote('IN') AS quote
  ),
  'INR',
  'country override takes precedence over the USD default'
);
SELECT is(
  (
    SELECT quote.term_months
    FROM public.get_membership_quote('IN') AS quote
  ),
  12::smallint,
  'membership quote captures the fixed twelve-month term'
);
SELECT is(
  (
    SELECT quote.pricing_region
    FROM public.get_membership_quote('FR') AS quote
  ),
  'DEFAULT',
  'unconfigured country uses the explicit default region'
);
SELECT is(
  (
    SELECT quote.payable_amount_minor
    FROM public.get_membership_quote('IN') AS quote
  ),
  14000::bigint,
  'fixed minor-unit discount is applied to the country override'
);
SELECT is(
  (
    SELECT quote.discount_amount_minor
    FROM public.get_membership_quote('US') AS quote
  ),
  333::bigint,
  'basis-point discount rounds down deterministically in minor units'
);
SELECT is(
  (
    SELECT quote.payable_amount_minor
    FROM public.get_membership_quote('US') AS quote
  ),
  668::bigint,
  'percentage quote has the expected nonnegative payable amount'
);
SELECT ok(
  (
    SELECT quote.country_verified = false
    FROM public.get_membership_quote('FR') AS quote
  ),
  'quote country is explicitly provisional until checkout verification'
);
SELECT set_config(
  'batch_c1.quote_id',
  (
    SELECT quote.quote_id::text
    FROM public.get_membership_quote('IN') AS quote
  ),
  true
);
SELECT is(
  (
    SELECT quote.user_id
    FROM public.get_own_membership_price_quote(
      current_setting('batch_c1.quote_id', true)::uuid
    ) AS quote
  ),
  '62000000-0000-0000-0000-000000000001'::uuid,
  'authenticated member can retrieve their own quote snapshot'
);
RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000006',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000006","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT set_config(
  'batch_c1.foreign_quote_id',
  (
    SELECT quote.quote_id::text
    FROM public.get_membership_quote('FR') AS quote
  ),
  true
);
RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_own_membership_price_quote(
      current_setting('batch_c1.foreign_quote_id', true)::uuid
    ) AS quote
  ),
  0,
  'authenticated member cannot retrieve another member quote'
);

SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('CA')$$,
  'P0001',
  'membership_regional_pricing_disabled',
  'disabled Canada pricing does not fall back to the USD default'
);
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('USA')$$,
  'P0001',
  'membership_country_invalid',
  'quote rejects an invalid country-code shape'
);
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('ZZ')$$,
  'P0001',
  'membership_country_invalid',
  'quote rejects a well-formed but unassigned country code'
);
SELECT ok(
  (
    SELECT quote.expires_at - quote.created_at = INTERVAL '15 minutes'
    FROM private.membership_price_quotes AS quote
    WHERE quote.user_id = '62000000-0000-0000-0000-000000000001'
      AND quote.country_code = 'IN'
    ORDER BY quote.created_at
    LIMIT 1
  ),
  'persisted quote expires exactly 15 minutes after creation'
);
SELECT ok(
  (
    SELECT quote.discount_amount_minor >= 0
      AND quote.payable_amount_minor > 0
      AND quote.payable_amount_minor =
        quote.base_amount_minor - quote.discount_amount_minor
    FROM private.membership_price_quotes AS quote
    WHERE quote.user_id = '62000000-0000-0000-0000-000000000001'
      AND quote.country_code = 'IN'
    ORDER BY quote.created_at
    LIMIT 1
  ),
  'stored quote snapshot contains a nonnegative final amount'
);

RESET ROLE;

SELECT throws_ok(
  $$UPDATE private.membership_price_quotes
    SET payable_amount_minor = payable_amount_minor + 1
    WHERE user_id = '62000000-0000-0000-0000-000000000001'
      AND country_code = 'IN'$$,
  'P0001',
  'membership_price_quote_immutable',
  'quote snapshot cannot be changed after creation'
);
SELECT throws_ok(
  $$UPDATE public.audit_log
    SET reason_code = 'changed'
    WHERE target_type = 'membership_pricing'
      AND action_type = 'membership_pricing_version_created'$$,
  'P0001',
  'audit_log_is_append_only',
  'pricing audit events remain immutable'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('IN')$$,
  'P0001',
  'email_unconfirmed',
  'unconfirmed members cannot request a price quote'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('IN')$$,
  'P0001',
  'profile_not_approved',
  'unapproved profiles cannot request a price quote'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000005',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000005","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('IN')$$,
  'P0001',
  'account_not_eligible_for_payment',
  'non-pending accounts cannot request an initial membership quote'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.get_membership_quote('IN')$$,
  'P0001',
  'member_role_required',
  'admins cannot use the member quote RPC'
);
SELECT lives_ok(
  $$SELECT * FROM public.admin_create_membership_pricing_version(
      'DEFAULT',
      'USD',
      12000,
      true,
      pg_catalog.statement_timestamp() + INTERVAL '1 day',
      NULL,
      NULL,
      NULL,
      'scheduled_update'
    )$$,
  'admin can schedule a later price version'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.membership_pricing_versions AS price
    WHERE price.region_code = 'DEFAULT'
  ),
  2,
  'scheduling preserves the previous pricing version'
);
SELECT is(
  (
    SELECT previous.annual_price_minor
    FROM private.membership_pricing_versions AS previous
    WHERE previous.region_code = 'DEFAULT'
      AND previous.pricing_version = 1
  ),
  10000::bigint,
  'historical annual price remains unchanged'
);
SELECT is(
  (
    SELECT previous.effective_until
    FROM private.membership_pricing_versions AS previous
    WHERE previous.region_code = 'DEFAULT'
      AND previous.pricing_version = 1
  ),
  (
    SELECT upcoming.effective_from
    FROM private.membership_pricing_versions AS upcoming
    WHERE upcoming.region_code = 'DEFAULT'
      AND upcoming.pricing_version = 2
  ),
  'adjacent pricing versions have contiguous nonoverlapping windows'
);
SELECT throws_ok(
  $$UPDATE private.membership_pricing_versions
    SET annual_price_minor = annual_price_minor + 1
    WHERE region_code = 'DEFAULT'
      AND pricing_version = 1$$,
  'P0001',
  'membership_pricing_history_immutable',
  'historical price amounts cannot be changed'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_type = 'membership_pricing'
      AND audit.action_type = 'membership_pricing_version_created'
  ),
  5,
  'each created price version has an audit event'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_type = 'membership_pricing'
      AND audit.action_type = 'membership_pricing_window_closed'
  ),
  1,
  'closing an open price window has an audit event'
);
SELECT is(
  (
    SELECT account.account_status::text
    FROM public.users AS account
    WHERE account.id = '62000000-0000-0000-0000-000000000001'
  ),
  'pending',
  'creating a quote does not activate the member account'
);
SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '62000000-0000-0000-0000-000000000001'
  ),
  'approved',
  'pricing does not change profile approval state'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.payments AS payment
    WHERE payment.user_id = '62000000-0000-0000-0000-000000000001'
  ),
  0,
  'quote creation does not create a payment'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '62000000-0000-0000-0000-000000000006',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"62000000-0000-0000-0000-000000000006","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles AS profile
    WHERE profile.user_id = '62000000-0000-0000-0000-000000000001'
  ),
  0,
  'pricing and profile approval do not grant discovery access'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
