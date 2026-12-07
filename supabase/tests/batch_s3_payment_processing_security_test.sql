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
  ('74000000-0000-4000-8000-000000000004', 'batch-s3-failed@example.invalid', pg_catalog.now(), '{}'::jsonb);

INSERT INTO public.profiles (user_id, profile_status)
VALUES
  ('74000000-0000-4000-8000-000000000001', 'approved'),
  ('74000000-0000-4000-8000-000000000002', 'approved'),
  ('74000000-0000-4000-8000-000000000003', 'approved'),
  ('74000000-0000-4000-8000-000000000004', 'approved');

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
VALUES (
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
SELECT * FROM finish();
ROLLBACK;
