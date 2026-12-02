-- Phase 4A phone and consent security test plan.
-- Run only against an isolated disposable Supabase database after all four
-- Phase 4A migrations have been applied. Do not run against hosted DEV.
-- Two-session acceptance/withdrawal serialization should be verified manually
-- against an isolated database after this SQL test plan passes.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  (
    '40000000-0000-0000-0000-000000000001',
    'phase-4a-phone-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    'phase-4a-phone-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id)
VALUES
  ('40000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000002');

INSERT INTO public.private_contacts (
  user_id,
  phone_country_code,
  phone_number,
  phone_e164
)
VALUES
  (
    '40000000-0000-0000-0000-000000000001',
    '+1',
    '2025550101',
    '+12025550101'
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    '+1',
    '2025550102',
    '+12025550102'
  );

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id = '40000000-0000-0000-0000-000000000001';

INSERT INTO public.consent_documents (
  id,
  consent_type,
  version,
  content_hash,
  document_url,
  effective_at,
  is_current
)
VALUES
  (
    '41000000-0000-0000-0000-000000000001',
    'terms',
    'old',
    pg_catalog.repeat('a', 64),
    'https://example.invalid/terms-old',
    pg_catalog.now() - INTERVAL '2 days',
    false
  ),
  (
    '41000000-0000-0000-0000-000000000002',
    'terms',
    'current',
    pg_catalog.repeat('b', 64),
    'https://example.invalid/terms-current',
    pg_catalog.now() - INTERVAL '1 day',
    true
  );

SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'verified_phone_e164',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'verified_phone_e164',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_verified_at',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_verified_at',
    'UPDATE'
  ),
  'members have no direct write privileges on trusted phone verification fields'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.consent_documents'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.consent_records'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.consent_withdrawals'::regclass
  ),
  'RLS is enabled on all consent tables'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.consent_documents', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.consent_records', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.consent_withdrawals', 'SELECT'),
  'anon has no consent-table access'
);

SELECT throws_ok(
  $$INSERT INTO public.consent_documents (
      consent_type,
      version,
      content_hash,
      document_url,
      effective_at,
      is_current
    )
    VALUES (
      'terms',
      'second-current',
      pg_catalog.repeat('c', 64),
      'https://example.invalid/terms-second',
      pg_catalog.now(),
      true
    )$$,
  '23505',
  NULL,
  'only one current document per consent type can be configured'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '40000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$UPDATE public.private_contacts
    SET verified_phone_e164 = '+12025550999'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly set verified_phone_e164'
);

SELECT throws_ok(
  $$UPDATE public.private_contacts
    SET phone_verified_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly set phone_verified_at'
);

SELECT lives_ok(
  $$UPDATE public.private_contacts
    SET
      phone_number = '2025550199',
      phone_e164 = '+12025550199'
    WHERE user_id = (SELECT auth.uid())$$,
  'member can change their current phone during onboarding'
);

SELECT ok(
  (
    SELECT verified_phone_e164 IS NULL
      AND phone_verified_at IS NULL
    FROM public.private_contacts
    WHERE user_id = (SELECT auth.uid())
  ),
  'changing current phone invalidates the previous verification'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_records
    WHERE user_id = '40000000-0000-0000-0000-000000000002'
  ),
  0,
  'member cannot read another member consent acceptance history'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_withdrawals
    WHERE user_id = '40000000-0000-0000-0000-000000000002'
  ),
  0,
  'member cannot read another member consent withdrawal history'
);

SELECT throws_ok(
  $$SELECT public.accept_current_consent(
      '41000000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'consent_document_not_current',
  'acceptance is restricted to the current document version'
);

SELECT lives_ok(
  $$SELECT public.accept_current_consent(
      '41000000-0000-0000-0000-000000000002'
    )$$,
  'member can record acceptance of the current document version'
);

SELECT is(
  public.accept_current_consent(
    '41000000-0000-0000-0000-000000000002'
  ),
  (
    SELECT record.id
    FROM public.consent_records AS record
    WHERE record.user_id = (SELECT auth.uid())
      AND record.document_id = '41000000-0000-0000-0000-000000000002'
      AND NOT EXISTS (
        SELECT 1
        FROM public.consent_withdrawals AS withdrawal
        WHERE withdrawal.consent_record_id = record.id
      )
  ),
  'repeated acceptance returns the existing active acceptance'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_records AS record
    WHERE record.user_id = (SELECT auth.uid())
      AND record.document_id = '41000000-0000-0000-0000-000000000002'
  ),
  1,
  'repeated acceptance does not create duplicate history rows'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'private.consent_active_acceptances',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.consent_active_acceptances',
    'INSERT'
  ),
  'members cannot read or write the private active-acceptance index'
);

RESET ROLE;
SELECT throws_ok(
  $$INSERT INTO private.consent_active_acceptances (
      user_id,
      document_id,
      consent_record_id
    )
    SELECT record.user_id, record.document_id, record.id
    FROM public.consent_records AS record
    WHERE record.user_id = '40000000-0000-0000-0000-000000000001'
      AND record.document_id = '41000000-0000-0000-0000-000000000002'
    LIMIT 1$$,
  '23505',
  NULL,
  'database primary key prevents a second active acceptance for the same document'
);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$UPDATE public.consent_records
    SET accepted_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'acceptance evidence cannot be edited by a member'
);

SELECT throws_ok(
  $$DELETE FROM public.consent_records
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'acceptance evidence cannot be deleted by a member'
);

SELECT lives_ok(
  $$SELECT public.withdraw_own_consent(
      (
        SELECT id
        FROM public.consent_records
        WHERE user_id = (SELECT auth.uid())
          AND document_id = '41000000-0000-0000-0000-000000000002'
      )
    )$$,
  'member can create an immutable withdrawal event for own consent'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_records AS record
    WHERE record.user_id = (SELECT auth.uid())
      AND record.document_id = '41000000-0000-0000-0000-000000000002'
      AND NOT EXISTS (
        SELECT 1
        FROM public.consent_withdrawals AS withdrawal
        WHERE withdrawal.consent_record_id = record.id
      )
  ),
  0,
  'withdrawal removes the corresponding acceptance from the active set'
);

SELECT lives_ok(
  $$SELECT public.accept_current_consent(
      '41000000-0000-0000-0000-000000000002'
    )$$,
  'member can create a new acceptance after withdrawing the prior one'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_records AS record
    WHERE record.user_id = (SELECT auth.uid())
      AND record.document_id = '41000000-0000-0000-0000-000000000002'
      AND NOT EXISTS (
        SELECT 1
        FROM public.consent_withdrawals AS withdrawal
        WHERE withdrawal.consent_record_id = record.id
      )
  ),
  1,
  're-acceptance creates exactly one active acceptance'
);

SELECT throws_ok(
  $$UPDATE public.consent_withdrawals
    SET withdrawn_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'withdrawal evidence cannot be edited by a member'
);

SELECT throws_ok(
  $$DELETE FROM public.consent_withdrawals
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'withdrawal evidence cannot be deleted by a member'
);

SELECT throws_ok(
  $$INSERT INTO public.consent_documents (
      consent_type,
      version,
      content_hash,
      document_url,
      effective_at,
      is_current
    )
    VALUES (
      'terms',
      'second-current',
      pg_catalog.repeat('c', 64),
      'https://example.invalid/terms-second',
      pg_catalog.now(),
      true
    )$$,
  '42501',
  NULL,
  'members cannot publish or change the current consent document'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
