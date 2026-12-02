-- Phase 4A submission and admin workflow test plan.
-- Run only against an isolated disposable Supabase database after all four
-- Phase 4A migrations have been applied. Do not run against hosted DEV.
-- Run the concurrency cases noted at the end in two independent DB sessions.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
VALUES
  (
    '44000000-0000-0000-0000-000000000001',
    'phase-4a-submit-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000002',
    'phase-4a-admin@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000003',
    'phase-4a-submit-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000004',
    'phase-4a-submit-c@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

UPDATE public.users
SET role = 'admin'
WHERE id = '44000000-0000-0000-0000-000000000002';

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
VALUES
  (
    '44000000-0000-0000-0000-000000000001',
    'Member A',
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
    'A test faith journey.',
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
  ),
  (
    '44000000-0000-0000-0000-000000000003',
    'Member B',
    DATE '1990-01-01',
    'female',
    165,
    'never_married',
    'US',
    'Oregon',
    'Portland',
    false,
    true,
    'baptist',
    true,
    'central_to_my_life',
    'A test faith journey.',
    'no',
    'bachelors',
    'engineering',
    'Engineer',
    'employed',
    'en',
    'A test profile.',
    'yes',
    'never',
    'never',
    false
  ),
  (
    '44000000-0000-0000-0000-000000000004',
    'Member C',
    DATE '1990-01-01',
    'female',
    165,
    'never_married',
    'US',
    'Oregon',
    'Portland',
    false,
    true,
    'baptist',
    true,
    'central_to_my_life',
    'A test faith journey.',
    'no',
    'bachelors',
    'engineering',
    'Engineer',
    'employed',
    'en',
    'A test profile.',
    'yes',
    'never',
    'never',
    false
  );

UPDATE public.profiles
SET profile_status = 'under_review'
WHERE user_id IN (
  '44000000-0000-0000-0000-000000000003',
  '44000000-0000-0000-0000-000000000004'
);

INSERT INTO public.private_contacts (
  user_id,
  legal_first_name,
  legal_last_name,
  phone_country_code,
  phone_number,
  phone_e164
)
VALUES (
  '44000000-0000-0000-0000-000000000001',
  'Member',
  'A',
  '+1',
  '2025550201',
  '+12025550201'
);

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id = '44000000-0000-0000-0000-000000000001';

INSERT INTO public.partner_preferences (
  user_id,
  minimum_age,
  maximum_age,
  faith_expectations
)
VALUES (
  '44000000-0000-0000-0000-000000000001',
  18,
  100,
  'A Christian faith commitment.'
);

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
    '44100000-0000-0000-0000-000000000001',
    'terms',
    'v1',
    pg_catalog.repeat('a', 64),
    'https://example.invalid/terms',
    pg_catalog.now() - INTERVAL '1 day',
    true
  ),
  (
    '44100000-0000-0000-0000-000000000002',
    'privacy',
    'v1',
    pg_catalog.repeat('b', 64),
    'https://example.invalid/privacy',
    pg_catalog.now() - INTERVAL '1 day',
    true
  ),
  (
    '44100000-0000-0000-0000-000000000003',
    'matrimonial_data_processing',
    'v1',
    pg_catalog.repeat('c', 64),
    'https://example.invalid/matrimonial-data',
    pg_catalog.now() - INTERVAL '1 day',
    true
  ),
  (
    '44100000-0000-0000-0000-000000000004',
    'approved_profile_visibility',
    'v1',
    pg_catalog.repeat('d', 64),
    'https://example.invalid/visibility',
    pg_catalog.now() - INTERVAL '1 day',
    true
  ),
  (
    '44100000-0000-0000-0000-000000000005',
    'final_declaration',
    'v1',
    pg_catalog.repeat('e', 64),
    'https://example.invalid/declaration',
    pg_catalog.now() - INTERVAL '1 day',
    true
  );

