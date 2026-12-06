-- Run only against an isolated disposable Supabase database after the Phase
-- 4C-4 migration has been applied. Do not run against DEV or member data.
BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  (
    '46000000-0000-0000-0000-000000000001',
    'phase-4c-4-member-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '46000000-0000-0000-0000-000000000002',
    'phase-4c-4-member-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '46000000-0000-0000-0000-000000000003',
    'phase-4c-4-unconfirmed@example.invalid',
    NULL,
    '{}'::jsonb
  ),
  (
    '46000000-0000-0000-0000-000000000004',
    'phase-4c-4-admin@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '46000000-0000-0000-0000-000000000005',
    'phase-4c-4-active-account@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '46000000-0000-0000-0000-000000000006',
    'phase-4c-4-locked-profile@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id)
VALUES
  ('46000000-0000-0000-0000-000000000001'),
  ('46000000-0000-0000-0000-000000000002'),
  ('46000000-0000-0000-0000-000000000003'),
  ('46000000-0000-0000-0000-000000000004'),
  ('46000000-0000-0000-0000-000000000005'),
  ('46000000-0000-0000-0000-000000000006');

UPDATE public.users
SET role = 'admin'::public.user_role
WHERE id = '46000000-0000-0000-0000-000000000004';

UPDATE public.users
SET account_status = 'active'::public.account_status
WHERE id = '46000000-0000-0000-0000-000000000005';

UPDATE public.profiles
SET profile_status = 'under_review'::public.profile_status
WHERE user_id = '46000000-0000-0000-0000-000000000006';

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order,
  removed_at
)
VALUES
  (
    '46100000-0000-0000-0000-000000000001',
    '46000000-0000-0000-0000-000000000001',
    '46000000-0000-0000-0000-000000000001/46100000-0000-0000-0000-000000000001.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000002',
    '46000000-0000-0000-0000-000000000001',
    '46000000-0000-0000-0000-000000000001/46100000-0000-0000-0000-000000000002.webp',
    false,
    2,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000003',
    '46000000-0000-0000-0000-000000000002',
    '46000000-0000-0000-0000-000000000002/46100000-0000-0000-0000-000000000003.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000004',
    '46000000-0000-0000-0000-000000000003',
    '46000000-0000-0000-0000-000000000003/46100000-0000-0000-0000-000000000004.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000005',
    '46000000-0000-0000-0000-000000000004',
    '46000000-0000-0000-0000-000000000004/46100000-0000-0000-0000-000000000005.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000006',
    '46000000-0000-0000-0000-000000000005',
    '46000000-0000-0000-0000-000000000005/46100000-0000-0000-0000-000000000006.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000007',
    '46000000-0000-0000-0000-000000000006',
    '46000000-0000-0000-0000-000000000006/46100000-0000-0000-0000-000000000007.webp',
    true,
    1,
    NULL
  ),
  (
    '46100000-0000-0000-0000-000000000008',
    '46000000-0000-0000-0000-000000000001',
    '46000000-0000-0000-0000-000000000001/46100000-0000-0000-0000-000000000008.webp',
    false,
    3,
    pg_catalog.now()
  );

SELECT is(
  pg_catalog.pg_get_function_arguments(
    'public.set_own_primary_photo(uuid)'::regprocedure
  ),
  'p_photo_id uuid',
  'primary-photo RPC signature remains unchanged'
);

SELECT is(
  pg_catalog.pg_get_function_result(
    'public.set_own_primary_photo(uuid)'::regprocedure
  ),
  'void',
  'primary-photo RPC return type remains void'
);

SELECT is(
  pg_catalog.pg_get_function_arguments(
    'public.remove_own_photo(uuid)'::regprocedure
  ),
  'p_photo_id uuid',
  'photo-removal RPC signature remains unchanged'
);

SELECT is(
  pg_catalog.pg_get_function_result(
    'public.remove_own_photo(uuid)'::regprocedure
  ),
  'void',
  'photo-removal RPC return type remains void'
);

SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.set_own_primary_photo(uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'authenticated',
    'public.remove_own_photo(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.set_own_primary_photo(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.remove_own_photo(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'service_role',
    'public.set_own_primary_photo(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'service_role',
    'public.remove_own_photo(uuid)',
    'EXECUTE'
  ),
  'only authenticated callers retain execute privileges'
);

SELECT ok(
  (
    SELECT pg_catalog.count(*) = 2
      AND pg_catalog.bool_and(procedure.prosecdef)
      AND pg_catalog.bool_and(
        procedure.proconfig @> ARRAY['search_path=""']::text[]
      )
    FROM pg_catalog.pg_proc AS procedure
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = procedure.pronamespace
    WHERE namespace.nspname = 'public'
      AND procedure.proname IN (
        'set_own_primary_photo',
        'remove_own_photo'
      )
  ),
  'both RPCs remain SECURITY DEFINER with an empty search_path'
);

