-- Phase 4A payment, refund, and audit security test plan.
-- Run only against an isolated disposable Supabase database after all four
-- Phase 4A migrations have been applied. Do not run against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    '43000000-0000-0000-0000-000000000001',
    'phase-4a-payments-a@example.invalid',
    '{}'::jsonb
  ),
  (
    '43000000-0000-0000-0000-000000000002',
    'phase-4a-payments-b@example.invalid',
    '{}'::jsonb
  );

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_checkout_session_id,
  provider_payment_id,
  status,
  paid_at
)
VALUES
  (
    '43100000-0000-0000-0000-000000000001',
    '43000000-0000-0000-0000-000000000001',
    'stripe',
    1000,
    'USD',
    'phase-4a-payment-a-1',
    'checkout-a-1',
    'provider-payment-a-1',
    'paid',
    pg_catalog.now()
  ),
  (
    '43100000-0000-0000-0000-000000000002',
    '43000000-0000-0000-0000-000000000001',
    'stripe',
    700,
    'USD',
    'phase-4a-payment-a-2',
    'checkout-a-2',
    'provider-payment-a-2',
    'paid',
    pg_catalog.now()
  ),
  (
    '43200000-0000-0000-0000-000000000001',
    '43000000-0000-0000-0000-000000000002',
    'stripe',
    1000,
    'USD',
    'phase-4a-payment-b-1',
    'checkout-b-1',
    'provider-payment-b-1',
    'paid',
    pg_catalog.now()
  );

SELECT lives_ok(
  $$INSERT INTO public.payment_refunds (
      payment_id,
      provider,
      provider_refund_id,
      amount_minor,
      status,
      reason_code
    )
    VALUES (
      '43100000-0000-0000-0000-000000000001',
      'stripe',
      'provider-refund-a-1',
      300,
      'succeeded',
      'test_partial'
    )$$,
  'first successful partial refund is recorded as an individual event'
);

SELECT lives_ok(
  $$INSERT INTO public.payment_refunds (
      payment_id,
      provider,
      provider_refund_id,
      amount_minor,
      status,
      reason_code
    )
    VALUES (
      '43100000-0000-0000-0000-000000000001',
      'stripe',
      'provider-refund-a-2',
      300,
      'succeeded',
      'test_second_partial'
    )$$,
  'second successful partial refund is recorded independently'
);

SELECT is(
  (
    SELECT amount_minor - COALESCE((
      SELECT pg_catalog.sum(refund.amount_minor)
      FROM public.payment_refunds AS refund
      WHERE refund.payment_id = payment.id
        AND refund.status = 'succeeded'
    ), 0)
    FROM public.payments AS payment
    WHERE payment.id = '43100000-0000-0000-0000-000000000001'
  ),
  400::numeric,
  'successful partial refund reduces effective captured amount'
);

SELECT throws_ok(
  $$INSERT INTO public.payment_refunds (
      payment_id,
      provider,
      provider_refund_id,
      amount_minor,
      status,
      reason_code
    )
    VALUES (
      '43100000-0000-0000-0000-000000000001',
      'stripe',
      'provider-refund-a-3',
      500,
      'succeeded',
      'test_over_refund'
    )$$,
  'P0001',
  'refund_total_exceeds_captured_amount',
  'successful cumulative refunds cannot exceed captured payment amount'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      amount_minor,
      currency,
      application_idempotency_key,
      provider_payment_id,
      status,
      paid_at
    )
    VALUES (
      '43000000-0000-0000-0000-000000000001',
      'stripe',
      1000,
      'USD',
      'phase-4a-payment-duplicate-provider-id',
      'provider-payment-a-1',
      'paid',
      pg_catalog.now()
    )$$,
  '23505',
  NULL,
  'duplicate provider payment identifier is rejected for idempotent event handling'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      amount_minor,
      currency,
      application_idempotency_key,
      provider_checkout_session_id
    )
    VALUES (
      '43000000-0000-0000-0000-000000000001',
      'stripe',
      1000,
      'USD',
      'phase-4a-payment-duplicate-app-key',
      'checkout-a-1'
    )$$,
  '23505',
  NULL,
  'duplicate provider checkout-session identifier is rejected'
);

SELECT throws_ok(
  $$INSERT INTO public.payments (
      user_id,
      provider,
      amount_minor,
      currency,
      application_idempotency_key
    )
    VALUES (
      '43000000-0000-0000-0000-000000000001',
      'stripe',
      1000,
      'USD',
      'phase-4a-payment-a-1'
    )$$,
  '23505',
  NULL,
  'duplicate application idempotency key is rejected'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.payments', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.payments', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.payment_refunds', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.payment_refunds', 'UPDATE'),
  'members cannot create trusted payments or change payment/refund status'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.audit_log', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.audit_log', 'DELETE'),
  'members cannot write, edit, or delete audit records'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.payments', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.payment_refunds', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.audit_log', 'SELECT'),
  'anon has no payment, refund, or audit access'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '43000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"43000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.payments
    WHERE user_id = '43000000-0000-0000-0000-000000000002'
  ),
  0,
  'member cannot read another member payments'
);

SELECT throws_ok(
  $$UPDATE public.payments
    SET status = 'paid'
    WHERE id = '43100000-0000-0000-0000-000000000001'$$,
  '42501',
  NULL,
  'member cannot mark a payment paid'
);

SELECT throws_ok(
  $$INSERT INTO public.audit_log (
      actor_kind,
      action_type,
      target_type,
      target_id
    )
    VALUES (
      'member',
      'forged_event',
      'payment',
      '43100000-0000-0000-0000-000000000001'
    )$$,
  '42501',
  NULL,
  'member cannot write audit records'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log
  ),
  0,
  'member cannot read audit records'
);

RESET ROLE;

SELECT throws_ok(
  $$UPDATE public.audit_log
    SET action_type = 'changed'
    WHERE target_id = '43100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'audit_log_is_append_only',
  'audit log rejects updates'
);

SELECT throws_ok(
  $$DELETE FROM public.audit_log
    WHERE target_id = '43100000-0000-0000-0000-000000000001'$$,
  'P0001',
  'audit_log_is_append_only',
  'audit log rejects deletes'
);

SELECT * FROM finish();
ROLLBACK;
