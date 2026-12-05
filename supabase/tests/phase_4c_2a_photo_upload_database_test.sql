-- Run only against an isolated disposable Supabase database after all Phase
-- 4A and Phase 4C-2A migrations have been applied. Do not run against DEV.
BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  (
    '44000000-0000-0000-0000-000000000001',
    'phase-4c-2a-member-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000002',
    'phase-4c-2a-member-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000003',
    'phase-4c-2a-unconfirmed@example.invalid',
    NULL,
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000004',
    'phase-4c-2a-member-d@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '44000000-0000-0000-0000-000000000005',
    'phase-4c-2a-admin@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id)
VALUES
  ('44000000-0000-0000-0000-000000000001'),
  ('44000000-0000-0000-0000-000000000002'),
  ('44000000-0000-0000-0000-000000000003'),
  ('44000000-0000-0000-0000-000000000004'),
  ('44000000-0000-0000-0000-000000000005');

UPDATE public.users
SET role = 'admin'
WHERE id = '44000000-0000-0000-0000-000000000005';

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'private.photo_upload_operations',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.photo_storage_cleanup',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'service_role',
    'private.photo_upload_operations',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'service_role',
    'private.photo_storage_cleanup',
    'SELECT'
  ),
  'private upload and cleanup tables have no direct role grants'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.create_own_photo(smallint,boolean)',
    'EXECUTE'
  ),
  'authenticated cannot use the legacy metadata-creation bypass'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.begin_photo_upload(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.confirm_photo_upload(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.fail_photo_upload(uuid,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.claim_photo_cleanup(integer)',
    'EXECUTE'
  ),
  'service-role upload and cleanup functions are not executable by members'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.begin_photo_upload(uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.confirm_photo_upload(uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.fail_photo_upload(uuid,text)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.claim_photo_cleanup(integer)',
    'EXECUTE'
  ),
  'trusted service role has only the required upload and cleanup RPC grants'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000001'
    )$$,
  '42501',
  NULL,
  'anonymous callers cannot reserve photo uploads'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000003'
    )$$,
  'P0001',
  'email_unconfirmed',
  'unconfirmed members cannot reserve a photo upload'
);

UPDATE public.profiles
SET profile_status = 'under_review'
WHERE user_id = '44000000-0000-0000-0000-000000000004';

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT throws_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000004'
    )$$,
  'P0001',
  'profile_not_editable',
  'locked profiles cannot reserve a photo upload'
);

UPDATE public.profiles
SET profile_status = 'draft'
WHERE user_id = '44000000-0000-0000-0000-000000000004';

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order
)
SELECT
  pg_catalog.md5(
    'phase-4c-2a-photo-' || positions.position::text
  )::uuid,
  '44000000-0000-0000-0000-000000000002',
  '44000000-0000-0000-0000-000000000002/'
    || (
      pg_catalog.md5(
        'phase-4c-2a-photo-' || positions.position::text
      )::uuid
    )::text
    || '.webp',
  positions.position = 1,
  positions.position::smallint
FROM pg_catalog.generate_series(1, 5) AS positions(position);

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
SELECT throws_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000005'
    )$$,
  'P0001',
  'photo_limit_reached',
  'five active photos prevent another upload reservation'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);

SELECT is(
  (
    SELECT reservation.operation_id::text
    FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000001'
    ) AS reservation
  ),
  (
    SELECT reservation.operation_id::text
    FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000001'
    ) AS reservation
  ),
  'repeating an idempotency key returns the same operation'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '44000000-0000-0000-0000-000000000001'
      AND operation.idempotency_key =
        '44100000-0000-0000-0000-000000000001'
  ),
  1,
  'idempotent reservation creates only one operation'
);

SELECT throws_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000006'
    )$$,
  'P0001',
  'photo_upload_in_progress',
  'a member cannot hold two active upload reservations'
);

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
SELECT throws_ok(
  $$SELECT * FROM public.finalize_own_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000001'
          AND operation.idempotency_key =
            '44100000-0000-0000-0000-000000000001'
      )
    )$$,
  'P0001',
  'photo_upload_operation_not_found',
  'a different member cannot finalize another member operation'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'service_role',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);

SELECT lives_ok(
  $$SELECT * FROM public.begin_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000001'
          AND operation.idempotency_key =
            '44100000-0000-0000-0000-000000000001'
      )
    )$$,
  'trusted server begins the reserved upload'
);

INSERT INTO storage.objects (bucket_id, name, metadata)
SELECT
  'profile-photos',
  operation.storage_path,
  pg_catalog.jsonb_build_object(
    'mimetype',
    'image/webp',
    'size',
    950000
  )
FROM private.photo_upload_operations AS operation
WHERE operation.user_id = '44000000-0000-0000-0000-000000000001'
  AND operation.idempotency_key = '44100000-0000-0000-0000-000000000001';

SELECT is(
  public.confirm_photo_upload(
    (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000001'
        AND operation.idempotency_key =
          '44100000-0000-0000-0000-000000000001'
    )
  ),
  950000::bigint,
  'trusted confirmation records only the matching private WebP object'
);