INSERT INTO public.consent_records (user_id, document_id)
VALUES
  (
    '44000000-0000-0000-0000-000000000001',
    '44100000-0000-0000-0000-000000000001'
  ),
  (
    '44000000-0000-0000-0000-000000000001',
    '44100000-0000-0000-0000-000000000002'
  ),
  (
    '44000000-0000-0000-0000-000000000001',
    '44100000-0000-0000-0000-000000000003'
  ),
  (
    '44000000-0000-0000-0000-000000000001',
    '44100000-0000-0000-0000-000000000004'
  ),
  (
    '44000000-0000-0000-0000-000000000001',
    '44100000-0000-0000-0000-000000000005'
  );

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order
)
VALUES
  (
    '44200000-0000-0000-0000-000000000001',
    '44000000-0000-0000-0000-000000000001',
    '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000001.webp',
    true,
    1
  ),
  (
    '44200000-0000-0000-0000-000000000002',
    '44000000-0000-0000-0000-000000000001',
    '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000002.webp',
    false,
    2
  );

INSERT INTO storage.objects (bucket_id, name)
VALUES
  (
    'profile-photos',
    '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000001.webp'
  ),
  (
    'profile-photos',
    '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000002.webp'
  );

CREATE FUNCTION pg_temp.profile_submit_error()
RETURNS text
LANGUAGE plpgsql
AS $function$
DECLARE
  v_state text;
  v_message text;
BEGIN
  PERFORM public.submit_profile_for_review();
  RETURN 'NO_ERROR';
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS
    v_state = RETURNED_SQLSTATE,
    v_message = MESSAGE_TEXT;
  RETURN v_state || ':' || v_message;
END;
$function$;

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:payment_pricing_configuration_unavailable',
  'complete applicant is blocked while trusted registration pricing is unconfigured'
);

SELECT throws_ok(
  $$UPDATE public.profiles
    SET profile_status = 'approved'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly change profile_status'
);

RESET ROLE;

UPDATE auth.users
SET email_confirmed_at = NULL
WHERE id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:email_unconfirmed',
  'unconfirmed email independently blocks submission'
);
RESET ROLE;
UPDATE auth.users
SET email_confirmed_at = pg_catalog.now()
WHERE id = '44000000-0000-0000-0000-000000000001';

UPDATE public.users
SET account_status = 'active'
WHERE id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:account_not_eligible_for_submission',
  'non-pending account independently blocks submission'
);
RESET ROLE;
UPDATE public.users
SET account_status = 'pending'
WHERE id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET date_of_birth = CURRENT_DATE - INTERVAL '17 years'
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:minimum_age_not_met',
  'applicant younger than 18 independently fails the age gate'
);
RESET ROLE;
UPDATE public.profiles
SET date_of_birth = DATE '1990-01-01'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET display_first_name = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:basic_fields_incomplete',
  'missing required basic profile data independently blocks submission'
);
RESET ROLE;
UPDATE public.profiles
SET display_first_name = 'Member A'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.private_contacts
SET verified_phone_e164 = '+12025550999'
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:phone_unverified',
  'verification snapshot for a different current phone fails the phone gate'
);
RESET ROLE;
UPDATE public.private_contacts
SET verified_phone_e164 = phone_e164
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET city = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:location_incomplete',
  'missing required location data independently blocks submission'
);
RESET ROLE;
UPDATE public.profiles
SET city = 'San Diego'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET is_of_indian_origin = true
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:location_incomplete',
  'Indian-origin applicants must provide an Indian state or region'
);
RESET ROLE;
UPDATE public.profiles
SET is_of_indian_origin = false
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET baptized = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:christian_faith_incomplete',
  'missing required Christian faith data independently blocks submission'
);
RESET ROLE;
UPDATE public.profiles
SET baptized = true
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET denomination_code = 'other', denomination_other = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:christian_faith_incomplete',
  'other denomination requires the denomination_other description'
);
RESET ROLE;
UPDATE public.profiles
SET denomination_code = 'baptist'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET church_attendance_status = 'yes'
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:church_information_incomplete',
  'yes church attendance requires all required current church details'
);
RESET ROLE;
UPDATE public.profiles
SET church_attendance_status = 'no'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET
  church_attendance_status = 'yes',
  church_name = 'Test Church',
  church_country_code = 'US',
  church_city = 'San Diego',
  attendance_frequency = 'weekly',
  ministry_involvement = true,
  ministry_description = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:church_information_incomplete',
  'ministry involvement requires a ministry description'
);
RESET ROLE;
UPDATE public.profiles
SET
  church_attendance_status = 'no',
  church_name = NULL,
  church_country_code = NULL,
  church_city = NULL,
  attendance_frequency = NULL,
  ministry_involvement = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET occupation_title = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:education_and_career_incomplete',
  'missing required education or career data independently blocks submission'
);
RESET ROLE;
UPDATE public.profiles
SET occupation_title = 'Engineer'
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.profiles
SET
  has_children = true,
  number_of_children = NULL,
  children_living_with_member = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:family_and_lifestyle_incomplete',
  'has_children requires child count and living arrangement'
);
RESET ROLE;
UPDATE public.profiles
SET has_children = false
WHERE user_id = '44000000-0000-0000-0000-000000000001';

