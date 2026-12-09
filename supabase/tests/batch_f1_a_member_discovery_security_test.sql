-- Batch F1-A/F1-B/F2-A member discovery and interaction security tests.
-- Run only against an isolated disposable Supabase database after applying
-- all migrations. Never run against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
VALUES
  ('76000000-0000-4000-8000-000000000001', 'f1a-requester@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000002', 'f1a-pending@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000003', 'f1a-unpaid@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000004', 'f1a-expired@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000005', 'f1a-suspended@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000006', 'f1a-refunded@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000007', 'f1a-disputed@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000008', 'f1a-eligible-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000009', 'f1a-unapproved-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000010', 'f1a-unpaid-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000011', 'f1a-suspended-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000012', 'f1a-no-consent-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000013', 'f1a-withdrawn-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000014', 'f1a-future-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000015', 'f1a-deleted-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000016', 'f1a-admin-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000017', 'f1a-partial-refund-target@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('76000000-0000-4000-8000-000000000018', 'f1a-expired-target@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET account_status = 'active'
WHERE id IN (
  '76000000-0000-4000-8000-000000000001',
  '76000000-0000-4000-8000-000000000003',
  '76000000-0000-4000-8000-000000000004',
  '76000000-0000-4000-8000-000000000006',
  '76000000-0000-4000-8000-000000000007',
  '76000000-0000-4000-8000-000000000008',
  '76000000-0000-4000-8000-000000000009',
  '76000000-0000-4000-8000-000000000010',
  '76000000-0000-4000-8000-000000000012',
  '76000000-0000-4000-8000-000000000013',
  '76000000-0000-4000-8000-000000000014',
  '76000000-0000-4000-8000-000000000016',
  '76000000-0000-4000-8000-000000000017',
  '76000000-0000-4000-8000-000000000018'
);

UPDATE public.users
SET account_status = 'suspended'
WHERE id IN (
  '76000000-0000-4000-8000-000000000005',
  '76000000-0000-4000-8000-000000000011'
);

UPDATE public.users
SET account_status = 'deleted',
    deleted_at = pg_catalog.statement_timestamp()
WHERE id = '76000000-0000-4000-8000-000000000015';

UPDATE public.users
SET role = 'admin'
WHERE id = '76000000-0000-4000-8000-000000000016';

INSERT INTO public.profiles (
  user_id,
  discovery_id,
  profile_status,
  display_first_name,
  date_of_birth,
  gender,
  country_code,
  state_province,
  city,
  denomination_code,
  baptized,
  education_level,
  occupation_category
)
SELECT
  fixture.user_id,
  fixture.discovery_id,
  fixture.profile_status::public.profile_status,
  'F1A member',
  DATE '1990-01-01',
  'female'::public.member_gender,
  'US',
  'California',
  'San Diego',
  'baptist',
  true,
  'bachelors',
  'engineering'
FROM (
  VALUES
    ('76000000-0000-4000-8000-000000000001'::uuid, '76400000-0000-4000-8000-000000000001'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000002'::uuid, '76400000-0000-4000-8000-000000000002'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000003'::uuid, '76400000-0000-4000-8000-000000000003'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000004'::uuid, '76400000-0000-4000-8000-000000000004'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000005'::uuid, '76400000-0000-4000-8000-000000000005'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000006'::uuid, '76400000-0000-4000-8000-000000000006'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000007'::uuid, '76400000-0000-4000-8000-000000000007'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000008'::uuid, '76400000-0000-4000-8000-000000000008'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000009'::uuid, '76400000-0000-4000-8000-000000000009'::uuid, 'under_review'),
    ('76000000-0000-4000-8000-000000000010'::uuid, '76400000-0000-4000-8000-000000000010'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000011'::uuid, '76400000-0000-4000-8000-000000000011'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000012'::uuid, '76400000-0000-4000-8000-000000000012'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000013'::uuid, '76400000-0000-4000-8000-000000000013'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000014'::uuid, '76400000-0000-4000-8000-000000000014'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000015'::uuid, '76400000-0000-4000-8000-000000000015'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000016'::uuid, '76400000-0000-4000-8000-000000000016'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000017'::uuid, '76400000-0000-4000-8000-000000000017'::uuid, 'approved'),
    ('76000000-0000-4000-8000-000000000018'::uuid, '76400000-0000-4000-8000-000000000018'::uuid, 'approved')
) AS fixture(user_id, discovery_id, profile_status);

INSERT INTO public.partner_preferences (
  user_id,
  minimum_age,
  maximum_age
)
VALUES (
  '76000000-0000-4000-8000-000000000001',
  18,
  100
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_documents
    WHERE consent_type = 'approved_profile_visibility'
      AND is_current
  ),
  1,
  'exactly one current approved-profile visibility consent document exists'
);

INSERT INTO public.consent_records (user_id, document_id)
SELECT fixture.user_id, current_document.id
FROM (
  VALUES
    ('76000000-0000-4000-8000-000000000001'::uuid),
    ('76000000-0000-4000-8000-000000000002'::uuid),
    ('76000000-0000-4000-8000-000000000003'::uuid),
    ('76000000-0000-4000-8000-000000000004'::uuid),
    ('76000000-0000-4000-8000-000000000005'::uuid),
    ('76000000-0000-4000-8000-000000000006'::uuid),
    ('76000000-0000-4000-8000-000000000007'::uuid),
    ('76000000-0000-4000-8000-000000000008'::uuid),
    ('76000000-0000-4000-8000-000000000009'::uuid),
    ('76000000-0000-4000-8000-000000000010'::uuid),
    ('76000000-0000-4000-8000-000000000011'::uuid),
    ('76000000-0000-4000-8000-000000000013'::uuid),
    ('76000000-0000-4000-8000-000000000014'::uuid),
    ('76000000-0000-4000-8000-000000000015'::uuid),
    ('76000000-0000-4000-8000-000000000016'::uuid),
    ('76000000-0000-4000-8000-000000000017'::uuid),
    ('76000000-0000-4000-8000-000000000018'::uuid)
) AS fixture(user_id)
CROSS JOIN (
  SELECT id
  FROM public.consent_documents
  WHERE consent_type = 'approved_profile_visibility'
    AND is_current
) AS current_document;

INSERT INTO private.consent_active_acceptances (
  user_id,
  document_id,
  consent_record_id
)
SELECT record.user_id, record.document_id, record.id
FROM public.consent_records AS record
WHERE record.document_id IN (
    SELECT id
    FROM public.consent_documents
    WHERE consent_type = 'approved_profile_visibility'
      AND is_current
  )
  AND record.user_id IN (
    '76000000-0000-4000-8000-000000000001',
    '76000000-0000-4000-8000-000000000002',
    '76000000-0000-4000-8000-000000000003',
    '76000000-0000-4000-8000-000000000004',
    '76000000-0000-4000-8000-000000000005',
    '76000000-0000-4000-8000-000000000006',
    '76000000-0000-4000-8000-000000000007',
    '76000000-0000-4000-8000-000000000008',
    '76000000-0000-4000-8000-000000000009',
    '76000000-0000-4000-8000-000000000010',
    '76000000-0000-4000-8000-000000000011',
    '76000000-0000-4000-8000-000000000013',
    '76000000-0000-4000-8000-000000000014',
    '76000000-0000-4000-8000-000000000015',
    '76000000-0000-4000-8000-000000000016',
    '76000000-0000-4000-8000-000000000017',
    '76000000-0000-4000-8000-000000000018'
  )
  AND record.user_id <> '76000000-0000-4000-8000-000000000013';

INSERT INTO public.consent_withdrawals (consent_record_id, user_id)
SELECT record.id, record.user_id
FROM public.consent_records AS record
WHERE record.user_id = '76000000-0000-4000-8000-000000000013';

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
  ('76100000-0000-4000-8000-000000000001', '76000000-0000-4000-8000-000000000001', 'test_provider', 'membership', 10000, 'USD', 'f1a-requester', 'f1a-provider-001', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000002', '76000000-0000-4000-8000-000000000002', 'test_provider', 'membership', 10000, 'USD', 'f1a-pending', 'f1a-provider-002', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000004', '76000000-0000-4000-8000-000000000004', 'test_provider', 'membership', 10000, 'USD', 'f1a-expired', 'f1a-provider-004', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000005', '76000000-0000-4000-8000-000000000005', 'test_provider', 'membership', 10000, 'USD', 'f1a-suspended', 'f1a-provider-005', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000006', '76000000-0000-4000-8000-000000000006', 'test_provider', 'membership', 10000, 'USD', 'f1a-refunded', 'f1a-provider-006', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000007', '76000000-0000-4000-8000-000000000007', 'test_provider', 'membership', 10000, 'USD', 'f1a-disputed', 'f1a-provider-007', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000008', '76000000-0000-4000-8000-000000000008', 'test_provider', 'membership', 10000, 'USD', 'f1a-target', 'f1a-provider-008', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000009', '76000000-0000-4000-8000-000000000009', 'test_provider', 'membership', 10000, 'USD', 'f1a-unapproved-target', 'f1a-provider-009', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000011', '76000000-0000-4000-8000-000000000011', 'test_provider', 'membership', 10000, 'USD', 'f1a-suspended-target', 'f1a-provider-011', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000012', '76000000-0000-4000-8000-000000000012', 'test_provider', 'membership', 10000, 'USD', 'f1a-no-consent-target', 'f1a-provider-012', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000013', '76000000-0000-4000-8000-000000000013', 'test_provider', 'membership', 10000, 'USD', 'f1a-withdrawn-target', 'f1a-provider-013', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000014', '76000000-0000-4000-8000-000000000014', 'test_provider', 'membership', 10000, 'USD', 'f1a-future-target', 'f1a-provider-014', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000015', '76000000-0000-4000-8000-000000000015', 'test_provider', 'membership', 10000, 'USD', 'f1a-deleted-target', 'f1a-provider-015', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000016', '76000000-0000-4000-8000-000000000016', 'test_provider', 'membership', 10000, 'USD', 'f1a-admin-target', 'f1a-provider-016', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000017', '76000000-0000-4000-8000-000000000017', 'test_provider', 'membership', 10000, 'USD', 'f1a-partial-refund-target', 'f1a-provider-017', 'paid', pg_catalog.now()),
  ('76100000-0000-4000-8000-000000000018', '76000000-0000-4000-8000-000000000018', 'test_provider', 'membership', 10000, 'USD', 'f1a-expired-target', 'f1a-provider-018', 'paid', pg_catalog.now());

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
    ('76000000-0000-4000-8000-000000000001'::uuid, '76100000-0000-4000-8000-000000000001'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000002'::uuid, '76100000-0000-4000-8000-000000000002'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000004'::uuid, '76100000-0000-4000-8000-000000000004'::uuid, true, false),
    ('76000000-0000-4000-8000-000000000005'::uuid, '76100000-0000-4000-8000-000000000005'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000006'::uuid, '76100000-0000-4000-8000-000000000006'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000007'::uuid, '76100000-0000-4000-8000-000000000007'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000008'::uuid, '76100000-0000-4000-8000-000000000008'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000009'::uuid, '76100000-0000-4000-8000-000000000009'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000011'::uuid, '76100000-0000-4000-8000-000000000011'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000012'::uuid, '76100000-0000-4000-8000-000000000012'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000013'::uuid, '76100000-0000-4000-8000-000000000013'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000014'::uuid, '76100000-0000-4000-8000-000000000014'::uuid, false, true),
    ('76000000-0000-4000-8000-000000000015'::uuid, '76100000-0000-4000-8000-000000000015'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000016'::uuid, '76100000-0000-4000-8000-000000000016'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000017'::uuid, '76100000-0000-4000-8000-000000000017'::uuid, false, false),
    ('76000000-0000-4000-8000-000000000018'::uuid, '76100000-0000-4000-8000-000000000018'::uuid, true, false)
) AS fixture(user_id, payment_id, is_expired, is_future)
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN fixture.is_expired
      THEN pg_catalog.statement_timestamp() - INTERVAL '13 months'
    WHEN fixture.is_future
      THEN pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ELSE pg_catalog.statement_timestamp() - INTERVAL '1 minute'
  END AS starts_at
) AS period;