SELECT lives_ok(
  $$SELECT * FROM public.begin_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000004'
      )
    )$$,
  'trusted server begins a separate test upload'
);

INSERT INTO storage.objects (bucket_id, name, metadata)
SELECT
  'profile-photos',
  operation.storage_path,
  pg_catalog.jsonb_build_object(
    'mimetype',
    'image/jpeg',
    'size',
    90000
  )
FROM private.photo_upload_operations AS operation
WHERE operation.user_id = '44000000-0000-0000-0000-000000000004';

SELECT throws_ok(
  $$SELECT public.confirm_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000004'
      )
    )$$,
  'P0001',
  'photo_storage_object_invalid',
  'wrong MIME metadata cannot confirm an upload'
);

SELECT is(
  public.fail_photo_upload(
    (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
    ),
    'storage_confirmation_failed'
  ),
  'failed',
  'failed confirmation queues the server-owned object for cleanup'
);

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
  '{"sub":"44000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT lives_ok(
  $$SELECT * FROM public.reserve_own_photo_upload(
      '44100000-0000-0000-0000-000000000007'
    )$$,
  'member can reserve a new upload after a terminal failure'
);
SELECT is(
  public.cancel_own_photo_upload(
    (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
        AND operation.idempotency_key =
          '44100000-0000-0000-0000-000000000007'
    )
  ),
  'cancelled',
  'member can cancel a reservation before upload begins'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id = (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
        AND operation.idempotency_key =
          '44100000-0000-0000-0000-000000000007'
    )
  ),
  'cancelling before upload does not enqueue nonexistent Storage cleanup'
);

SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);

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

SELECT is(
  (
    SELECT result.photo_id::text
    FROM public.finalize_own_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000001'
          AND operation.idempotency_key =
            '44100000-0000-0000-0000-000000000001'
      )
    ) AS result
  ),
  (
    SELECT result.photo_id::text
    FROM public.finalize_own_photo_upload(
      (
        SELECT operation.operation_id
        FROM private.photo_upload_operations AS operation
        WHERE operation.user_id =
          '44000000-0000-0000-0000-000000000001'
          AND operation.idempotency_key =
            '44100000-0000-0000-0000-000000000001'
      )
    ) AS result
  ),
  'finalization replay returns the same photo'
);

SELECT ok(
  (
    SELECT pg_catalog.count(*) = 1
      AND pg_catalog.bool_and(photo.is_primary)
      AND pg_catalog.bool_and(photo.review_status = 'pending')
    FROM public.photos AS photo
    WHERE photo.user_id = '44000000-0000-0000-0000-000000000001'
      AND photo.removed_at IS NULL
  ),
  'first finalized photo is primary and pending review'
);

SELECT lives_ok(
  $$INSERT INTO public.photos (
      id,
      user_id,
      storage_path,
      is_primary,
      display_order
    )
    VALUES
      (
        '44300000-0000-0000-0000-000000000001',
        '44000000-0000-0000-0000-000000000004',
        '44000000-0000-0000-0000-000000000004/44300000-0000-0000-0000-000000000001.webp',
        true,
        1
      ),
      (
        '44300000-0000-0000-0000-000000000002',
        '44000000-0000-0000-0000-000000000004',
        '44000000-0000-0000-0000-000000000004/44300000-0000-0000-0000-000000000002.webp',
        false,
        2
      )$$,
  'test removal photos preserve the existing order values'
);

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
SELECT throws_ok(
  $$SELECT public.remove_own_photo(
      '44300000-0000-0000-0000-000000000001'
    )$$,
  'P0001',
  'photo_not_found',
  'a member cannot remove another member photo'
);
SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT lives_ok(
  $$SELECT public.remove_own_photo(
      '44300000-0000-0000-0000-000000000001'
    )$$,
  'owner can soft-remove a photo from an editable profile'
);

SELECT ok(
  (
    SELECT photo.removed_at IS NOT NULL
    FROM public.photos AS photo
    WHERE photo.id = '44300000-0000-0000-0000-000000000001'
  )
  AND (
    SELECT photo.is_primary
    FROM public.photos AS photo
    WHERE photo.id = '44300000-0000-0000-0000-000000000002'
      AND photo.removed_at IS NULL
  ),
  'removing the primary promotes the next active photo without reordering'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.photo_id = '44300000-0000-0000-0000-000000000001'
      AND cleanup.status = 'pending'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.photos AS photo
    WHERE photo.id = '44300000-0000-0000-0000-000000000001'
      AND photo.storage_deleted_at IS NOT NULL
  ),
  'removal queues cleanup without claiming Storage deletion'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.photos',
    'INSERT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.photos',
    'UPDATE'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.photos',
    'DELETE'
  ),
  'members cannot directly write photo metadata'
);

SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM private.photo_upload_operations$$,
  '42501',
  NULL,
  'members cannot read private upload operations'
);
SELECT throws_ok(
  $$INSERT INTO public.photos (
      user_id, storage_path, is_primary, display_order
    )
    VALUES (
      '44000000-0000-0000-0000-000000000001',
      '44000000-0000-0000-0000-000000000001/unauthorized.webp',
      false,
      2
    )$$,
  '42501',
  NULL,
  'members cannot directly insert photo metadata'
);
SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES (
      'profile-photos',
      '44000000-0000-0000-0000-000000000001/unauthorized.webp',
      '{"mimetype":"image/webp","size":1000}'::jsonb
    )$$,
  '42501',
  NULL,
  'members cannot directly write the private photo bucket'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000005',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'authenticated',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}',
  true
);
UPDATE public.profiles
SET profile_status = 'under_review'
WHERE user_id = '44000000-0000-0000-0000-000000000004';

SELECT lives_ok(
  $$SELECT public.admin_review_photo(
      '44300000-0000-0000-0000-000000000002',
      'approved',
      NULL
    )$$,
  'existing admin photo review remains compatible'
);

SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SELECT set_config(
  'request.jwt.claim.sub',
  '44000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claim.role',
  'service_role',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);

SELECT lives_ok(
  $$SELECT * FROM public.claim_photo_cleanup(20)$$,
  'service role can claim a bounded cleanup batch'
);

SELECT throws_ok(
  $$SELECT public.fail_photo_cleanup(
      (
        SELECT cleanup.cleanup_id
        FROM private.photo_storage_cleanup AS cleanup
        WHERE cleanup.operation_id = (
          SELECT operation.operation_id
          FROM private.photo_upload_operations AS operation
          WHERE operation.user_id =
            '44000000-0000-0000-0000-000000000004'
            AND operation.status = 'failed'
        )
      ),
      '00000000-0000-0000-0000-000000000000',
      'storage_unavailable'
    )$$,
  'P0001',
  'photo_cleanup_lease_invalid',
  'cleanup jobs reject a non-owning lease token'
);

SELECT is(
  (
    SELECT cleanup.status
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.photo_id = '44300000-0000-0000-0000-000000000001'
  ),
  'leased',
  'cleanup claim creates a lease for the removed-photo job'
);

SELECT lives_ok(
  $$SELECT public.fail_photo_cleanup(
      (
        SELECT cleanup.cleanup_id
        FROM private.photo_storage_cleanup AS cleanup
        WHERE cleanup.operation_id = (
          SELECT operation.operation_id
          FROM private.photo_upload_operations AS operation
          WHERE operation.user_id =
            '44000000-0000-0000-0000-000000000004'
            AND operation.status = 'failed'
        )
      ),
      (
        SELECT cleanup.lease_token
        FROM private.photo_storage_cleanup AS cleanup
        WHERE cleanup.operation_id = (
          SELECT operation.operation_id
          FROM private.photo_upload_operations AS operation
          WHERE operation.user_id =
            '44000000-0000-0000-0000-000000000004'
            AND operation.status = 'failed'
        )
      ),
      'storage_unavailable'
    )$$,
  'a trusted worker can record a safe cleanup failure'
);

SELECT is(
  (
    SELECT cleanup.status
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id = (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
        AND operation.status = 'failed'
    )
  ),
  'retry',
  'cleanup failure remains retryable'
);

SELECT lives_ok(
  $$SELECT public.complete_photo_cleanup(
    (
      SELECT cleanup.cleanup_id
      FROM private.photo_storage_cleanup AS cleanup
      WHERE cleanup.photo_id = '44300000-0000-0000-0000-000000000001'
    ),
    (
      SELECT cleanup.lease_token
      FROM private.photo_storage_cleanup AS cleanup
      WHERE cleanup.photo_id = '44300000-0000-0000-0000-000000000001'
    )
  )$$,
  'completion accepts an already-absent Storage object'
);

SELECT ok(
  (
    SELECT photo.storage_deleted_at IS NOT NULL
    FROM public.photos AS photo
    WHERE photo.id = '44300000-0000-0000-0000-000000000001'
  )
  AND (
    SELECT cleanup.status = 'complete'
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.photo_id = '44300000-0000-0000-0000-000000000001'
  ),
  'cleanup completion marks storage deleted only after object absence'
);

UPDATE private.photo_storage_cleanup AS cleanup
SET available_at = pg_catalog.clock_timestamp()
WHERE cleanup.operation_id = (
  SELECT operation.operation_id
  FROM private.photo_upload_operations AS operation
  WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
    AND operation.status = 'failed'
);

SELECT lives_ok(
  $$SELECT * FROM public.claim_photo_cleanup(20)$$,
  'retryable cleanup can be claimed again'
);

SELECT is(
  (
    SELECT cleanup.attempt_count::integer
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id = (
      SELECT operation.operation_id
      FROM private.photo_upload_operations AS operation
      WHERE operation.user_id = '44000000-0000-0000-0000-000000000004'
        AND operation.status = 'failed'
    )
  ),
  2,
  'reclaiming a cleanup job increments its bounded attempt count'
);

SELECT * FROM finish();
ROLLBACK;
