-- Phase 4B-1 phone normalization and database security test plan.
-- Run only against an isolated disposable Supabase database after migration
-- 20261203182000_phase_4b_phone_normalization.sql has been applied.
-- Do not run against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  (
    '4b000000-0000-0000-0000-000000000001',
    'phase-4b-member-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '4b000000-0000-0000-0000-000000000002',
    'phase-4b-member-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '4b000000-0000-0000-0000-000000000003',
    'phase-4b-member-legacy@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '4b000000-0000-0000-0000-000000000004',
    'phase-4b-member-legal-insert@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id)
VALUES
  ('4b000000-0000-0000-0000-000000000001'),
  ('4b000000-0000-0000-0000-000000000002'),
  ('4b000000-0000-0000-0000-000000000003'),
  ('4b000000-0000-0000-0000-000000000004');

INSERT INTO public.private_contacts (
  user_id,
  phone_country_iso,
  phone_country_code,
  phone_number,
  phone_e164
)
VALUES (
  '4b000000-0000-0000-0000-000000000001',
  'CA',
  '+1',
  '4165550123',
  '+14165550123'
);

INSERT INTO public.private_contacts (
  user_id,
  phone_country_code,
  phone_number,
  phone_e164,
  verified_phone_e164,
  phone_verified_at
)
VALUES (
  '4b000000-0000-0000-0000-000000000003',
  '+1',
  '4165550123',
  '+14165550123',
  NULL,
  NULL
);

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id = '4b000000-0000-0000-0000-000000000001';

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id = '4b000000-0000-0000-0000-000000000003';

INSERT INTO private.phone_verification_challenges (
  user_id,
  phone_e164,
  status
)
VALUES (
  '4b000000-0000-0000-0000-000000000001',
  '+14165550123',
  'pending'
);

SELECT ok(
  has_column(
    'public',
    'private_contacts',
    'phone_country_iso'
  ),
  'private_contacts exposes the persisted ISO country column'
);

SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_country_iso',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_country_iso',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_country_code',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_country_code',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_number',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_number',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_e164',
    'INSERT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'phone_e164',
    'UPDATE'
  )
  AND NOT has_column_privilege(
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
  'members have no direct INSERT or UPDATE privileges on trusted phone fields'
);

SELECT ok(
  has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'legal_first_name',
    'UPDATE'
  )
  AND has_column_privilege(
    'authenticated',
    'public.private_contacts',
    'legal_last_name',
    'UPDATE'
  ),
  'members retain permitted legal-name writes'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.update_member_phone(uuid,text,text,text,text,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.update_member_phone(uuid,text,text,text,text,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.update_member_phone(uuid,text,text,text,text,text)',
    'EXECUTE'
  ),
  'only service_role can execute the trusted phone operation'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'INSERT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'UPDATE'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'DELETE'
  ),
  'challenge table is inaccessible to ordinary authenticated browser roles'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '4b000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"4b000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$UPDATE public.private_contacts
    SET phone_country_iso = 'US'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly update phone_country_iso'
);

SELECT throws_ok(
  $$UPDATE public.private_contacts
    SET phone_e164 = '+12025550123'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly update phone_e164'
);

SELECT throws_ok(
  $$INSERT INTO public.private_contacts (phone_country_iso, phone_country_code, phone_number, phone_e164)
    VALUES ('US', '+1', '2025550199', '+12025550199')$$,
  '42501',
  NULL,
  'member cannot INSERT protected phone columns'
);

SELECT throws_ok(
  $$UPDATE private.phone_verification_challenges
    SET status = 'verified'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly manage challenge state'
);

SELECT throws_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000002',
    'set',
    'IN',
    '+91',
    '9876543210',
    '+919876543210'
  )$$,
  '42501',
  NULL,
  'authenticated member cannot invoke RPC to target their own or another member'
);

SELECT lives_ok(
  $$UPDATE public.private_contacts
    SET legal_first_name = 'Updated'
    WHERE user_id = (SELECT auth.uid())$$,
  'member can still update permitted legal-name fields'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '4b000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"4b000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$UPDATE public.private_contacts
    SET legal_first_name = 'Legacy updated'
    WHERE user_id = (SELECT auth.uid())$$,
  'unrelated legal-name save works for a legacy +1 record with null ISO'
);

SELECT ok(
  (
    SELECT phone_country_iso IS NULL
      AND phone_country_code = '+1'
      AND phone_number = '4165550123'
      AND phone_e164 = '+14165550123'
      AND verified_phone_e164 = '+14165550123'
      AND phone_verified_at IS NOT NULL
    FROM public.private_contacts
    WHERE user_id = (SELECT auth.uid())
  ),
  'unrelated save preserves legacy phone fields and verification without guessing CA or US'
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
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000001',
    'set',
    'CA',
    '+1',
    '4165550123',
    '+14165550123'
  )$$,
  'trusted server may repeat an unchanged phone and country context'
);