UPDATE public.payments
SET status = CASE user_id
      WHEN '76000000-0000-4000-8000-000000000006' THEN 'refunded'
      WHEN '76000000-0000-4000-8000-000000000007' THEN 'disputed'
      WHEN '76000000-0000-4000-8000-000000000017' THEN 'partially_refunded'
    END
WHERE id IN (
  '76100000-0000-4000-8000-000000000006',
  '76100000-0000-4000-8000-000000000007',
  '76100000-0000-4000-8000-000000000017'
);

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order,
  review_status,
  reviewed_at,
  reviewed_by,
  removed_at
)
VALUES
  (
    '76300000-0000-4000-8000-000000000001',
    '76000000-0000-4000-8000-000000000008',
    '76000000-0000-4000-8000-000000000008/76300000-0000-4000-8000-000000000001.webp',
    true,
    1,
    'approved',
    pg_catalog.now(),
    '76000000-0000-4000-8000-000000000001',
    NULL
  ),
  (
    '76300000-0000-4000-8000-000000000002',
    '76000000-0000-4000-8000-000000000008',
    '76000000-0000-4000-8000-000000000008/76300000-0000-4000-8000-000000000002.webp',
    false,
    2,
    'pending',
    NULL,
    NULL,
    NULL
  ),
  (
    '76300000-0000-4000-8000-000000000003',
    '76000000-0000-4000-8000-000000000008',
    '76000000-0000-4000-8000-000000000008/76300000-0000-4000-8000-000000000003.webp',
    false,
    3,
    'rejected',
    pg_catalog.now(),
    '76000000-0000-4000-8000-000000000001',
    NULL
  ),
  (
    '76300000-0000-4000-8000-000000000004',
    '76000000-0000-4000-8000-000000000008',
    '76000000-0000-4000-8000-000000000008/76300000-0000-4000-8000-000000000004.webp',
    false,
    4,
    'approved',
    pg_catalog.now(),
    '76000000-0000-4000-8000-000000000001',
    pg_catalog.now()
  );

