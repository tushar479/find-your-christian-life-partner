-- Run only against an isolated disposable Supabase database after Phase 4A,
-- Phase 4C-2A, and Phase 4C-2A.1 migrations have been applied. Do not run
-- against DEV.
--
-- Two-session concurrency check (separate disposable DB sessions):
-- Commit a fixture reservation for a member in the isolated database first,
-- then use its operation UUID below in two independent psql sessions.
-- Session A:
--   BEGIN;
--   SELECT set_config('request.jwt.claim.role', 'service_role', true);
--   SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
--   SELECT * FROM public.claim_photo_processing('<operation_uuid>');
--   -- Keep this transaction open.
-- Session B sets the same service-role claims and calls the same RPC. It waits
-- for A, then must fail with photo_processing_already_claimed after A commits.
-- Exactly one token may be returned. Repeat with a fresh reservation to verify
-- the race rather than only the sequential duplicate assertion below.
BEGIN;

SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  (
    '45000000-0000-0000-0000-000000000001',
    'phase-4c-2a-1-a@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '45000000-0000-0000-0000-000000000002',
    'phase-4c-2a-1-b@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '45000000-0000-0000-0000-000000000003',
    'phase-4c-2a-1-c@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '45000000-0000-0000-0000-000000000004',
    'phase-4c-2a-1-d@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  ),
  (
    '45000000-0000-0000-0000-000000000005',
    'phase-4c-2a-1-e@example.invalid',
    pg_catalog.now(),
    '{}'::jsonb
  );

INSERT INTO public.profiles (user_id)
VALUES
  ('45000000-0000-0000-0000-000000000001'),
  ('45000000-0000-0000-0000-000000000002'),
  ('45000000-0000-0000-0000-000000000003'),
  ('45000000-0000-0000-0000-000000000004'),
  ('45000000-0000-0000-0000-000000000005');

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'private.photo_upload_operations',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'service_role',
    'private.photo_upload_operations',
    'SELECT'
  ),
  'processing lease columns do not grant direct private-table access'
);

SELECT ok(
  to_regprocedure('public.begin_photo_upload(uuid,uuid)') IS NULL
  AND NOT has_function_privilege(
    'authenticated',
    'public.claim_photo_processing(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.begin_photo_upload(uuid,uuid,uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.reconcile_photo_upload(uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.claim_photo_processing(uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.begin_photo_upload(uuid,uuid,uuid)',
    'EXECUTE'
  )
  AND has_function_privilege(
    'service_role',
    'public.reconcile_photo_upload(uuid)',
    'EXECUTE'
  ),
  'only service_role can claim processing, begin, or reconcile uploads'
);

SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      '45000000-0000-0000-0000-000000000099'
    )$$,
  '42501',
  NULL,
  'authenticated members cannot invoke upload reconciliation'
);
RESET ROLE;

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000001'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.processing_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000001'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000001'
  ),
  true
);

SELECT set_config(
  'test.first_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    ) AS claim
  ),
  true
);

SELECT ok(
  pg_catalog.current_setting('test.first_processing_token')::uuid IS NOT NULL,
  'first processing claim issues a trusted lease token'
);

SELECT throws_ok(
  $$SELECT * FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_processing_already_claimed',
  'a duplicate active processing claim is rejected'
);

UPDATE private.photo_upload_operations AS operation
SET processing_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '4 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT throws_ok(
  $$SELECT * FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_processing_already_claimed',
  'an expired processing lease remains protected during the five-minute grace'
);

UPDATE private.photo_upload_operations AS operation
SET processing_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT set_config(
  'test.recovered_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    ) AS claim
  ),
  true
);

SELECT ok(
  pg_catalog.current_setting('test.recovered_processing_token')::uuid
    <> pg_catalog.current_setting('test.first_processing_token')::uuid,
  'reclaim after the grace rotates the processing token'
);

SELECT throws_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid,
      pg_catalog.current_setting('test.first_processing_token')::uuid,
      NULL
    )$$,
  'P0001',
  'photo_processing_lease_invalid',
  'a stale processing token cannot hand off to upload'
);

SELECT lives_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid,
      pg_catalog.current_setting('test.recovered_processing_token')::uuid,
      NULL
    )$$,
  'a valid processing claim transitions the operation to uploading'
);

SELECT ok(
  (
    SELECT operation.status = 'uploading'
      AND operation.processing_lease_token IS NULL
      AND operation.processing_lease_until IS NULL
      AND operation.upload_lease_token IS NOT NULL
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  ),
  'successful handoff consumes the processing lease and issues an upload lease'
);

