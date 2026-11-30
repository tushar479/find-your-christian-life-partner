-- Reviewable pgTAP tests for the Phase A member database foundation.
--
-- Run only against an isolated disposable database after applying migrations,
-- for example with `npx supabase test db` when a compatible local runtime is
-- available. Do not run this file against the hosted development project.
--
-- The test runner must execute this file as a trusted database owner so it can
-- create Auth fixtures and switch into anon/authenticated roles. The REST/Data
-- API endpoint checks still require a separately running local Supabase stack.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    'phase-a-a@example.invalid',
    '{"role":"admin"}'::jsonb
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    'phase-a-b@example.invalid',
    '{}'::jsonb
  ),
  (
    '10000000-0000-0000-0000-000000000003',
    'phase-a-c@example.invalid',
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id, about_me)
VALUES
  ('10000000-0000-0000-0000-000000000002', 'Member B draft profile'),
  ('10000000-0000-0000-0000-000000000003', 'Member C draft profile');

INSERT INTO public.private_contacts (user_id, legal_first_name)
VALUES
  ('10000000-0000-0000-0000-000000000002', 'Member B'),
  ('10000000-0000-0000-0000-000000000003', 'Member C');

INSERT INTO public.partner_preferences (user_id, minimum_age)
VALUES ('10000000-0000-0000-0000-000000000003', 18);

SELECT is(
  (
    SELECT role::text
    FROM public.users
    WHERE id = '10000000-0000-0000-0000-000000000001'
  ),
  'member',
  'Auth metadata cannot assign an admin role'
);

SELECT is(
  (
    SELECT account_status::text
    FROM public.users
    WHERE id = '10000000-0000-0000-0000-000000000001'
  ),
  'pending',
  'Auth bootstrap creates accounts as pending'
);

SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.users',
    'role',
    'SELECT'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.users',
    'role',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.users',
    'account_status',
    'UPDATE'
  )
  AND NOT has_column_privilege(
    'authenticated',
    'public.users',
    'deleted_at',
    'UPDATE'
  ),
  'authenticated cannot read role or update protected account columns'
);

SELECT ok(
  has_column_privilege(
    'authenticated',
    'public.users',
    'id',
    'SELECT'
  )
  AND has_column_privilege(
    'authenticated',
    'public.users',
    'account_status',
    'SELECT'
  ),
  'authenticated has SELECT only on the approved safe account columns'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.users', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.users', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.users', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.users', 'DELETE'),
  'anon has no privileges on public.users'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.profiles', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.profiles', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.profiles', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.profiles', 'DELETE'),
  'anon has no privileges on public.profiles'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.private_contacts', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.private_contacts', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.private_contacts', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.private_contacts', 'DELETE'),
  'anon has no privileges on public.private_contacts'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.partner_preferences', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.partner_preferences', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.partner_preferences', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.partner_preferences', 'DELETE'),
  'anon has no privileges on public.partner_preferences'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.users', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.profiles', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.private_contacts', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.partner_preferences', 'DELETE'),
  'authenticated has no DELETE privilege on Phase A tables'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.users'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.profiles'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.private_contacts'::regclass
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = 'public.partner_preferences'::regclass
  ),
  'RLS is enabled on all four Phase A tables'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '10000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  $$INSERT INTO public.profiles (about_me) VALUES ('Member A draft profile')$$,
  'pending member can create an own draft profile'
);

SELECT lives_ok(
  $$INSERT INTO public.private_contacts (legal_first_name) VALUES ('Member A')$$,
  'private contact fields can remain null during draft onboarding'
);

SELECT lives_ok(
  $$INSERT INTO public.partner_preferences (minimum_age) VALUES (18)$$,
  'partner preference fields can remain null during draft onboarding'
);

SELECT lives_ok(
  $$UPDATE public.profiles
    SET about_me = 'Member A updated draft profile'
    WHERE user_id = (SELECT auth.uid())$$,
  'pending member can update an allowed own profile field'
);

SELECT lives_ok(
  $$UPDATE public.private_contacts
    SET legal_last_name = 'Member'
    WHERE user_id = (SELECT auth.uid())$$,
  'member can update an allowed own private contact field'
);

SELECT lives_ok(
  $$UPDATE public.partner_preferences
    SET maximum_age = 100
    WHERE user_id = (SELECT auth.uid())$$,
  'member can update an allowed own preference field'
);