SELECT ok(
  pg_catalog.to_regprocedure(
    'public.search_discoverable_members(integer,integer,smallint,smallint,text,text,text,text,text,boolean)'
  ) IS NOT NULL
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.search_discoverable_members(integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.search_discoverable_members(integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.search_discoverable_members(integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND pg_catalog.to_regprocedure(
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)'
  ) IS NOT NULL
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.get_discoverable_member_profile(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.resolve_discoverable_photo_storage_path(uuid,uuid,uuid)',
    'EXECUTE'
  ) = false
  AND pg_catalog.has_function_privilege(
    'service_role',
    'public.resolve_discoverable_photo_storage_path(uuid,uuid,uuid)',
    'EXECUTE'
  ),
  'search overload permissions and discovery signing roles are restricted as intended'
);

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'pending requester cannot discover members'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'approved but unpaid requester cannot discover members'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'expired requester membership does not authorize discovery'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'suspended requester cannot discover members'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000006', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000006","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'refunded requester cannot discover members'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000007', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000007","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'disputed requester cannot discover members'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000016', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000016","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.search_discoverable_members('explore')),
  0,
  'administrator role cannot use member discovery'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore')
  ),
  1,
  'active paid approved requester sees only the eligible target'
);

SELECT is(
  (
    SELECT discovery.profile_id
    FROM public.search_discoverable_members('explore') AS discovery
  ),
  '76400000-0000-4000-8000-000000000008'::uuid,
  'search returns a public profile identifier and excludes the requester'
);