SELECT set_config(
  'test.first_upload_token',
  (
    SELECT operation.upload_lease_token::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  ),
  true
);

SELECT throws_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid,
      pg_catalog.current_setting('test.recovered_processing_token')::uuid,
      NULL
    )$$,
  'P0001',
  'photo_upload_begin_already_claimed',
  'a duplicate begin cannot authorize a second active writer'
);

UPDATE private.photo_upload_operations AS operation
SET upload_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT set_config(
  'test.recovery_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    ) AS claim
  ),
  true
);

SELECT throws_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid,
      pg_catalog.current_setting('test.recovery_processing_token')::uuid,
      '00000000-0000-0000-0000-000000000099'
    )$$,
  'P0001',
  'photo_upload_lease_invalid',
  'upload recovery rejects a stale prior upload token'
);

SELECT lives_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid,
      pg_catalog.current_setting('test.recovery_processing_token')::uuid,
      pg_catalog.current_setting('test.first_upload_token')::uuid
    )$$,
  'upload recovery accepts the prior token only after its lease and grace'
);

SELECT ok(
  (
    SELECT operation.upload_lease_token::text
      <> pg_catalog.current_setting('test.first_upload_token')
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  ),
  'upload recovery rotates the upload lease token'
);

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_upload_in_progress',
  'reconciliation is blocked while the upload lease is active'
);

UPDATE private.photo_upload_operations AS operation
SET upload_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '2 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_upload_reconciliation_grace_active',
  'reconciliation is blocked during the five-minute upload safety grace'
);

UPDATE private.photo_upload_operations AS operation
SET upload_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_storage_object_invalid',
  'reconciliation rejects a missing canonical Storage object'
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
WHERE operation.operation_id =
  pg_catalog.current_setting('test.processing_operation')::uuid;

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_storage_object_invalid',
  'reconciliation rejects an object with a non-WebP MIME type'
);

UPDATE storage.objects
SET metadata = pg_catalog.jsonb_build_object(
  'mimetype',
  'image/webp',
  'size',
  1000001
)
WHERE bucket_id = 'profile-photos'
  AND name = (
    SELECT operation.storage_path
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  );

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_storage_object_invalid',
  'reconciliation rejects an object larger than one megabyte'
);

UPDATE storage.objects
SET metadata = pg_catalog.jsonb_build_object(
  'mimetype',
  'image/webp',
  'size',
  90000
)
WHERE bucket_id = 'profile-photos'
  AND name = (
    SELECT operation.storage_path
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  );

SELECT throws_ok(
  $$SELECT * FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_upload_storage_object_exists',
  'an existing canonical Storage object blocks reprocessing and recovery'
);

SELECT is(
  public.reconcile_photo_upload(
    pg_catalog.current_setting('test.processing_operation')::uuid
  ),
  90000::bigint,
  'reconciliation confirms an existing valid object after the lease grace'
);

SELECT is(
  public.reconcile_photo_upload(
    pg_catalog.current_setting('test.processing_operation')::uuid
  ),
  90000::bigint,
  'reconciliation is idempotent for an unchanged confirmed object'
);

UPDATE storage.objects
SET metadata = pg_catalog.jsonb_build_object(
  'mimetype',
  'image/webp',
  'size',
  90001
)
WHERE bucket_id = 'profile-photos'
  AND name = (
    SELECT operation.storage_path
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  );

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'P0001',
  'photo_storage_object_changed',
  'idempotent reconciliation rejects a changed object size'
);

UPDATE storage.objects
SET metadata = pg_catalog.jsonb_build_object(
  'mimetype',
  'image/webp',
  'size',
  90000
)
WHERE bucket_id = 'profile-photos'
  AND name = (
    SELECT operation.storage_path
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.processing_operation')::uuid
  );