SELECT ok(
  (
    SELECT pg_catalog.count(*) = 2
      AND pg_catalog.bool_and(
        pg_catalog.has_column_privilege(
          pg_catalog.pg_get_userbyid(procedure.proowner),
          'auth.users',
          'email_confirmed_at',
          'SELECT'
        )
        AND pg_catalog.has_table_privilege(
          pg_catalog.pg_get_userbyid(procedure.proowner),
          'auth.users',
          'UPDATE'
        )
      )
    FROM pg_catalog.pg_proc AS procedure
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = procedure.pronamespace
    WHERE namespace.nspname = 'public'
      AND procedure.proname IN (
        'set_own_primary_photo',
        'remove_own_photo'
      )
  ),
  'each function owner can read the confirmation field and lock its auth row'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.photos', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.photos', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.photos', 'DELETE'),
  'authenticated users gain no direct photo-table write privileges'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  '42501',
  NULL,
  'anonymous callers cannot set a primary photo'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  '42501',
  NULL,
  'anonymous callers cannot remove a photo'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'authentication_required',
  'primary selection rejects a null auth.uid()'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'authentication_required',
  'photo removal rejects a null auth.uid()'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000099',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000099","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'email_unconfirmed',
  'primary selection rejects a missing auth.users row'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'email_unconfirmed',
  'photo removal rejects a missing auth.users row'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000004'
    )$$,
  'P0001',
  'email_unconfirmed',
  'primary selection rejects an unconfirmed email'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000004'
    )$$,
  'P0001',
  'email_unconfirmed',
  'photo removal rejects an unconfirmed email'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000005'
    )$$,
  'P0001',
  'profile_not_editable',
  'administrators cannot set a primary photo'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000005'
    )$$,
  'P0001',
  'profile_not_editable',
  'administrators cannot remove a photo'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000005',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000005","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000006'
    )$$,
  'P0001',
  'profile_not_editable',
  'members with non-pending accounts cannot set a primary photo'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000006'
    )$$,
  'P0001',
  'profile_not_editable',
  'members with non-pending accounts cannot remove a photo'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000006',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000006","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000007'
    )$$,
  'P0001',
  'profile_not_editable',
  'members with locked profiles cannot set a primary photo'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000007'
    )$$,
  'P0001',
  'profile_not_editable',
  'members with locked profiles cannot remove a photo'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '46000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"46000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000003'
    )$$,
  'P0001',
  'photo_not_found',
  'members cannot set a foreign photo as primary'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000003'
    )$$,
  'P0001',
  'photo_not_found',
  'members cannot remove a foreign photo'
);
SELECT throws_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000008'
    )$$,
  'P0001',
  'photo_not_found',
  'a removed photo cannot be made primary'
);
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000008'
    )$$,
  'P0001',
  'photo_not_found',
  'an already removed photo cannot be removed again'
);

SELECT lives_ok(
  $$SELECT public.set_own_primary_photo(
      '46100000-0000-0000-0000-000000000002'
    )$$,
  'an eligible member can select an active owned photo as primary'
);

RESET ROLE;
SET CONSTRAINTS photos_active_primary_invariant IMMEDIATE;
SELECT ok(
  (
    SELECT pg_catalog.count(*) FILTER (
      WHERE photo.is_primary AND photo.removed_at IS NULL
    ) = 1
      AND pg_catalog.bool_or(
        photo.id = '46100000-0000-0000-0000-000000000002'
        AND photo.is_primary
        AND photo.review_status = 'pending'
      )
    FROM public.photos AS photo
    WHERE photo.user_id = '46000000-0000-0000-0000-000000000001'
  ),
  'setting primary preserves exactly one active primary and review status'
);

SAVEPOINT invalid_primary_state;
SELECT throws_ok(
  $$UPDATE public.photos
    SET is_primary = false
    WHERE user_id = '46000000-0000-0000-0000-000000000001'
      AND removed_at IS NULL$$,
  '23514',
  'active_photo_primary_invariant_failed',
  'the deferred primary constraint rejects an active photo set without a primary'
);
ROLLBACK TO SAVEPOINT invalid_primary_state;
RELEASE SAVEPOINT invalid_primary_state;

SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000002'
    )$$,
  'an eligible member can soft-remove an active owned photo'
);
RESET ROLE;

SELECT ok(
  (
    SELECT photo.removed_at IS NOT NULL
      AND photo.is_primary = false
      AND photo.display_order = 2
      AND photo.storage_deleted_at IS NULL
    FROM public.photos AS photo
    WHERE photo.id = '46100000-0000-0000-0000-000000000002'
  )
  AND (
    SELECT photo.is_primary
      AND photo.display_order = 1
    FROM public.photos AS photo
    WHERE photo.id = '46100000-0000-0000-0000-000000000001'
      AND photo.removed_at IS NULL
  ),
  'removal soft-deletes the primary and promotes the next photo without reordering'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.photo_id = '46100000-0000-0000-0000-000000000002'
  ),
  1,
  'primary removal queues exactly one cleanup job'
);

SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000002'
    )$$,
  'P0001',
  'photo_not_found',
  'a repeated removal cannot enqueue a second cleanup job'
);
SELECT lives_ok(
  $$SELECT public.remove_own_photo(
      '46100000-0000-0000-0000-000000000001'
    )$$,
  'an eligible member can remove their last active photo'
);
RESET ROLE;

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM public.photos AS photo
    WHERE photo.user_id = '46000000-0000-0000-0000-000000000001'
      AND photo.removed_at IS NULL
  )
  AND (
    SELECT pg_catalog.count(*) = 2
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.photo_id IN (
      '46100000-0000-0000-0000-000000000001',
      '46100000-0000-0000-0000-000000000002'
    )
  ),
  'last-photo removal leaves no active photo and queues each cleanup once'
);

SELECT * FROM finish();
ROLLBACK;