SELECT ok(
  (
    SELECT discovery.primary_photo_id
    FROM public.search_discoverable_members('explore') AS discovery
  ) = '76300000-0000-4000-8000-000000000001'
  AND (
    SELECT pg_catalog.array_agg(
      photos.photo_id
      ORDER BY photos.photo_id
    )
    FROM public.get_discoverable_member_profile(
      (
        '76400000-0000-4000-8000-000000000008'::uuid
      )
    ) AS detail
    CROSS JOIN LATERAL pg_catalog.unnest(detail.approved_photo_ids)
      AS photos(photo_id)
  ) = ARRAY['76300000-0000-4000-8000-000000000001'::uuid],
  'only active approved photos are returned; pending, rejected, and removed photos are excluded'
);

SELECT ok(
  NOT (
    SELECT pg_catalog.to_jsonb(discovery)
      ?| ARRAY[
        'user_id',
        'email',
        'phone_number',
        'date_of_birth',
        'storage_path',
        'payment_id',
        'consent_record_id',
        'approved_by',
        'profile_status'
      ]
    FROM public.search_discoverable_members('explore') AS discovery
  )
  AND (
    SELECT discovery.profile_id
    FROM public.search_discoverable_members('explore') AS discovery
  ) <> '76000000-0000-4000-8000-000000000008',
  'discovery returns only allowlisted fields and does not expose Auth IDs or private data'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000008'
    )
  ),
  1,
  'eligible profile detail is available to an authorized requester'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000001'
    )
  ),
  0,
  'requester cannot retrieve their own profile through discovery detail'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members(
      'explore',
      p_minimum_age => 30,
      p_maximum_age => 40,
      p_country_code => 'US',
      p_state_province => 'California',
      p_city => 'San Diego',
      p_education_level => 'bachelors',
      p_denomination_code => 'baptist',
      p_baptized => true
    )
  ),
  1,
  'supported filters match exact values without dynamic SQL'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore', p_country_code => 'CA')
  ),
  0,
  'valid filters exclude nonmatching eligible profiles'
);

SELECT throws_ok(
  $$SELECT * FROM public.search_discoverable_members('explore', p_page => 51)$$,
  '22023',
  'discovery_filter_invalid',
  'pagination page count is bounded'
);

SELECT throws_ok(
  $$SELECT * FROM public.search_discoverable_members('explore', p_page_size => 21)$$,
  '22023',
  'discovery_filter_invalid',
  'page size cannot exceed twenty'
);

SELECT throws_ok(
  $$SELECT * FROM public.search_discoverable_members(
      'explore',
      p_minimum_age => 41,
      p_maximum_age => 40
    )$$,
  '22023',
  'discovery_filter_invalid',
  'inverted age filters are rejected'
);