SELECT lives_ok(
  $$SELECT public.confirm_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'the existing confirmation RPC remains idempotent after reconciliation'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000001',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);

SELECT lives_ok(
  $$SELECT * FROM public.finalize_own_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'confirmed upload finalizes through the authenticated member RPC'
);

SELECT lives_ok(
  $$SELECT * FROM public.finalize_own_photo_upload(
      pg_catalog.current_setting('test.processing_operation')::uuid
    )$$,
  'finalization replay remains idempotent'
);

SELECT ok(
  (
    SELECT pg_catalog.count(*) = 1
      AND pg_catalog.bool_and(photo.is_primary)
      AND pg_catalog.bool_and(photo.review_status = 'pending')
    FROM public.photos AS photo
    WHERE photo.user_id = '45000000-0000-0000-0000-000000000001'
      AND photo.removed_at IS NULL
  ),
  'idempotent finalization creates one pending primary photo'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000002',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000002","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000002'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.deadline_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000002'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000002'
  ),
  true
);
SELECT set_config(
  'test.deadline_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.deadline_operation')::uuid
    ) AS claim
  ),
  true
);
SELECT * FROM public.begin_photo_upload(
  pg_catalog.current_setting('test.deadline_operation')::uuid,
  pg_catalog.current_setting('test.deadline_processing_token')::uuid,
  NULL
);
SELECT set_config(
  'test.deadline_upload_token',
  (
    SELECT operation.upload_lease_token::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.deadline_operation')::uuid
  ),
  true
);

UPDATE private.photo_upload_operations AS operation
SET
  created_at = pg_catalog.clock_timestamp() - INTERVAL '61 minutes',
  expires_at = pg_catalog.clock_timestamp() - INTERVAL '2 minutes',
  upload_lease_until = pg_catalog.clock_timestamp() - INTERVAL '2 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.deadline_operation')::uuid;

SELECT throws_ok(
  $$SELECT * FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.deadline_operation')::uuid
    )$$,
  'P0001',
  'photo_upload_operation_expired',
  'no processing claim is issued after the hard 60-minute deadline'
);

SELECT throws_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.deadline_operation')::uuid,
      '00000000-0000-0000-0000-000000000098',
      pg_catalog.current_setting('test.deadline_upload_token')::uuid
    )$$,
  'P0001',
  'photo_upload_operation_expired',
  'upload handoff or recovery cannot proceed after the hard deadline'
);

UPDATE private.photo_upload_operations AS operation
SET
  status = 'failed',
  failure_code = 'processing_failed',
  upload_lease_until = NULL,
  upload_lease_token = NULL
WHERE operation.operation_id =
  pg_catalog.current_setting('test.deadline_operation')::uuid;

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000003',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000003","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000003'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.locked_profile_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000003'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000003'
  ),
  true
);
SELECT set_config(
  'test.locked_profile_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.locked_profile_operation')::uuid
    ) AS claim
  ),
  true
);

UPDATE public.profiles
SET profile_status = 'under_review'
WHERE user_id = '45000000-0000-0000-0000-000000000003';

SELECT throws_ok(
  $$SELECT * FROM public.begin_photo_upload(
      pg_catalog.current_setting('test.locked_profile_operation')::uuid,
      pg_catalog.current_setting('test.locked_profile_token')::uuid,
      NULL
    )$$,
  'P0001',
  'profile_not_editable',
  'a profile locked during processing cannot hand off to Storage'
);

UPDATE public.profiles
SET profile_status = 'draft'
WHERE user_id = '45000000-0000-0000-0000-000000000003';

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000004'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.expiry_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000004'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000004'
  ),
  true
);
SELECT set_config(
  'test.expiry_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.expiry_operation')::uuid
    ) AS claim
  ),
  true
);

UPDATE private.photo_upload_operations AS operation
SET
  created_at = pg_catalog.clock_timestamp() - INTERVAL '20 minutes',
  expires_at = pg_catalog.clock_timestamp() - INTERVAL '10 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.expiry_operation')::uuid;

SELECT is(
  public.discover_expired_photo_uploads(20),
  0,
  'discovery cannot expire an operation with an active processing claim'
);

SELECT is(
  (
    SELECT operation.status
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.expiry_operation')::uuid
  ),
  'reserved',
  'active processing remains reserved through the expiry grace'
);

UPDATE private.photo_upload_operations AS operation
SET processing_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.expiry_operation')::uuid;

SELECT is(
  public.discover_expired_photo_uploads(20),
  1,
  'discovery expires an abandoned processing claim after its grace'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id =
      pg_catalog.current_setting('test.expiry_operation')::uuid
  ),
  'an operation that never began Storage does not queue object cleanup'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000005',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000005","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000005'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.cleanup_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000005'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000005'
  ),
  true
);
SELECT set_config(
  'test.cleanup_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.cleanup_operation')::uuid
    ) AS claim
  ),
  true
);
SELECT * FROM public.begin_photo_upload(
  pg_catalog.current_setting('test.cleanup_operation')::uuid,
  pg_catalog.current_setting('test.cleanup_processing_token')::uuid,
  NULL
);

