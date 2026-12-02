-- Phase 4A photo metadata and private Storage test plan.
-- Run only against an isolated disposable Supabase database after all four
-- Phase 4A migrations have been applied. Do not run against hosted DEV.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    '42000000-0000-0000-0000-000000000001',
    'phase-4a-photos-a@example.invalid',
    '{}'::jsonb
  ),
  (
    '42000000-0000-0000-0000-000000000002',
    'phase-4a-photos-b@example.invalid',
    '{}'::jsonb
  ),
  (
    '42000000-0000-0000-0000-000000000003',
    'phase-4a-photos-admin@example.invalid',
    '{}'::jsonb
  );

UPDATE public.users
SET role = 'admin'
WHERE id = '42000000-0000-0000-0000-000000000003';

INSERT INTO public.profiles (user_id)
VALUES
  ('42000000-0000-0000-0000-000000000001'),
  ('42000000-0000-0000-0000-000000000002');

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order
)
VALUES
  (
    '42100000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000001.webp',
    true,
    1
  ),
  (
    '42100000-0000-0000-0000-000000000002',
    '42000000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000002.webp',
    false,
    2
  ),
  (
    '42100000-0000-0000-0000-000000000003',
    '42000000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000003.webp',
    false,
    3
  ),
  (
    '42100000-0000-0000-0000-000000000004',
    '42000000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000004.webp',
    false,
    4
  ),
  (
    '42100000-0000-0000-0000-000000000005',
    '42000000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000005.webp',
    false,
    5
  ),
  (
    '42200000-0000-0000-0000-000000000001',
    '42000000-0000-0000-0000-000000000002',
    '42000000-0000-0000-0000-000000000002/42200000-0000-0000-0000-000000000001.webp',
    true,
    1
  );

SELECT throws_ok(
  $$INSERT INTO public.photos (
      user_id,
      storage_path,
      is_primary,
      display_order
    )
    VALUES (
      '42000000-0000-0000-0000-000000000001',
      '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000006.webp',
      false,
      1
    )$$,
  'P0001',
  'maximum_active_photos_reached',
  'database rejects a sixth active photo'
);

SELECT throws_ok(
  $$UPDATE public.photos
    SET display_order = 1
    WHERE id = '42100000-0000-0000-0000-000000000002'$$,
  '23505',
  NULL,
  'active photo display orders are unique per member'
);

SELECT throws_ok(
  $$UPDATE public.photos
    SET is_primary = true
    WHERE id = '42100000-0000-0000-0000-000000000002'$$,
  '23505',
  NULL,
  'at most one active photo can be primary'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.photos', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.photos', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.photos', 'DELETE'),
  'members cannot directly create, edit, or delete photo metadata'
);

SELECT ok(
  (
    SELECT public = false
      AND file_size_limit = 1310720
      AND allowed_mime_types = ARRAY['image/webp']::text[]
    FROM storage.buckets
    WHERE id = 'profile-photos'
  ),
  'profile-photos is private, WebP-only, and limited to approximately 1.25 MB'
);

-- Storage metadata fixtures are inserted as the test owner. Real upload and
-- download endpoints must also be exercised through the local Storage API.
INSERT INTO storage.objects (bucket_id, name)
VALUES
  (
    'profile-photos',
    '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000001.webp'
  ),
  (
    'profile-photos',
    '42000000-0000-0000-0000-000000000002/42200000-0000-0000-0000-000000000001.webp'
  );

SELECT ok(
  (
    SELECT pg_catalog.count(*) = 4
    FROM pg_catalog.pg_policy AS policy
    WHERE policy.polrelid = 'storage.objects'::regclass
      AND policy.polname LIKE 'profile_photos_restrict_%'
      AND NOT policy.polpermissive
  ),
  'restrictive Storage policies prevent cross-folder access and authenticated writes'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '42000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"42000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.photos
  ),
  5,
  'member reads only own photo metadata'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.photos
    WHERE user_id = '42000000-0000-0000-0000-000000000002'
  ),
  0,
  'Member A cannot read Member B photo metadata'
);

SELECT throws_ok(
  $$UPDATE public.photos
    SET review_status = 'approved'
    WHERE id = '42100000-0000-0000-0000-000000000001'$$,
  '42501',
  NULL,
  'member cannot mark a photo approved'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM storage.objects
    WHERE bucket_id = 'profile-photos'
      AND name =
        '42000000-0000-0000-0000-000000000002/42200000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'Member A cannot read another member Storage object'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name)
    VALUES (
      'profile-photos',
      '42000000-0000-0000-0000-000000000002/unauthorized.webp'
    )$$,
  '42501',
  NULL,
  'authenticated members cannot insert directly into the final photo bucket'
);

RESET ROLE;
SELECT set_config(
  'request.jwt.claim.sub',
  '42000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"42000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM storage.objects
    WHERE bucket_id = 'profile-photos'
      AND name =
        '42000000-0000-0000-0000-000000000001/42100000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'authorized admin can read a member photo object for review'
);
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