SELECT throws_ok(
  $$SELECT * FROM public.search_discoverable_members('explore', p_country_code => 'ZZ')$$,
  '22023',
  'discovery_filter_invalid',
  'unassigned country filters are rejected'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000012'
    )
  ),
  0,
  'target without active visibility consent is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000013'
    )
  ),
  0,
  'target who withdrew visibility consent is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000009'
    )
  ),
  0,
  'unapproved target profile is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000010'
    )
  ),
  0,
  'unpaid target profile is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000011'
    )
  ),
  0,
  'suspended target profile is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000014'
    )
  ),
  0,
  'membership that has not started does not authorize the target'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000015'
    )
  ),
  0,
  'deleted target account is inaccessible'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000016'
    )
  ),
  0,
  'administrator account is not a discoverable member'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000017'
    )
  ),
  0,
  'partially refunded membership is not discoverable'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000018'
    )
  ),
  0,
  'expired target membership is inaccessible'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege(
    'authenticated',
    'private.memberships',
    'SELECT'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated',
    'private.member_discovery_authorized(uuid)',
    'EXECUTE'
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'profiles'
      AND policy.policyname = 'profiles_select_own'
      AND policy.roles = ARRAY['authenticated'::name]
      AND policy.qual ILIKE '%auth.uid%'
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'photos'
      AND policy.policyname = 'photos_select_own'
      AND policy.roles = ARRAY['authenticated'::name]
      AND policy.qual ILIKE '%auth.uid%'
  ),
  'private entitlement data stays inaccessible and owner-only RLS remains'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles AS profile
    WHERE profile.user_id = '76000000-0000-4000-8000-000000000008'
  ),
  0,
  'direct profile table access cannot bypass discovery eligibility'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.photos AS photo
    WHERE photo.user_id = '76000000-0000-4000-8000-000000000008'
  ),
  0,
  'direct photo table access cannot bypass discovery eligibility'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.submit_profile_for_review()',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.admin_review_profile(uuid,text,text,text,text)',
    'EXECUTE'
  )
  AND EXISTS (
    SELECT 1
    FROM public.search_discoverable_members('explore') AS discovery
    WHERE discovery.profile_id = (
      '76400000-0000-4000-8000-000000000008'::uuid
    )
  ),
  'existing onboarding and administrator RPC permissions remain available'
);

RESET ROLE;

SELECT set_config('request.jwt.claim.role', 'service_role', true);
SET LOCAL ROLE service_role;
SELECT is(
  public.resolve_discoverable_photo_storage_path(
    '76000000-0000-4000-8000-000000000001',
    '76400000-0000-4000-8000-000000000008',
    '76300000-0000-4000-8000-000000000001'
  ),
  '76000000-0000-4000-8000-000000000008/76300000-0000-4000-8000-000000000001.webp',
  'trusted server-only resolver returns a path only for an approved active photo'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

UPDATE public.users
SET account_status = 'suspended'
WHERE id = '76000000-0000-4000-8000-000000000008';

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore')
  ),
  0,
  'a newly suspended target is excluded on the next discovery statement'
);

SELECT ok(
  pg_catalog.pg_get_functiondef(
    'private.is_active_paid_member(uuid)'::regprocedure
  ) ILIKE '%starts_at <= pg_catalog.statement_timestamp()%'
  AND pg_catalog.pg_get_functiondef(
    'private.is_active_paid_member(uuid)'::regprocedure
  ) ILIKE '%expires_at > pg_catalog.statement_timestamp()%'
  AND pg_catalog.pg_get_functiondef(
    'private.is_active_paid_member(uuid)'::regprocedure
  ) ILIKE '%payment.status = ''paid''%',
  'shared entitlement predicate rechecks start, expiry, and verified payment state per statement'
);

RESET ROLE;
UPDATE public.users
SET account_status = 'active'
WHERE id = '76000000-0000-4000-8000-000000000008';
UPDATE public.partner_preferences
SET preferred_indian_regions = ARRAY['Punjab']::text[]
WHERE user_id = '76000000-0000-4000-8000-000000000001';

-- Batch F1-B assertions reuse these rolled-back synthetic member fixtures.
SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.get_own_membership_summary()',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.get_own_membership_summary()',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.get_own_membership_summary()',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.update_own_partner_preferences(smallint,smallint,text[],text[],text[],text,text[],text[],text[],text,text,text)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.update_own_partner_preferences(smallint,smallint,text[],text[],text[],text,text[],text[],text[],text,text,text)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.update_own_partner_preferences(smallint,smallint,text[],text[],text[],text,text[],text[],text[],text,text,text)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  ),
  'F1-B RPCs are restricted to authenticated execution'
);

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT summary.membership_status
    FROM public.get_own_membership_summary() AS summary
  ),
  'active',
  'membership summary reports the authenticated member''s active period'
);

SELECT is(
  (
    SELECT summary.term_months
    FROM public.get_own_membership_summary() AS summary
  ),
  12::smallint,
  'membership summary preserves the fixed twelve-month term'
);

SELECT is(
  public.update_own_partner_preferences(
    p_minimum_age => 18::smallint,
    p_maximum_age => 18::smallint,
    p_preferred_country_codes => ARRAY[]::text[],
    p_preferred_states_provinces => ARRAY[]::text[],
    p_preferred_denomination_codes => ARRAY[]::text[],
    p_baptized_partner_requirement => NULL,
    p_preferred_marital_statuses => NULL,
    p_preferred_education_levels => ARRAY[]::text[],
    p_preferred_language_codes => ARRAY[]::text[],
    p_relocation_expectation => NULL,
    p_faith_expectations => 'Shared faith and values.',
    p_other_preferences => NULL
  ),
  true,
  'active approved paid member can update their own preferences'
);

