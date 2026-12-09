-- Batch A1 consent and profile submission security tests.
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
  ('45000000-0000-0000-0000-000000000001', 'batch-a1-a@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000002', 'batch-a1-b@example.invalid', NULL, '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000003', 'batch-a1-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000004', 'batch-a1-d@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000005', 'batch-a1-e@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000006', 'batch-a1-f@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000007', 'batch-a1-g@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000008', 'batch-a1-h@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000009', 'batch-a1-i@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('45000000-0000-0000-0000-000000000010', 'batch-a1-j@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET role = 'admin'
WHERE id = '45000000-0000-0000-0000-000000000003';

INSERT INTO public.profiles (
  user_id,
  display_first_name,
  date_of_birth,
  gender,
  height_cm,
  marital_status,
  country_code,
  state_province,
  city,
  is_of_indian_origin,
  christian_faith_confirmed,
  denomination_code,
  baptized,
  faith_importance,
  faith_journey,
  church_attendance_status,
  education_level,
  occupation_category,
  occupation_title,
  employment_status,
  mother_tongue_code,
  about_me,
  willing_to_relocate,
  smoking,
  alcohol_use,
  has_children
)
SELECT
  member.user_id,
  'Member',
  DATE '1990-01-01',
  'male',
  180,
  'never_married',
  'US',
  'California',
  'San Diego',
  false,
  true,
  'baptist',
  true,
  'central_to_my_life',
  'A complete test faith journey.',
  'no',
  'bachelors',
  'engineering',
  'Engineer',
  'employed',
  'en',
  'A complete test profile.',
  'yes',
  'never',
  'never',
  false
FROM (
  VALUES
    ('45000000-0000-0000-0000-000000000001'::uuid),
    ('45000000-0000-0000-0000-000000000002'::uuid),
    ('45000000-0000-0000-0000-000000000003'::uuid),
    ('45000000-0000-0000-0000-000000000004'::uuid),
    ('45000000-0000-0000-0000-000000000005'::uuid),
    ('45000000-0000-0000-0000-000000000006'::uuid),
    ('45000000-0000-0000-0000-000000000007'::uuid),
    ('45000000-0000-0000-0000-000000000008'::uuid),
    ('45000000-0000-0000-0000-000000000009'::uuid),
    ('45000000-0000-0000-0000-000000000010'::uuid)
) AS member(user_id);

UPDATE public.profiles
SET display_first_name = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET profile_status = 'under_review'
WHERE user_id IN (
  '45000000-0000-0000-0000-000000000009',
  '45000000-0000-0000-0000-000000000010'
);

INSERT INTO public.private_contacts (
  user_id,
  legal_first_name,
  legal_last_name,
  phone_country_code,
  phone_number,
  phone_e164
)
SELECT
  member.user_id,
  'Test',
  'Member',
  '+1',
  member.phone_number,
  '+1' || member.phone_number
FROM (
  VALUES
    ('45000000-0000-0000-0000-000000000001'::uuid, '2025550101'),
    ('45000000-0000-0000-0000-000000000002'::uuid, '2025550102'),
    ('45000000-0000-0000-0000-000000000003'::uuid, '2025550103'),
    ('45000000-0000-0000-0000-000000000004'::uuid, '2025550104'),
    ('45000000-0000-0000-0000-000000000005'::uuid, '2025550105'),
    ('45000000-0000-0000-0000-000000000006'::uuid, '2025550106'),
    ('45000000-0000-0000-0000-000000000007'::uuid, '2025550107'),
    ('45000000-0000-0000-0000-000000000008'::uuid, '2025550108'),
    ('45000000-0000-0000-0000-000000000009'::uuid, '2025550109'),
    ('45000000-0000-0000-0000-000000000010'::uuid, '2025550110')
) AS member(user_id, phone_number);

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id <> '45000000-0000-0000-0000-000000000005';

INSERT INTO public.partner_preferences (
  user_id,
  minimum_age,
  maximum_age,
  faith_expectations
)
SELECT member.user_id, 18, 100, 'A Christian faith commitment.'
FROM (
  VALUES
    ('45000000-0000-0000-0000-000000000001'::uuid),
    ('45000000-0000-0000-0000-000000000002'::uuid),
    ('45000000-0000-0000-0000-000000000003'::uuid),
    ('45000000-0000-0000-0000-000000000004'::uuid),
    ('45000000-0000-0000-0000-000000000005'::uuid),
    ('45000000-0000-0000-0000-000000000006'::uuid),
    ('45000000-0000-0000-0000-000000000007'::uuid),
    ('45000000-0000-0000-0000-000000000008'::uuid),
    ('45000000-0000-0000-0000-000000000009'::uuid),
    ('45000000-0000-0000-0000-000000000010'::uuid)
) AS member(user_id);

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
  ('45100000-0000-0000-0000-000000000001', 'terms', 'v1', pg_catalog.repeat('a', 64), 'https://example.invalid/terms-v1', pg_catalog.now() - INTERVAL '1 day', true),
  ('45100000-0000-0000-0000-000000000002', 'privacy', 'v1', pg_catalog.repeat('b', 64), 'https://example.invalid/privacy-v1', pg_catalog.now() - INTERVAL '1 day', true),
  ('45100000-0000-0000-0000-000000000003', 'matrimonial_data_processing', 'v1', pg_catalog.repeat('c', 64), 'https://example.invalid/matrimonial-v1', pg_catalog.now() - INTERVAL '1 day', true),
  ('45100000-0000-0000-0000-000000000004', 'approved_profile_visibility', 'v1', pg_catalog.repeat('d', 64), 'https://example.invalid/visibility-v1', pg_catalog.now() - INTERVAL '1 day', true),
  ('45100000-0000-0000-0000-000000000005', 'final_declaration', 'v1', pg_catalog.repeat('e', 64), 'https://example.invalid/declaration-v1', pg_catalog.now() - INTERVAL '1 day', true),
  ('45100000-0000-0000-0000-000000000006', 'terms', 'v0', pg_catalog.repeat('f', 64), 'https://example.invalid/terms-v0', pg_catalog.now() - INTERVAL '2 days', false);

INSERT INTO public.consent_records (user_id, document_id)
SELECT member.user_id, document.id
FROM (
  VALUES
    ('45000000-0000-0000-0000-000000000001'::uuid),
    ('45000000-0000-0000-0000-000000000002'::uuid),
    ('45000000-0000-0000-0000-000000000003'::uuid),
    ('45000000-0000-0000-0000-000000000004'::uuid),
    ('45000000-0000-0000-0000-000000000005'::uuid),
    ('45000000-0000-0000-0000-000000000006'::uuid),
    ('45000000-0000-0000-0000-000000000009'::uuid),
    ('45000000-0000-0000-0000-000000000010'::uuid)
) AS member(user_id)
CROSS JOIN public.consent_documents AS document
WHERE document.is_current;

INSERT INTO public.consent_records (user_id, document_id)
SELECT '45000000-0000-0000-0000-000000000007'::uuid, document.id
FROM public.consent_documents AS document
WHERE document.is_current
  AND document.consent_type <> 'final_declaration';

INSERT INTO public.consent_records (user_id, document_id)
SELECT '45000000-0000-0000-0000-000000000008'::uuid, document.id
FROM public.consent_documents AS document
WHERE document.is_current
  AND document.consent_type <> 'terms';

INSERT INTO public.consent_records (user_id, document_id)
VALUES (
  '45000000-0000-0000-0000-000000000008',
  '45100000-0000-0000-0000-000000000006'
);

INSERT INTO private.consent_active_acceptances (
  user_id,
  document_id,
  consent_record_id
)
SELECT record.user_id, record.document_id, record.id
FROM public.consent_records AS record;

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order
)
VALUES
  ('45200000-0000-0000-0000-000000000001', '45000000-0000-0000-0000-000000000001', '45000000-0000-0000-0000-000000000001/45200000-0000-0000-0000-000000000001.webp', true, 1),
  ('45200000-0000-0000-0000-000000000002', '45000000-0000-0000-0000-000000000002', '45000000-0000-0000-0000-000000000002/45200000-0000-0000-0000-000000000002.webp', true, 1),
  ('45200000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-000000000003/45200000-0000-0000-0000-000000000003.webp', true, 1),
  ('45200000-0000-0000-0000-000000000004', '45000000-0000-0000-0000-000000000004', '45000000-0000-0000-0000-000000000004/45200000-0000-0000-0000-000000000004.webp', true, 1),
  ('45200000-0000-0000-0000-000000000005', '45000000-0000-0000-0000-000000000005', '45000000-0000-0000-0000-000000000005/45200000-0000-0000-0000-000000000005.webp', true, 1),
  ('45200000-0000-0000-0000-000000000007', '45000000-0000-0000-0000-000000000007', '45000000-0000-0000-0000-000000000007/45200000-0000-0000-0000-000000000007.webp', true, 1),
  ('45200000-0000-0000-0000-000000000008', '45000000-0000-0000-0000-000000000008', '45000000-0000-0000-0000-000000000008/45200000-0000-0000-0000-000000000008.webp', true, 1),
  ('45200000-0000-0000-0000-000000000009', '45000000-0000-0000-0000-000000000009', '45000000-0000-0000-0000-000000000009/45200000-0000-0000-0000-000000000009.webp', true, 1),
  ('45200000-0000-0000-0000-000000000010', '45000000-0000-0000-0000-000000000010', '45000000-0000-0000-0000-000000000010/45200000-0000-0000-0000-000000000010.webp', true, 1);