UPDATE public.partner_preferences
SET minimum_age = NULL, maximum_age = NULL
WHERE user_id = '44000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:partner_preferences_incomplete',
  'missing required partner age range independently blocks submission'
);
RESET ROLE;
UPDATE public.partner_preferences
SET minimum_age = 18, maximum_age = 100
WHERE user_id = '44000000-0000-0000-0000-000000000001';

SAVEPOINT submission_without_active_photos;
UPDATE public.photos
SET removed_at = pg_catalog.now()
WHERE user_id = '44000000-0000-0000-0000-000000000001'
  AND removed_at IS NULL;
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:photos_incomplete',
  'submission requires at least one active photo'
);
RESET ROLE;
ROLLBACK TO SAVEPOINT submission_without_active_photos;
RELEASE SAVEPOINT submission_without_active_photos;

DELETE FROM storage.objects
WHERE bucket_id = 'profile-photos'
  AND name =
    '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000002.webp';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:photos_incomplete',
  'active photo metadata without a final Storage object cannot be submitted'
);
RESET ROLE;
INSERT INTO storage.objects (bucket_id, name)
VALUES (
  'profile-photos',
  '44000000-0000-0000-0000-000000000001/44200000-0000-0000-0000-000000000002.webp'
);

UPDATE public.photos
SET
  review_status = 'rejected',
  reviewed_at = pg_catalog.now(),
  reviewed_by = '44000000-0000-0000-0000-000000000002',
  rejection_reason_to_member = 'Use a different photo.'
WHERE id = '44200000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:photos_incomplete',
  'rejected primary photo cannot satisfy submission'
);
RESET ROLE;
UPDATE public.photos
SET
  review_status = 'pending',
  reviewed_at = NULL,
  reviewed_by = NULL,
  rejection_reason_to_member = NULL
WHERE id = '44200000-0000-0000-0000-000000000001';

UPDATE public.photos
SET is_primary = false
WHERE id = '44200000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:photos_incomplete',
  'submission requires exactly one active primary photo'
);
RESET ROLE;
UPDATE public.photos
SET is_primary = true
WHERE id = '44200000-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$SELECT public.withdraw_own_consent(
      (
        SELECT id
        FROM public.consent_records
        WHERE user_id = (SELECT auth.uid())
          AND document_id = '44100000-0000-0000-0000-000000000001'
      )
    )$$,
  'member withdraws current terms acceptance for withdrawal gate test'
);
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:required_consent_missing_or_withdrawn',
  'withdrawn current required consent independently blocks submission'
);
SELECT lives_ok(
  $$SELECT public.accept_current_consent(
      '44100000-0000-0000-0000-000000000001'
    )$$,
  'member can re-accept current terms after withdrawal'
);
RESET ROLE;

INSERT INTO private.registration_pricing (
  pricing_key,
  required_amount_minor,
  currency,
  effective_at
)
VALUES (
  'registration',
  100000,
  'USD',
  pg_catalog.now() - INTERVAL '1 day'
);

SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:full_registration_payment_required',
  'missing successful registration payment independently blocks submission'
);
RESET ROLE;