SELECT ok(
  (
    SELECT preferences.preferred_indian_regions =
      ARRAY['Punjab']::text[]
      AND preferences.maximum_age = 18
    FROM public.partner_preferences AS preferences
    WHERE preferences.user_id = auth.uid()
  ),
  'the owner RPC updates preference fields without clearing unrelated saved preferences'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('recommended')
  ),
  0,
  'recommended matches apply the member''s saved preferences'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore')
  ),
  1,
  'explicit search does not silently intersect saved preferences'
);

SELECT throws_ok(
  $$SELECT * FROM public.search_discoverable_members('unknown')$$,
  '22023',
  'discovery_filter_invalid',
  'search mode must be an explicit supported mode'
);

SELECT throws_ok(
  $$SELECT public.update_own_partner_preferences(
      p_minimum_age => 18::smallint,
      p_maximum_age => 100::smallint,
      p_preferred_country_codes => ARRAY['ZZ']::text[],
      p_preferred_states_provinces => ARRAY[]::text[],
      p_preferred_denomination_codes => ARRAY[]::text[],
      p_baptized_partner_requirement => NULL,
      p_preferred_marital_statuses => NULL,
      p_preferred_education_levels => ARRAY[]::text[],
      p_preferred_language_codes => ARRAY[]::text[],
      p_relocation_expectation => NULL,
      p_faith_expectations => 'Shared faith and values.',
      p_other_preferences => NULL
    )$$,
  '22023',
  'partner_preferences_invalid',
  'preference RPC rejects unassigned country codes'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT summary.membership_status
    FROM public.get_own_membership_summary() AS summary
  ),
  'not_started',
  'membership summary for a pending member reports no membership period'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore')
  ),
  0,
  'new search mode still denies pending unpaid members'
);

SELECT throws_ok(
  $$SELECT public.update_own_partner_preferences(
      p_minimum_age => 18::smallint,
      p_maximum_age => 100::smallint,
      p_preferred_country_codes => ARRAY[]::text[],
      p_preferred_states_provinces => ARRAY[]::text[],
      p_preferred_denomination_codes => ARRAY[]::text[],
      p_baptized_partner_requirement => NULL,
      p_preferred_marital_statuses => NULL,
      p_preferred_education_levels => ARRAY[]::text[],
      p_preferred_language_codes => ARRAY[]::text[],
      p_relocation_expectation => NULL,
      p_faith_expectations => 'Shared faith and values.',
      p_other_preferences => NULL
    )$$,
  '42501',
  'partner_preferences_update_forbidden',
  'pending approved-but-unpaid member cannot use the active-member preference update RPC'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT summary.membership_status
    FROM public.get_own_membership_summary() AS summary
  ),
  'expired',
  'membership summary identifies an expired membership'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000016', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000016","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_own_membership_summary()
  ),
  0,
  'administrator cannot read member membership summary'
);

SELECT throws_ok(
  $$SELECT public.update_own_partner_preferences(
      p_minimum_age => 18::smallint,
      p_maximum_age => 100::smallint,
      p_preferred_country_codes => ARRAY[]::text[],
      p_preferred_states_provinces => ARRAY[]::text[],
      p_preferred_denomination_codes => ARRAY[]::text[],
      p_baptized_partner_requirement => NULL,
      p_preferred_marital_statuses => NULL,
      p_preferred_education_levels => ARRAY[]::text[],
      p_preferred_language_codes => ARRAY[]::text[],
      p_relocation_expectation => NULL,
      p_faith_expectations => 'Shared faith and values.',
      p_other_preferences => NULL
    )$$,
  '42501',
  'partner_preferences_update_forbidden',
  'administrator cannot update member preferences through the owner RPC'
);

RESET ROLE;