INSERT INTO storage.objects (bucket_id, name)
SELECT 'profile-photos', photo.storage_path
FROM public.photos AS photo
WHERE photo.user_id <> '45000000-0000-0000-0000-000000000006';

SELECT ok(
  to_regprocedure('public.submit_profile_for_review()') IS NOT NULL
    AND to_regprocedure('public.admin_review_profile(uuid,text,text,text,text)') IS NOT NULL
    AND to_regprocedure('public.accept_current_consent(uuid)') IS NOT NULL,
  'existing RPC signatures remain available'
);
SELECT ok(
  (
    SELECT procedure.prorettype = 'void'::regtype
    FROM pg_catalog.pg_proc AS procedure
    WHERE procedure.oid = to_regprocedure('public.submit_profile_for_review()')
  )
  AND (
    SELECT procedure.prorettype = 'void'::regtype
    FROM pg_catalog.pg_proc AS procedure
    WHERE procedure.oid = to_regprocedure('public.admin_review_profile(uuid,text,text,text,text)')
  )
  AND (
    SELECT procedure.prorettype = 'uuid'::regtype
    FROM pg_catalog.pg_proc AS procedure
    WHERE procedure.oid = to_regprocedure('public.accept_current_consent(uuid)')
  ),
  'existing RPC return types remain unchanged'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.submit_profile_for_review()', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.accept_current_consent(uuid)', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.admin_review_profile(uuid,text,text,text,text)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.submit_profile_for_review()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.accept_current_consent(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.admin_review_profile(uuid,text,text,text,text)', 'EXECUTE'),
  'RPC execution remains restricted to authenticated callers'
);
SELECT ok(
  NOT has_column_privilege('authenticated', 'public.users', 'account_status', 'UPDATE')
    AND NOT has_column_privilege('authenticated', 'public.profiles', 'profile_status', 'UPDATE'),
  'members cannot directly change account or profile status'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  '42501',
  'permission denied for function submit_profile_for_review',
  'anonymous caller cannot submit a profile'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.accept_current_consent(''45100000-0000-0000-0000-000000000001'')',
  'P0001',
  'email_unconfirmed',
  'unconfirmed email cannot accept consent'
);
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'email_unconfirmed',
  'unconfirmed email cannot submit'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.accept_current_consent(''45100000-0000-0000-0000-000000000001'')',
  'P0001',
  'member_role_required',
  'admin role cannot accept member consent'
);
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'member_role_required',
  'admin role cannot submit a member profile'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000004', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'basic_fields_incomplete',
  'incomplete profile cannot be submitted'
);
RESET ROLE;

