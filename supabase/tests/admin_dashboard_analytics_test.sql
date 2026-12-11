-- Admin dashboard analytics security and aggregate accuracy tests.
-- Run only against a fresh, isolated disposable Supabase database after all
-- migrations are installed. Never run this test against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id, email, email_confirmed_at, raw_user_meta_data
)
VALUES
  ('82600000-0000-4000-8000-000000000001', 'analytics-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000002', 'analytics-paid@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000003', 'analytics-review@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000004', 'analytics-suspended@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000005', 'analytics-deletion@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000006', 'analytics-deleted@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000007', 'analytics-scheduled@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('82600000-0000-4000-8000-000000000008', 'analytics-expired@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET account_status = 'active'::public.account_status,
    role = CASE
      WHEN id = '82600000-0000-4000-8000-000000000001'
        THEN 'admin'::public.user_role
      ELSE role
    END
WHERE id IN (
  '82600000-0000-4000-8000-000000000001',
  '82600000-0000-4000-8000-000000000002',
  '82600000-0000-4000-8000-000000000003',
  '82600000-0000-4000-8000-000000000007',
  '82600000-0000-4000-8000-000000000008'
);

UPDATE public.users
SET account_status = 'suspended'::public.account_status
WHERE id = '82600000-0000-4000-8000-000000000004';

UPDATE public.users
SET account_status = 'deletion_requested'::public.account_status
WHERE id = '82600000-0000-4000-8000-000000000005';

UPDATE public.users
SET account_status = 'deleted'::public.account_status,
    deleted_at = pg_catalog.statement_timestamp()
WHERE id = '82600000-0000-4000-8000-000000000006';

INSERT INTO public.profiles (user_id, profile_status, country_code)
VALUES
  ('82600000-0000-4000-8000-000000000002', 'approved', 'US'),
  ('82600000-0000-4000-8000-000000000003', 'under_review', 'US'),
  ('82600000-0000-4000-8000-000000000007', 'approved', 'US'),
  ('82600000-0000-4000-8000-000000000008', 'approved', 'US');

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
  '82800000-0000-4000-8000-000000000001',
  'US',
  'USD',
  12,
  12000,
  true,
  pg_catalog.statement_timestamp() - INTERVAL '1 hour',
  9101,
  '82600000-0000-4000-8000-000000000001'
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
VALUES (
  '82900000-0000-4000-8000-000000000001',
  '82600000-0000-4000-8000-000000000002',
  '82800000-0000-4000-8000-000000000001',
  'US',
  'US',
  'USD',
  12,
  12000,
  0,
  12000,
  9101,
  false,
  pg_catalog.statement_timestamp(),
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
  provider_payment_id,
  status,
  paid_at,
  membership_price_quote_id,
  provider_billing_country,
  provider_billing_country_verified_at
)
VALUES
  (
    '82700000-0000-4000-8000-000000000001',
    '82600000-0000-4000-8000-000000000002',
    'test_provider',
    'membership',
    12000,
    'USD',
    'analytics-paid-membership',
    'analytics-paid-payment-reference',
    'paid',
    pg_catalog.statement_timestamp(),
    '82900000-0000-4000-8000-000000000001',
    'CA',
    pg_catalog.statement_timestamp()
  ),
  (
    '82700000-0000-4000-8000-000000000002',
    '82600000-0000-4000-8000-000000000007',
    'test_provider',
    'membership',
    6000,
    'USD',
    'analytics-expired-membership',
    'analytics-expired-payment-reference',
    'paid',
    pg_catalog.statement_timestamp(),
    NULL,
    NULL,
    NULL
  ),
  (
    '82700000-0000-4000-8000-000000000003',
    '82600000-0000-4000-8000-000000000007',
    'test_provider',
    'membership',
    7000,
    'USD',
    'analytics-scheduled-membership',
    'analytics-scheduled-payment-reference',
    'paid',
    pg_catalog.statement_timestamp(),
    NULL,
    NULL,
    NULL
  ),
  (
    '82700000-0000-4000-8000-000000000004',
    '82600000-0000-4000-8000-000000000008',
    'test_provider',
    'membership',
    8000,
    'USD',
    'analytics-expired-only-membership',
    'analytics-expired-only-payment-reference',
    'paid',
    pg_catalog.statement_timestamp(),
    NULL,
    NULL,
    NULL
  ),
  (
    '82700000-0000-4000-8000-000000000005',
    '82600000-0000-4000-8000-000000000002',
    'test_provider',
    'membership',
    3000,
    'USD',
    'analytics-fully-refunded-payment',
    'analytics-fully-refunded-reference',
    'paid',
    pg_catalog.statement_timestamp(),
    NULL,
    NULL,
    NULL
  ),
  (
    '82700000-0000-4000-8000-000000000006',
    '82600000-0000-4000-8000-000000000002',
    'test_provider',
    'membership',
    4000,
    'USD',
    'analytics-disputed-payment',
    'analytics-disputed-reference',
    'disputed',
    pg_catalog.statement_timestamp(),
    NULL,
    NULL,
    NULL
  );

INSERT INTO private.memberships (
  id, user_id, verified_payment_id, starts_at, expires_at
)
VALUES
  (
    '82a00000-0000-4000-8000-000000000001',
    '82600000-0000-4000-8000-000000000002',
    '82700000-0000-4000-8000-000000000001',
    pg_catalog.statement_timestamp() - INTERVAL '12 months'
      + INTERVAL '10 days',
    (
      pg_catalog.statement_timestamp() - INTERVAL '12 months'
        + INTERVAL '10 days'
    ) + INTERVAL '12 months'
  ),
  (
    '82a00000-0000-4000-8000-000000000002',
    '82600000-0000-4000-8000-000000000007',
    '82700000-0000-4000-8000-000000000002',
    pg_catalog.statement_timestamp() - INTERVAL '13 months',
    (
      pg_catalog.statement_timestamp() - INTERVAL '13 months'
    ) + INTERVAL '12 months'
  ),
  (
    '82a00000-0000-4000-8000-000000000003',
    '82600000-0000-4000-8000-000000000007',
    '82700000-0000-4000-8000-000000000003',
    pg_catalog.statement_timestamp() + INTERVAL '2 days',
    (
      pg_catalog.statement_timestamp() + INTERVAL '2 days'
    ) + INTERVAL '12 months'
  ),
  (
    '82a00000-0000-4000-8000-000000000004',
    '82600000-0000-4000-8000-000000000008',
    '82700000-0000-4000-8000-000000000004',
    pg_catalog.statement_timestamp() - INTERVAL '13 months',
    (
      pg_catalog.statement_timestamp() - INTERVAL '13 months'
    ) + INTERVAL '12 months'
  );

INSERT INTO public.payment_refunds (
  payment_id,
  provider,
  provider_refund_id,
  amount_minor,
  status
)
VALUES (
  '82700000-0000-4000-8000-000000000002',
  'test_provider',
  'analytics-expired-refund-reference',
  500,
  'succeeded'
),
(
  '82700000-0000-4000-8000-000000000005',
  'test_provider',
  'analytics-fully-refunded-refund-reference',
  3000,
  'succeeded'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated', 'public.admin_get_dashboard_analytics()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.admin_get_dashboard_analytics()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role', 'public.admin_get_dashboard_analytics()', 'EXECUTE'
  ),
  'analytics RPC execute permission is restricted to authenticated callers'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82600000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82600000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'total_registered',
  '7',
  'registration total includes member accounts, including retained deleted accounts, but excludes administrators'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'active_accounts',
  '4',
  'active-account count excludes non-active member states'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'active_paid_members',
  '1',
  'active paid members use the canonical eligibility helper'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'pending_profile_approval',
  '1',
  'pending profile approval counts under-review profiles for non-deleted members'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'suspended_members',
  '1',
  'suspended member count uses account lifecycle state'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'deletion_requests',
  '1',
  'deletion requests use the account deletion-request state'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'deleted_accounts',
  '1',
  'retained deleted accounts have a separately visible historical count'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'registrations_last_7_days',
  '7',
  'seven-day registrations use the bounded rolling window'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'members' ->> 'registrations_last_30_days',
  '7',
  '30-day registrations use the bounded rolling window'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'memberships' ->> 'active_paid_memberships',
  '1',
  'active paid membership count is unique per eligible member'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'memberships' ->> 'expired_memberships',
  '1',
  'a future scheduled period prevents an older period from being counted as the latest expired membership'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'memberships' ->> 'expiring_within_30_days',
  '1',
  'expiring membership count includes only active paid periods expiring within 30 days'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'payments' ->> 'successful_payments',
  '6',
  'historically successful payments include paid, partially refunded, fully refunded, and disputed transactions once each'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'payments' -> 'gross_successful_membership_collections',
  '[{"currency":"USD","amount_minor":"40000"}]'::jsonb,
  'gross successful membership collections are grouped by currency in minor units'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'payments' -> 'recorded_refunds',
  '[{"currency":"USD","amount_minor":"3500"}]'::jsonb,
  'succeeded recorded refunds are grouped by currency without double counting events'
);
SELECT is(
  public.admin_get_dashboard_analytics() -> 'payments' ->> 'pending_country_mismatch_reviews',
  '1',
  'verified billing-country mismatches without a review are pending'
);
SELECT ok(
  public.admin_get_dashboard_analytics()::text
    NOT LIKE '%82600000-0000-4000-8000-000000000002%',
  'analytics response contains aggregate values but no member identifiers'
);

RESET ROLE;
SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '82600000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"82600000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.admin_get_dashboard_analytics()$$,
  '42501',
  'admin_access_required',
  'non-administrator callers cannot read aggregate analytics'
);

SELECT * FROM finish();

ROLLBACK;