INSERT INTO public.payments (
  user_id,
  provider,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_payment_id,
  status,
  paid_at
)
VALUES
  (
    '44000000-0000-0000-0000-000000000001',
    'stripe',
    60000,
    'USD',
    'phase-4a-partial-payment-a',
    'phase-4a-partial-provider-payment-a',
    'paid',
    pg_catalog.now()
  ),
  (
    '44000000-0000-0000-0000-000000000001',
    'stripe',
    40000,
    'USD',
    'phase-4a-partial-payment-b',
    'phase-4a-partial-provider-payment-b',
    'paid',
    pg_catalog.now()
  );

SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:full_registration_payment_required',
  'two separate partial payments that sum to the fee do not qualify'
);
RESET ROLE;

INSERT INTO public.payments (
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
  '44000000-0000-0000-0000-000000000001',
  'stripe',
  100000,
  'USD',
  'phase-4a-refunded-full-payment',
  'phase-4a-refunded-full-provider-payment',
  'paid',
  pg_catalog.now()
);

INSERT INTO public.payment_refunds (
  payment_id,
  provider,
  provider_refund_id,
  amount_minor,
  status,
  reason_code
)
SELECT
  payment.id,
  payment.provider,
  'phase-4a-refund-partial',
  30000,
  'succeeded',
  'test_partial_refund'
FROM public.payments AS payment
WHERE payment.application_idempotency_key =
  'phase-4a-refunded-full-payment';

SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:full_registration_payment_required',
  'one full payment reduced below the fee by a successful refund does not qualify'
);
RESET ROLE;

UPDATE public.payments
SET currency = 'EUR'
WHERE application_idempotency_key = 'phase-4a-refunded-full-payment';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:full_registration_payment_required',
  'a full payment in the wrong currency does not qualify'
);
RESET ROLE;
UPDATE public.payments
SET currency = 'USD'
WHERE application_idempotency_key = 'phase-4a-refunded-full-payment';

INSERT INTO public.payment_refunds (
  payment_id,
  provider,
  provider_refund_id,
  amount_minor,
  status,
  reason_code
)
SELECT
  payment.id,
  payment.provider,
  'phase-4a-refund-completing',
  70000,
  'succeeded',
  'test_full_refund'
FROM public.payments AS payment
WHERE payment.application_idempotency_key =
  'phase-4a-refunded-full-payment';

SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:full_registration_payment_required',
  'fully refunded payment does not qualify'
);
RESET ROLE;

UPDATE public.payments
SET status = 'disputed'
WHERE application_idempotency_key = 'phase-4a-refunded-full-payment';
SET LOCAL ROLE authenticated;
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:payment_dispute_unresolved',
  'unresolved disputed payment blocks submission'
);
RESET ROLE;
UPDATE public.payments
SET status = 'refunded'
WHERE application_idempotency_key = 'phase-4a-refunded-full-payment';

INSERT INTO public.payments (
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
  '44000000-0000-0000-0000-000000000001',
  'stripe',
  100000,
  'USD',
  'phase-4a-one-full-payment',
  'phase-4a-one-full-provider-payment',
  'paid',
  pg_catalog.now()
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.payments AS payment
    WHERE payment.user_id = '44000000-0000-0000-0000-000000000001'
      AND payment.payment_type = 'registration'
      AND payment.currency = 'USD'
      AND payment.status IN ('paid', 'partially_refunded')
      AND payment.paid_at IS NOT NULL
      AND payment.amount_minor - COALESCE((
        SELECT pg_catalog.sum(refund.amount_minor)
        FROM public.payment_refunds AS refund
        WHERE refund.payment_id = payment.id
          AND refund.status = 'succeeded'
      ), 0) >= 100000
  ),
  'one individual full payment satisfies the configured amount'
);