UPDATE public.profiles
SET display_first_name = 'Member'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET country_code = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000004', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'location_incomplete',
  'country of residence is required for submission'
);
RESET ROLE;
UPDATE public.profiles
SET country_code = 'US'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET state_province = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'location_incomplete',
  'state or province of residence is required for submission'
);
RESET ROLE;
UPDATE public.profiles
SET state_province = 'California'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET city = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'location_incomplete',
  'city of residence is required for submission'
);
RESET ROLE;
UPDATE public.profiles
SET city = 'San Diego'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET is_of_indian_origin = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'location_incomplete',
  'Indian-origin Yes/No answer is required for submission'
);
RESET ROLE;
UPDATE public.profiles
SET is_of_indian_origin = false
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET christian_faith_confirmed = false
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'christian_faith_incomplete',
  'incomplete faith information remains required'
);
RESET ROLE;
UPDATE public.profiles
SET christian_faith_confirmed = true
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET church_attendance_status = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'church_information_incomplete',
  'church status remains required'
);
RESET ROLE;
UPDATE public.profiles
SET church_attendance_status = 'no'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET employment_status = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'education_and_career_incomplete',
  'education and career information remains required'
);
RESET ROLE;
UPDATE public.profiles
SET employment_status = 'employed'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.profiles
SET about_me = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'family_and_lifestyle_incomplete',
  'family and lifestyle information remains required'
);
RESET ROLE;
UPDATE public.profiles
SET about_me = 'A complete test profile.'
WHERE user_id = '45000000-0000-0000-0000-000000000004';