-- F2-A member interaction permissions and state-transition assertions.
SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.send_member_interest(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.accept_member_interest(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.decline_member_interest(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.withdraw_member_interest(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.block_member(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.unblock_member(uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.report_member(uuid,text,text)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.admin_list_member_reports(text)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.admin_review_member_report(uuid,text,text)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.send_member_interest(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.send_member_interest(uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.report_member(uuid,text,text)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.report_member(uuid,text,text)',
    'EXECUTE'
  ),
  'F2-A RPCs are authenticated-only, with server-side authorization'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.member_interests'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.member_blocks'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.member_reports'::regclass
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.member_interests',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.member_blocks',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.member_reports',
    'SELECT'
  )
  AND NOT pg_catalog.has_table_privilege(
    'service_role',
    'public.member_reports',
    'SELECT'
  ),
  'interaction tables have RLS enabled and no direct member or service-role access'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS idx
    WHERE idx.indexrelid =
      'public.member_interests_one_pending_per_direction'::regclass
      AND idx.indisunique
      AND idx.indpred IS NOT NULL
  )
  AND EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS idx
    WHERE idx.indexrelid =
      'public.member_blocks_one_active_direction'::regclass
      AND idx.indisunique
      AND idx.indpred IS NOT NULL
  )
  AND pg_catalog.pg_get_functiondef(
    'public.send_member_interest(uuid)'::regprocedure
  ) ILIKE '%pg_advisory_xact_lock%'
  AND pg_catalog.pg_get_functiondef(
    'public.accept_member_interest(uuid)'::regprocedure
  ) ILIKE '%FOR UPDATE%'
  AND pg_catalog.pg_get_functiondef(
    'public.decline_member_interest(uuid)'::regprocedure
  ) ILIKE '%FOR UPDATE%',
  'concurrent sends are serialized and pending/decision uniqueness is database-enforced'
);

SELECT ok(
  (
    SELECT pg_catalog.prosecdef
      AND 'search_path=""' = ANY(pg_catalog.proconfig)
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.report_member(uuid,text,text)'::regprocedure
  )
  AND (
    SELECT pg_catalog.prosecdef
      AND 'search_path=""' = ANY(pg_catalog.proconfig)
    FROM pg_catalog.pg_proc
    WHERE oid =
      'public.admin_review_member_report(uuid,text,text)'::regprocedure
  ),
  'report submission and administrator review use SECURITY DEFINER with an empty search_path'
);

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.send_member_interest('76400000-0000-4000-8000-000000000008'),
  true,
  'active approved paid member can send a directed interest'
);

SELECT is(
  public.send_member_interest('76400000-0000-4000-8000-000000000008'),
  true,
  'repeated send is idempotent while the same directed interest is pending'
);

SELECT is(
  public.withdraw_member_interest('76400000-0000-4000-8000-000000000008'),
  true,
  'sender can withdraw their own pending interest'
);

SELECT is(
  public.send_member_interest('76400000-0000-4000-8000-000000000008'),
  true,
  'sender may explicitly create a new interest after withdrawing an earlier one'
);

SELECT throws_ok(
  $$SELECT public.accept_member_interest(
      '76400000-0000-4000-8000-000000000001'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a sender cannot accept their own outgoing interest'
);

SELECT throws_ok(
  $$SELECT public.decline_member_interest(
      '76400000-0000-4000-8000-000000000001'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a sender cannot decline their own outgoing interest'
);

SELECT ok(
  (
    SELECT pg_catalog.count(*)::integer = 1
    FROM public.list_own_sent_interests() AS interest
    WHERE interest.profile_id =
      '76400000-0000-4000-8000-000000000008'
      AND interest.status = 'pending'
  ),
  'sent-interest listing returns only the authenticated member''s pending request'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000008', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.send_member_interest('76400000-0000-4000-8000-000000000001'),
  true,
  'a reciprocal interest remains a separate directed request'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.list_own_sent_interests() AS interest
    WHERE interest.profile_id =
      '76400000-0000-4000-8000-000000000001'
      AND interest.status = 'pending'
  ),
  1,
  'crossed requests remain an independent outgoing request'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.list_own_received_interests() AS interest
    WHERE interest.profile_id =
      '76400000-0000-4000-8000-000000000001'
      AND interest.status = 'pending'
  ),
  1,
  'the reciprocal request is a separate incoming interaction'
);

SELECT throws_ok(
  $$SELECT public.decline_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a sender cannot decline their own outgoing interest'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.decline_member_interest('76400000-0000-4000-8000-000000000008'),
  true,
  'only the recipient can decline a pending interest'
);

SELECT throws_ok(
  $$SELECT public.admin_list_member_reports('pending')$$,
  '42501',
  'admin_access_required',
  'ordinary members cannot read the administrator report queue'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000008', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.accept_member_interest('76400000-0000-4000-8000-000000000001'),
  true,
  'only the recipient can accept and establish an accepted connection'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.list_own_accepted_connections() AS connection
    WHERE connection.profile_id =
      '76400000-0000-4000-8000-000000000001'
  ),
  1,
  'accepted connections include the other member without exposing contact data'
);

SELECT is(
  public.accept_member_interest('76400000-0000-4000-8000-000000000001'),
  true,
  'repeating an accepted decision is idempotent'
);

SELECT is(
  public.block_member('76400000-0000-4000-8000-000000000001'),
  true,
  'member can block another eligible member'
);

SELECT is(
  public.block_member('76400000-0000-4000-8000-000000000001'),
  true,
  'repeating an active block is idempotent'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.list_own_blocked_members() AS blocked
    WHERE blocked.profile_id =
      '76400000-0000-4000-8000-000000000001'
  ),
  1,
  'blocked-member listing is scoped to the authenticated blocker'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.search_discoverable_members('explore') AS result
    WHERE result.profile_id =
      '76400000-0000-4000-8000-000000000001'
  ),
  0,
  'an active block hides the blocker from the other member''s discovery results'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_discoverable_member_profile(
      '76400000-0000-4000-8000-000000000001'
    )
  ),
  0,
  'an active block also denies profile details'
);

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000001'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'an active block prevents a reverse interaction'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000008', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000001'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a block prevents interaction from either direction'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a block prevents interaction from the blocked member in the reverse direction'
);