SET LOCAL ROLE authenticated;
SELECT lives_ok(
  'SELECT public.submit_profile_for_review()',
  'complete applicant submits after full net configured payment'
);
SELECT is(
  (
    SELECT profile_status::text
    FROM public.profiles
    WHERE user_id = (SELECT auth.uid())
  ),
  'under_review',
  'submission updates profile status to under_review'
);
SELECT ok(
  (
    SELECT submitted_at IS NOT NULL
    FROM public.profiles
    WHERE user_id = (SELECT auth.uid())
  ),
  'submission sets submitted_at'
);
SELECT is(
  (
    SELECT account_status::text
    FROM public.users
    WHERE id = (SELECT auth.uid())
  ),
  'pending',
  'submission does not activate the member account'
);
SELECT is(
  pg_temp.profile_submit_error(),
  'P0001:profile_state_invalid',
  'duplicate submission does not repeat the transition'
);
RESET ROLE;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log
    WHERE target_id = '44000000-0000-0000-0000-000000000001'
      AND action_type = 'profile_submitted'
  ),
  1,
  'successful submission writes exactly one audit event in the same transaction'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  '42501',
  'admin_required',
  'ordinary member cannot execute an admin decision'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'P0001',
  'all_active_photos_must_be_approved',
  'approval is blocked while any active photo remains pending'
);

SELECT lives_ok(
  $$SELECT public.admin_review_photo(
      '44200000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'admin can approve an active pending primary photo'
);
SELECT lives_ok(
  $$SELECT public.admin_review_photo(
      '44200000-0000-0000-0000-000000000002',
      'approved'
    )$$,
  'admin can approve every other active pending photo'
);

SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000001',
      'approved'
    )$$,
  'admin approval succeeds after all active photos are approved'
);
SELECT is(
  (
    SELECT profile.profile_status::text
    FROM public.profiles AS profile
    WHERE profile.user_id = '44000000-0000-0000-0000-000000000001'
  ),
  'approved',
  'admin approval sets profile approved'
);
SELECT ok(
  (
    SELECT profile.approved_at IS NOT NULL
      AND profile.approved_by =
        '44000000-0000-0000-0000-000000000002'
    FROM public.profiles AS profile
    WHERE profile.user_id = '44000000-0000-0000-0000-000000000001'
  ),
  'admin approval records the approval timestamp and reviewer'
);
SELECT is(
  (
    SELECT account.account_status::text
    FROM public.users AS account
    WHERE account.id = '44000000-0000-0000-0000-000000000001'
  ),
  'active',
  'admin approval atomically activates the account'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log
    WHERE target_id = '44000000-0000-0000-0000-000000000001'
      AND action_type = 'profile_approved'
  ),
  1,
  'approval writes one audit record'
);

SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000003',
      'changes_required',
      'missing_information',
      'Please update the profile.',
      'Internal review note.'
    )$$,
  'admin can request changes for an under-review profile'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log
    WHERE target_id = '44000000-0000-0000-0000-000000000003'
      AND action_type = 'profile_changes_required'
  ),
  1,
  'changes-required decision writes an audit record'
);
SELECT throws_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000003',
      'rejected',
      'competing_decision',
      'Must not overwrite.'
    )$$,
  'P0001',
  'profile_not_under_review',
  'a competing admin decision cannot overwrite a completed decision'
);

SELECT lives_ok(
  $$SELECT public.admin_review_profile(
      '44000000-0000-0000-0000-000000000004',
      'rejected',
      'not_eligible',
      'This test profile is not eligible.'
    )$$,
  'admin can reject an under-review profile with a member explanation'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.audit_log
    WHERE target_id = '44000000-0000-0000-0000-000000000004'
      AND action_type = 'profile_rejected'
  ),
  1,
  'rejection writes an audit record'
);
RESET ROLE;
SELECT is(
  (
    SELECT account_status::text
    FROM public.users
    WHERE id = '44000000-0000-0000-0000-000000000003'
  ),
  'pending',
  'changes-required decision keeps account pending'
);
SELECT is(
  (
    SELECT account_status::text
    FROM public.users
    WHERE id = '44000000-0000-0000-0000-000000000004'
  ),
  'pending',
  'rejection does not activate the account'
);

-- Two-session concurrency checks to run manually in an isolated DB:
-- 1. Invoke submit_profile_for_review() concurrently for one eligible user;
--    exactly one transaction may transition draft/changes_required to
--    under_review and create profile_submitted.
-- 2. Invoke competing admin decisions concurrently; row locks must permit one
--    transition and reject the later decision as profile_not_under_review.

SELECT * FROM finish();
ROLLBACK;