SELECT throws_ok(
  $$UPDATE public.partner_preferences
    SET maximum_age = 17
    WHERE user_id = (SELECT auth.uid())$$,
  '23514',
  NULL,
  'supplied partner age values are checked during draft onboarding'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles
    WHERE user_id = '10000000-0000-0000-0000-000000000002'
  ),
  0,
  'member A cannot read member B raw profile'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.private_contacts
    WHERE user_id = '10000000-0000-0000-0000-000000000002'
  ),
  0,
  'member A cannot read member B private contacts'
);

SELECT is(
  (
    WITH changed AS (
      UPDATE public.profiles
      SET about_me = 'Unauthorized change'
      WHERE user_id = '10000000-0000-0000-0000-000000000002'
      RETURNING user_id
    )
    SELECT pg_catalog.count(*)::integer FROM changed
  ),
  0,
  'member A cannot update member B profile'
);

SELECT throws_ok(
  $$INSERT INTO public.users (id)
    VALUES ('10000000-0000-0000-0000-000000000001')$$,
  '42501',
  NULL,
  'member cannot insert public.users directly'
);

SELECT throws_ok(
  $$UPDATE public.users SET role = 'admin'
    WHERE id = '10000000-0000-0000-0000-000000000001'$$,
  '42501',
  NULL,
  'member cannot assign themselves admin'
);

SELECT throws_ok(
  $$UPDATE public.users SET account_status = 'active'
    WHERE id = '10000000-0000-0000-0000-000000000001'$$,
  '42501',
  NULL,
  'member cannot change account_status'
);

SELECT throws_ok(
  $$UPDATE public.users SET deleted_at = pg_catalog.now()
    WHERE id = '10000000-0000-0000-0000-000000000001'$$,
  '42501',
  NULL,
  'member cannot set deleted_at'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET profile_status = 'approved'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot change profile_status'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET approved_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot set approved_at'
);

SELECT throws_ok(
  $$UPDATE public.profiles
    SET approved_by = '10000000-0000-0000-0000-000000000002'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot set approved_by'
);

SELECT throws_ok(
  $$UPDATE public.profiles
    SET user_id = '10000000-0000-0000-0000-000000000002'
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot change profile user_id'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET submitted_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot set submitted_at'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET created_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot change profile created_at'
);

SELECT throws_ok(
  $$UPDATE public.profiles SET updated_at = pg_catalog.now()
    WHERE user_id = (SELECT auth.uid())$$,
  '42501',
  NULL,
  'member cannot directly change profile updated_at'
);

RESET ROLE;

UPDATE public.users
SET account_status = 'suspended'
WHERE id = '10000000-0000-0000-0000-000000000002';

SELECT set_config(
  'request.jwt.claim.sub',
  '10000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    WITH changed AS (
      UPDATE public.profiles
      SET about_me = 'Suspended account change'
      WHERE user_id = (SELECT auth.uid())
      RETURNING user_id
    )
    SELECT pg_catalog.count(*)::integer FROM changed
  ),
  0,
  'suspended member cannot update their profile'
);

SELECT is(
  (
    WITH changed AS (
      UPDATE public.private_contacts
      SET legal_first_name = 'Suspended'
      WHERE user_id = (SELECT auth.uid())
      RETURNING user_id
    )
    SELECT pg_catalog.count(*)::integer FROM changed
  ),
  0,
  'suspended member cannot update private contacts'
);

SELECT is(
  (
    WITH changed AS (
      UPDATE public.partner_preferences
      SET minimum_age = 19
      WHERE user_id = (SELECT auth.uid())
      RETURNING user_id
    )
    SELECT pg_catalog.count(*)::integer FROM changed
  ),
  0,
  'suspended member cannot update partner preferences'
);

RESET ROLE;

DELETE FROM auth.users
WHERE id = '10000000-0000-0000-0000-000000000003';

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.users
    WHERE id = '10000000-0000-0000-0000-000000000003'
  ),
  0,
  'deleting Auth user cascades to public.users'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.profiles
    WHERE user_id = '10000000-0000-0000-0000-000000000003'
  ),
  0,
  'deleting Auth user cascades to profiles'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.private_contacts
    WHERE user_id = '10000000-0000-0000-0000-000000000003'
  ),
  0,
  'deleting Auth user cascades to private_contacts'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.partner_preferences
    WHERE user_id = '10000000-0000-0000-0000-000000000003'
  ),
  0,
  'deleting Auth user cascades to partner_preferences'
);

SELECT * FROM finish();

ROLLBACK;