UPDATE public.partner_preferences
SET minimum_age = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000004';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'partner_preferences_incomplete',
  'partner preferences remain required'
);
RESET ROLE;
UPDATE public.partner_preferences
SET minimum_age = 18
WHERE user_id = '45000000-0000-0000-0000-000000000004';

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000005', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'phone_unverified',
  'unverified phone cannot be submitted'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000006', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'photos_incomplete',
  'profile without an active photo cannot be submitted'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000007', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000007","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'required_consent_missing_or_withdrawn',
  'missing current final declaration blocks submission'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000008', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'required_consent_missing_or_withdrawn',
  'acceptance of an outdated consent version does not satisfy current consent'
);
RESET ROLE;

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM public.payments AS payment
    WHERE payment.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  'valid submission fixture has no payment'
);

UPDATE public.profiles
SET
  profile_status = 'draft',
  is_of_indian_origin = true,
  indian_state_or_region = NULL,
  indian_city_or_region_of_origin = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000009';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000009', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  'SELECT public.submit_profile_for_review()',
  'Indian origin Yes with both optional origin details blank can submit'
);
RESET ROLE;

UPDATE public.profiles
SET
  profile_status = 'draft',
  is_of_indian_origin = true,
  indian_state_or_region = 'Kerala',
  indian_city_or_region_of_origin = 'Kochi'
WHERE user_id = '45000000-0000-0000-0000-000000000010';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000010', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000010","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  'SELECT public.submit_profile_for_review()',
  'Indian origin Yes with populated optional origin details can submit'
);
RESET ROLE;

UPDATE public.profiles
SET
  is_of_indian_origin = false,
  indian_state_or_region = NULL,
  indian_city_or_region_of_origin = NULL
WHERE user_id = '45000000-0000-0000-0000-000000000001';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  public.accept_current_consent('45100000-0000-0000-0000-000000000001'),
  (
    SELECT record.id
    FROM public.consent_records AS record
    WHERE record.user_id = '45000000-0000-0000-0000-000000000001'
      AND record.document_id = '45100000-0000-0000-0000-000000000001'
    ORDER BY record.accepted_at DESC
    LIMIT 1
  ),
  'repeated acceptance returns the existing immutable record'
);
SELECT lives_ok(
  'SELECT public.submit_profile_for_review()',
  'Indian origin No with blank optional origin details submits without payment'
);
SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  'under_review',
  'submission moves profile to under_review'
);
SELECT ok(
  (
    SELECT profile.submitted_at IS NOT NULL
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  'submission timestamp is recorded'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.consent_records AS record
    WHERE record.user_id = '45000000-0000-0000-0000-000000000001'
      AND record.document_id = '45100000-0000-0000-0000-000000000001'
  ),
  1,
  'repeated consent acceptance does not create another history record'
);

CREATE TEMP TABLE batch_a1_submitted_at_before_retry AS
SELECT profile.submitted_at
FROM public.profiles AS profile
WHERE profile.user_id = '45000000-0000-0000-0000-000000000001';

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  'SELECT public.submit_profile_for_review()',
  'repeated under-review submission is idempotent'
);
RESET ROLE;

SELECT ok(
  (
    SELECT profile.submitted_at = prior.submitted_at
    FROM public.profiles AS profile
    CROSS JOIN batch_a1_submitted_at_before_retry AS prior
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  'repeated submission preserves submitted_at'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_id = '45000000-0000-0000-0000-000000000001'
      AND audit.action_type = 'profile_submitted'
  ),
  1,
  'submission writes exactly one audit event across retries'
);

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.admin_review_profile(
      '45000000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'P0001',
  'all_active_photos_must_be_approved',
  'approval remains blocked until active photos are approved'
);
SELECT lives_ok(
  $$SELECT public.admin_review_photo(
      '45200000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'admin can approve the member photo'
);
SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '45000000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'admin approval succeeds after photo review'
);
RESET ROLE;

SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  'approved',
  'admin approval marks the profile approved'
);
SELECT is(
  (
    SELECT account.account_status::text
    FROM public.users AS account
    WHERE account.id = '45000000-0000-0000-0000-000000000001'
  ),
  'pending',
  'admin approval does not activate the account'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_id = '45000000-0000-0000-0000-000000000001'
      AND audit.action_type = 'profile_approved'
  ),
  1,
  'approval writes one audit event'
);

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000007', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000007","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000001'
  ),
  0,
  'approved profile is not discoverable to another pending member'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.accept_current_consent(''45100000-0000-0000-0000-000000000001'')',
  'P0001',
  'profile_not_editable_for_consent',
  'approved profile cannot accept consent through the editable-member RPC'
);
RESET ROLE;

UPDATE public.consent_documents
SET effective_at = pg_catalog.statement_timestamp() + INTERVAL '1 day'
WHERE id = '45100000-0000-0000-0000-000000000001';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000007', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000007","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.accept_current_consent(''45100000-0000-0000-0000-000000000001'')',
  'P0001',
  'consent_document_not_current',
  'future-effective consent document is not yet acceptable'
);
RESET ROLE;

UPDATE public.consent_documents
SET effective_at = pg_catalog.statement_timestamp() - INTERVAL '1 day'
WHERE id = '45100000-0000-0000-0000-000000000001';

UPDATE public.users
SET account_status = 'active'
WHERE id = '45000000-0000-0000-0000-000000000009';
SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000009', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  'SELECT public.accept_current_consent(''45100000-0000-0000-0000-000000000001'')',
  'P0001',
  'account_not_eligible_for_consent',
  'non-pending account cannot accept consent'
);
SELECT throws_ok(
  'SELECT public.submit_profile_for_review()',
  'P0001',
  'account_not_eligible_for_submission',
  'non-pending account cannot submit'
);
RESET ROLE;
UPDATE public.users
SET account_status = 'pending'
WHERE id = '45000000-0000-0000-0000-000000000009';

SELECT set_config('request.jwt.claim.sub', '45000000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"45000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '45000000-0000-0000-0000-000000000009',
      'changes_required',
      'missing_information',
      'Please update the profile.',
      'Internal review note.'
    )$$,
  'admin can request changes for an under-review profile'
);
SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '45000000-0000-0000-0000-000000000010',
      'rejected',
      'not_eligible',
      'This test profile is not eligible.'
    )$$,
  'admin can reject an under-review profile'
);
RESET ROLE;

SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000009'
  ),
  'changes_required',
  'request-changes decision preserves its profile transition'
);
SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '45000000-0000-0000-0000-000000000010'
  ),
  'rejected',
  'rejection preserves its profile transition'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_id = '45000000-0000-0000-0000-000000000009'
      AND audit.action_type = 'profile_changes_required'
  ),
  1,
  'request-changes decision retains audit logging'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log AS audit
    WHERE audit.target_id = '45000000-0000-0000-0000-000000000010'
      AND audit.action_type = 'profile_rejected'
  ),
  1,
  'rejection retains audit logging'
);

UPDATE public.photos
SET
  review_status = 'rejected',
  reviewed_at = pg_catalog.now(),
  reviewed_by = '45000000-0000-0000-0000-000000000003',
  rejection_reason_to_member = 'Please upload a different photo.'
WHERE id = '45200000-0000-0000-0000-000000000009';

SELECT throws_ok(
  $$UPDATE public.profiles
    SET profile_status = 'under_review'
    WHERE user_id = '45000000-0000-0000-0000-000000000009'$$,
  'P0001',
  'photos_rejected_require_removal',
  'resubmission is blocked while a rejected photo remains active'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000009',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000009","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.get_own_profile_review_message(),
  'Please update the profile.',
  'member can read the latest correction message for their own profile'
);
SELECT lives_ok(
  $$SELECT public.remove_own_photo(
      '45200000-0000-0000-0000-000000000009'
    )$$,
  'member can remove their rejected photo while correcting the profile'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000008',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000008","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.get_own_profile_review_message(),
  NULL,
  'member cannot read another profile correction message'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000010',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000010","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.get_own_profile_review_message(),
  'This test profile is not eligible.',
  'rejected member can read their own decision explanation'
);
RESET ROLE;

SELECT lives_ok(
  $$UPDATE public.profiles
    SET profile_status = 'under_review'
    WHERE user_id = '45000000-0000-0000-0000-000000000009'$$,
  'resubmission transition is available after removing the rejected photo'
);

SELECT * FROM finish();
ROLLBACK;