INSERT INTO storage.objects (bucket_id, name, metadata)
SELECT
  'profile-photos',
  operation.storage_path,
  pg_catalog.jsonb_build_object(
    'mimetype',
    'image/webp',
    'size',
    80000
  )
FROM private.photo_upload_operations AS operation
WHERE operation.operation_id =
  pg_catalog.current_setting('test.cleanup_operation')::uuid;

UPDATE private.photo_upload_operations AS operation
SET
  created_at = pg_catalog.clock_timestamp() - INTERVAL '20 minutes',
  expires_at = pg_catalog.clock_timestamp() - INTERVAL '10 minutes',
  upload_lease_until = pg_catalog.clock_timestamp() + INTERVAL '1 minute'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.cleanup_operation')::uuid;

SELECT is(
  public.discover_expired_photo_uploads(20),
  0,
  'discovery cannot expire an active upload lease'
);

UPDATE private.photo_upload_operations AS operation
SET upload_lease_until =
  pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.cleanup_operation')::uuid;

SELECT is(
  public.discover_expired_photo_uploads(20),
  0,
  'discovery preserves a valid object while its reconciliation window is open'
);

SELECT is(
  (
    SELECT operation.status
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id =
      pg_catalog.current_setting('test.cleanup_operation')::uuid
  ),
  'uploading',
  'eligible reconciliation remains available without expiring the operation'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id =
      pg_catalog.current_setting('test.cleanup_operation')::uuid
  ),
  0,
  'valid object is not queued for premature cleanup'
);

SELECT is(
  public.reconcile_photo_upload(
    pg_catalog.current_setting('test.cleanup_operation')::uuid
  ),
  80000::bigint,
  'a valid object can be reconciled while discovery preserves the window'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000005',
  true
);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000005","role":"authenticated"}',
  true
);
SELECT lives_ok(
  $$SELECT * FROM public.finalize_own_photo_upload(
      pg_catalog.current_setting('test.cleanup_operation')::uuid
    )$$,
  'member finalization succeeds after trusted reconciliation'
);

SELECT set_config(
  'request.jwt.claim.sub',
  '45000000-0000-0000-0000-000000000004',
  true
);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"45000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);
SELECT * FROM public.reserve_own_photo_upload(
  '45100000-0000-0000-0000-000000000006'
);
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config(
  'request.jwt.claims',
  '{"role":"service_role"}',
  true
);
SELECT set_config(
  'test.deadline_cleanup_operation',
  (
    SELECT operation.operation_id::text
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = '45000000-0000-0000-0000-000000000004'
      AND operation.idempotency_key =
        '45100000-0000-0000-0000-000000000006'
  ),
  true
);
SELECT set_config(
  'test.deadline_cleanup_processing_token',
  (
    SELECT claim.processing_lease_token::text
    FROM public.claim_photo_processing(
      pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid
    ) AS claim
  ),
  true
);
SELECT * FROM public.begin_photo_upload(
  pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid,
  pg_catalog.current_setting('test.deadline_cleanup_processing_token')::uuid,
  NULL
);

INSERT INTO storage.objects (bucket_id, name, metadata)
SELECT
  'profile-photos',
  operation.storage_path,
  pg_catalog.jsonb_build_object(
    'mimetype',
    'image/webp',
    'size',
    81000
  )
FROM private.photo_upload_operations AS operation
WHERE operation.operation_id =
  pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid;

UPDATE private.photo_upload_operations AS operation
SET
  created_at = pg_catalog.clock_timestamp() - INTERVAL '61 minutes',
  expires_at = pg_catalog.clock_timestamp() - INTERVAL '2 minutes',
  upload_lease_until = pg_catalog.clock_timestamp() - INTERVAL '6 minutes'
WHERE operation.operation_id =
  pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid;

SELECT throws_ok(
  $$SELECT public.reconcile_photo_upload(
      pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid
    )$$,
  'P0001',
  'photo_upload_operation_expired',
  'reconciliation is rejected after the 60-minute hard deadline'
);

SELECT is(
  public.discover_expired_photo_uploads(20),
  1,
  'discovery expires the object after its reconciliation window closes'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id =
      pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid
  ),
  1,
  'cleanup is queued once the hard-deadline recovery window closes'
);

SELECT is(
  public.discover_expired_photo_uploads(20),
  0,
  'repeated discovery remains idempotent after window closure'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.operation_id =
      pg_catalog.current_setting('test.deadline_cleanup_operation')::uuid
  ),
  1,
  'repeated discovery does not duplicate cleanup'
);

SELECT * FROM finish();
ROLLBACK;