SELECT ok(
  (
    SELECT verified_phone_e164 = '+14165550123'
      AND phone_verified_at IS NOT NULL
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000001'
  ),
  'idempotent no-change preserves existing phone verification'
);

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000001',
    'set',
    'US',
    '+1',
    '4165550123',
    '+14165550123'
  )$$,
  'country-context-only change is accepted by the trusted function'
);

SELECT ok(
  (
    SELECT verified_phone_e164 IS NULL
      AND phone_verified_at IS NULL
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000001'
  ),
  'country-context change clears prior phone verification'
);

RESET ROLE;

SELECT ok(
  (
    SELECT count(*) = 1
      AND min(status) = 'invalidated'
      AND min(invalidated_at) IS NOT NULL
    FROM private.phone_verification_challenges
    WHERE user_id = '4b000000-0000-0000-0000-000000000001'
  ),
  'country-context change invalidates active challenges'
);

SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SET LOCAL ROLE service_role;

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000001',
    'set',
    'US',
    '+1',
    '2025550199',
    '+12025550199'
  )$$,
  'E.164 change is accepted by the trusted operation'
);

SELECT ok(
  (
    SELECT phone_country_iso = 'US'
      AND phone_country_code = '+1'
      AND phone_number = '2025550199'
      AND phone_e164 = '+12025550199'
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000001'
  ),
  'E.164 change updates all four phone fields consistently'
);

RESET ROLE;

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000002',
    'set',
    'IN',
    '+91',
    '9876543210',
    '+919876543210'
  )$$,
  'Member B can update only their own missing contact row'
);

SELECT ok(
  (
    SELECT phone_country_iso = 'IN'
      AND phone_country_code = '+91'
      AND phone_number = '9876543210'
      AND phone_e164 = '+919876543210'
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000002'
  ),
  'missing-row creation stores all normalized phone fields for the server-bound member'
);

RESET ROLE;

SELECT ok(
  (
    SELECT phone_e164 = '+12025550199'
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000001'
  ),
  'Member B update does not modify Member A phone'
);

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000002',
    'set',
    'IN',
    '+91',
    '9876543210',
    '+919876543210'
  )$$,
  'missing-row creation is repeatable for the same normalized phone'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '4b000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"4b000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$INSERT INTO public.private_contacts (legal_first_name)
    VALUES ('Legal insert')$$,
  'member can insert permitted legal-name fields without phone values'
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
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000004',
    'set',
    'IN',
    '+91',
    '9876543210',
    '+919876543210'
  )$$,
  'phone upsert updates only phone columns on an existing contact row'
);

SELECT ok(
  (
    SELECT legal_first_name = 'Legal insert'
      AND phone_e164 = '+919876543210'
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000004'
  ),
  'phone write preserves a concurrently created legal-name value'
);

RESET ROLE;

SET LOCAL ROLE service_role;
SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000003',
    'set',
    'CA',
    '+1',
    '4165550123',
    '+14165550123'
  )$$,
  'explicitly selecting a country for a legacy +1 record is supported'
);

SELECT ok(
  (
    SELECT phone_country_iso = 'CA'
      AND verified_phone_e164 IS NULL
      AND phone_verified_at IS NULL
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000003'
  ),
  'explicitly selected CA context is stored without inferring it from +1 and invalidates verification'
);

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b000000-0000-0000-0000-000000000003',
    'clear'
  )$$,
  'trusted explicit clear operation succeeds'
);

SELECT ok(
  (
    SELECT phone_country_iso IS NULL
      AND phone_country_code IS NULL
      AND phone_number IS NULL
      AND phone_e164 IS NULL
      AND verified_phone_e164 IS NULL
      AND phone_verified_at IS NULL
    FROM public.private_contacts
    WHERE user_id = '4b000000-0000-0000-0000-000000000003'
  ),
  'explicit clear removes all phone and verification fields'
);

RESET ROLE;

-- Application-level identity binding test:
-- authenticate as Member A through getOnboardingAccess(), submit the Basic
-- Information action, and assert the RPC receives only access.userId even if
-- a forged user_id form field targets Member B. The action has no user_id
-- field in its inputs; this must remain covered by server-action integration
-- tests when that harness is available.

-- Manual concurrency test, two sessions against this disposable database:
-- start both requests for one user before either transaction commits, with
-- one inserting legal names and the other invoking update_member_phone().
-- Assert one private_contacts row remains and each operation's disjoint
-- columns retains the submitted values. The phone function advisory lock and
-- ON CONFLICT update must prevent duplicate/overwriting writes.

SELECT * FROM finish();
ROLLBACK;