SELECT throws_ok(
  $$SELECT public.unblock_member(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'only the member who created a block can remove it'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000008', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.unblock_member('76400000-0000-4000-8000-000000000001'),
  true,
  'the blocker can unblock a member'
);

SELECT is(
  public.unblock_member('76400000-0000-4000-8000-000000000001'),
  true,
  'repeating unblock is idempotent'
);

RESET ROLE;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.member_interests
    WHERE sender_user_id =
        '76000000-0000-4000-8000-000000000001'
      AND recipient_user_id =
        '76000000-0000-4000-8000-000000000008'
      AND status = 'accepted'
  ),
  1,
  'unblocking does not mutate accepted interaction history'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.member_interests
    WHERE sender_user_id =
        '76000000-0000-4000-8000-000000000008'
      AND recipient_user_id =
        '76000000-0000-4000-8000-000000000001'
      AND status = 'declined'
  ),
  1,
  'unblocking does not restore a declined request'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.member_interests
    WHERE sender_user_id =
        '76000000-0000-4000-8000-000000000001'
      AND recipient_user_id =
        '76000000-0000-4000-8000-000000000008'
      AND status = 'withdrawn'
  ),
  1,
  'unblocking preserves withdrawn request history'
);

SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.report_member(
    '76400000-0000-4000-8000-000000000008',
    'harassment',
    'A report requiring administrator review.'
  ),
  true,
  'member can submit a private report about a profile'
);

SELECT is(
  public.report_member(
    '76400000-0000-4000-8000-000000000008',
    'other',
    'Second report for rate-limit coverage.'
  ),
  true,
  'a second report is recorded for the rolling report limit'
);

SELECT is(
  public.report_member(
    '76400000-0000-4000-8000-000000000008',
    'other',
    'Third report for rate-limit coverage.'
  ),
  true,
  'a third report is recorded for the rolling report limit'
);

SELECT is(
  public.report_member(
    '76400000-0000-4000-8000-000000000008',
    'other',
    'Fourth report for rate-limit coverage.'
  ),
  true,
  'a fourth report is recorded for the rolling report limit'
);

SELECT is(
  public.report_member(
    '76400000-0000-4000-8000-000000000008',
    'other',
    'Fifth report for rate-limit coverage.'
  ),
  true,
  'a fifth report is recorded for the rolling report limit'
);

SELECT throws_ok(
  $$SELECT public.report_member(
      '76400000-0000-4000-8000-000000000008',
      'other',
      'Sixth report exceeds the limit.'
    )$$,
  'P0001',
  'member_report_rate_limited',
  'report submissions are limited to five per reporter in a rolling 24-hour window'
);

SELECT throws_ok(
  $$SELECT public.report_member(
      '76400000-0000-4000-8000-000000000001',
      'other',
      'Cannot report oneself.'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'a member cannot report their own profile'
);

SELECT throws_ok(
  $$SELECT * FROM public.member_reports$$,
  '42501',
  NULL,
  'members cannot read private report records directly'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000016', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000016","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT ok(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.admin_list_member_reports('pending')
  ) = 5,
  'administrator can read the bounded pending report queue'
);

SELECT is(
  public.admin_review_member_report(
    (
      SELECT report.report_id
      FROM public.admin_list_member_reports('pending') AS report
      ORDER BY report.created_at
      LIMIT 1
    ),
    'reviewed',
    'Reviewed by the isolated F2-A security test.'
  ),
  true,
  'administrator can review a report through the audited RPC'
);

SELECT is(
  public.admin_review_member_report(
    (
      SELECT report.report_id
      FROM public.admin_list_member_reports('pending') AS report
      ORDER BY report.created_at
      LIMIT 1
    ),
    'closed',
    'Closed by the isolated F2-A security test.'
  ),
  true,
  'administrator can close a reviewed report'
);

RESET ROLE;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_type = 'member_report'
      AND audit.action_type IN (
        'reviewed_member_report',
        'closed_member_report'
      )
  ),
  2,
  'administrator report transitions create append-only audit events'
);

SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'unpaid members cannot send interests'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'expired members cannot send interests'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'suspended members cannot send interests'
);

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '76000000-0000-4000-8000-000000000009', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"76000000-0000-4000-8000-000000000009","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.send_member_interest(
      '76400000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'member_interaction_forbidden',
  'unapproved profiles cannot send interests'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
