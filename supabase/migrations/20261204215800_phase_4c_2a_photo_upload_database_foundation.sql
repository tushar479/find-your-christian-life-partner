BEGIN;

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT photo.user_id
    FROM public.photos AS photo
    WHERE photo.removed_at IS NULL
    GROUP BY photo.user_id
    HAVING pg_catalog.count(*) FILTER (WHERE photo.is_primary) <> 1
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'phase_4c_2a_active_photo_primary_preflight_failed';
  END IF;
END;
$preflight$;

CREATE TABLE private.photo_upload_operations (
  operation_id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  photo_id uuid NOT NULL DEFAULT pg_catalog.gen_random_uuid(),
  storage_path text NOT NULL,
  idempotency_key uuid NOT NULL,
  operation_kind text NOT NULL DEFAULT 'upload',
  status text NOT NULL DEFAULT 'reserved',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  expires_at timestamptz NOT NULL,
  upload_lease_until timestamptz,
  upload_lease_token uuid,
  storage_confirmed_at timestamptz,
  output_bytes bigint,
  completed_at timestamptz,
  failure_code text,
  CONSTRAINT photo_upload_operations_photo_id_unique
    UNIQUE (photo_id),
  CONSTRAINT photo_upload_operations_storage_path_unique
    UNIQUE (storage_path),
  CONSTRAINT photo_upload_operations_idempotency_unique
    UNIQUE (user_id, idempotency_key),
  CONSTRAINT photo_upload_operations_kind_valid
    CHECK (operation_kind = 'upload'),
  CONSTRAINT photo_upload_operations_status_valid
    CHECK (
      status IN (
        'reserved',
        'uploading',
        'confirmed',
        'completed',
        'cancelled',
        'failed',
        'expired'
      )
    ),
  CONSTRAINT photo_upload_operations_path_matches_ids
    CHECK (
      storage_path = user_id::text || '/' || photo_id::text || '.webp'
    ),
  CONSTRAINT photo_upload_operations_expiry_valid
    CHECK (expires_at > created_at),
  CONSTRAINT photo_upload_operations_upload_lease_consistent
    CHECK (
      (status = 'uploading')
      = (
        upload_lease_until IS NOT NULL
        AND upload_lease_token IS NOT NULL
      )
    ),
  CONSTRAINT photo_upload_operations_confirmation_consistent
    CHECK (
      (storage_confirmed_at IS NULL) = (output_bytes IS NULL)
      AND (
        status NOT IN ('confirmed', 'completed')
        OR storage_confirmed_at IS NOT NULL
      )
      AND (
        output_bytes IS NULL
        OR output_bytes BETWEEN 1 AND 1000000
      )
    ),
  CONSTRAINT photo_upload_operations_completion_consistent
    CHECK ((status = 'completed') = (completed_at IS NOT NULL)),
  CONSTRAINT photo_upload_operations_failure_code_valid
    CHECK (
      (status = 'failed') = (failure_code IS NOT NULL)
      AND (
        failure_code IS NULL
        OR failure_code IN (
          'processing_failed',
          'upload_failed',
          'upload_timeout',
          'storage_confirmation_failed'
        )
      )
    )
);

CREATE UNIQUE INDEX photo_upload_operations_one_active_per_user
  ON private.photo_upload_operations (user_id)
  WHERE status IN ('reserved', 'uploading', 'confirmed');

CREATE INDEX photo_upload_operations_expiry_idx
  ON private.photo_upload_operations (expires_at)
  WHERE status IN ('reserved', 'uploading', 'confirmed');

ALTER TABLE private.photo_upload_operations ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.photo_upload_operations
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE private.photo_storage_cleanup (
  cleanup_id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  photo_id uuid
    REFERENCES public.photos (id)
    ON DELETE RESTRICT,
  operation_id uuid
    REFERENCES private.photo_upload_operations (operation_id)
    ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending',
  attempt_count smallint NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  completed_at timestamptz,
  CONSTRAINT photo_storage_cleanup_one_source
    CHECK ((photo_id IS NOT NULL) <> (operation_id IS NOT NULL)),
  CONSTRAINT photo_storage_cleanup_status_valid
    CHECK (
      status IN (
        'pending',
        'leased',
        'retry',
        'complete',
        'needs_attention'
      )
    ),
  CONSTRAINT photo_storage_cleanup_attempts_valid
    CHECK (attempt_count BETWEEN 0 AND 5),
  CONSTRAINT photo_storage_cleanup_lease_consistent
    CHECK (
      (lease_token IS NULL) = (lease_expires_at IS NULL)
      AND (status = 'leased') = (lease_token IS NOT NULL)
    ),
  CONSTRAINT photo_storage_cleanup_completion_consistent
    CHECK ((status = 'complete') = (completed_at IS NOT NULL)),
  CONSTRAINT photo_storage_cleanup_error_code_valid
    CHECK (
      last_error_code IS NULL
      OR last_error_code IN (
        'storage_unavailable',
        'rate_limited',
        'timeout',
        'permission_denied',
        'unknown'
      )
    )
);

CREATE UNIQUE INDEX photo_storage_cleanup_one_job_per_photo
  ON private.photo_storage_cleanup (photo_id)
  WHERE photo_id IS NOT NULL;

CREATE UNIQUE INDEX photo_storage_cleanup_one_job_per_operation
  ON private.photo_storage_cleanup (operation_id)
  WHERE operation_id IS NOT NULL;

CREATE INDEX photo_storage_cleanup_due_idx
  ON private.photo_storage_cleanup (status, available_at, created_at);

ALTER TABLE private.photo_storage_cleanup ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.photo_storage_cleanup
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.photo_storage_object_size(
  p_user_id uuid,
  p_photo_id uuid,
  p_storage_path text
)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN bucket.public = false
      AND bucket.file_size_limit >= 1000000
      AND 'image/webp'::text = ANY (bucket.allowed_mime_types)
      AND object.metadata ->> 'mimetype' = 'image/webp'
      AND pg_catalog.pg_input_is_valid(
        object.metadata ->> 'size',
        'bigint'
      )
    THEN CASE
      WHEN (object.metadata ->> 'size')::bigint BETWEEN 1 AND 1000000
      THEN (object.metadata ->> 'size')::bigint
      ELSE NULL::bigint
    END
    ELSE NULL::bigint
  END
  FROM storage.objects AS object
  JOIN storage.buckets AS bucket
    ON bucket.id = object.bucket_id
  WHERE bucket.id = 'profile-photos'
    AND object.name = p_storage_path
    AND p_storage_path =
      p_user_id::text || '/' || p_photo_id::text || '.webp'
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION private.photo_storage_object_size(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.enforce_active_photo_primary()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_user_ids uuid[];
  v_user_id uuid;
  v_active_count integer;
  v_primary_count integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_user_ids := ARRAY[OLD.user_id];
  ELSIF TG_OP = 'UPDATE' THEN
    v_user_ids := ARRAY[OLD.user_id, NEW.user_id];
  ELSE
    v_user_ids := ARRAY[NEW.user_id];
  END IF;

  FOREACH v_user_id IN ARRAY v_user_ids
  LOOP
    SELECT
      pg_catalog.count(*)::integer,
      pg_catalog.count(*) FILTER (WHERE photo.is_primary)::integer
    INTO v_active_count, v_primary_count
    FROM public.photos AS photo
    WHERE photo.user_id = v_user_id
      AND photo.removed_at IS NULL;

    IF v_active_count > 0 AND v_primary_count <> 1 THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'active_photo_primary_invariant_failed';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION private.enforce_active_photo_primary()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.prevent_photo_owner_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_owner_immutable';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_photo_owner_change()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER photos_prevent_owner_change
BEFORE UPDATE OF user_id
ON public.photos
FOR EACH ROW
EXECUTE FUNCTION private.prevent_photo_owner_change();

CREATE CONSTRAINT TRIGGER photos_active_primary_invariant
AFTER INSERT OR UPDATE OR DELETE
ON public.photos
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION private.enforce_active_photo_primary();

CREATE FUNCTION public.reserve_own_photo_upload(
  p_idempotency_key uuid
)
RETURNS TABLE (
  operation_id uuid,
  photo_id uuid,
  operation_status text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_email_confirmed_at timestamptz;
  v_operation private.photo_upload_operations%ROWTYPE;
  v_expired private.photo_upload_operations%ROWTYPE;
  v_active_photo_count integer;
  v_storage_exists boolean;
  v_photo_id uuid := pg_catalog.gen_random_uuid();
BEGIN
  IF v_user_id IS NULL OR p_idempotency_key IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_or_idempotency_key_required';
  END IF;

  SELECT auth_user.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id
  FOR KEY SHARE;

  IF NOT FOUND OR v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'email_unconfirmed';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = v_user_id
    AND account.role = 'member'::public.user_role
    AND account.account_status = 'pending'::public.account_status
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible';
  END IF;

  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
    AND profile.profile_status IN (
      'draft'::public.profile_status,
      'changes_required'::public.profile_status
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.user_id = v_user_id
    AND operation.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN QUERY
    SELECT
      v_operation.operation_id,
      v_operation.photo_id,
      v_operation.status,
      v_operation.expires_at;
    RETURN;
  END IF;

  FOR v_expired IN
    SELECT operation.*
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = v_user_id
      AND operation.status IN ('reserved', 'uploading', 'confirmed')
      AND (
        (
          operation.status = 'reserved'
          AND operation.expires_at + INTERVAL '5 minutes' <= v_now
        )
        OR (
          operation.status = 'uploading'
          AND operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
        )
        OR (
          operation.status = 'confirmed'
          AND operation.expires_at + INTERVAL '5 minutes' <= v_now
        )
      )
    FOR UPDATE
  LOOP
    UPDATE private.photo_upload_operations AS operation
    SET
      status = 'expired',
      upload_lease_until = NULL,
      upload_lease_token = NULL
    WHERE operation.operation_id = v_expired.operation_id;

    IF v_expired.status IN ('uploading', 'confirmed') THEN
      INSERT INTO private.photo_storage_cleanup (
        operation_id,
        available_at
      )
      VALUES (
        v_expired.operation_id,
        CASE
          WHEN v_expired.status = 'uploading'
            THEN v_expired.upload_lease_until + INTERVAL '5 minutes'
          ELSE v_expired.expires_at + INTERVAL '5 minutes'
        END
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM private.photo_upload_operations AS operation
    WHERE operation.user_id = v_user_id
      AND operation.status IN ('reserved', 'uploading', 'confirmed')
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_in_progress';
  END IF;

  SELECT pg_catalog.count(*)::integer
  INTO v_active_photo_count
  FROM public.photos AS photo
  WHERE photo.user_id = v_user_id
    AND photo.removed_at IS NULL;

  IF v_active_photo_count >= 5 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_limit_reached';
  END IF;

  INSERT INTO private.photo_upload_operations (
    user_id,
    photo_id,
    storage_path,
    idempotency_key,
    expires_at
  )
  VALUES (
    v_user_id,
    v_photo_id,
    v_user_id::text || '/'
      || v_photo_id::text || '.webp',
    p_idempotency_key,
    v_now + INTERVAL '15 minutes'
  )
  RETURNING * INTO v_operation;

  RETURN QUERY
  SELECT
    v_operation.operation_id,
    v_operation.photo_id,
    v_operation.status,
    v_operation.expires_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_own_photo_upload(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.reserve_own_photo_upload(uuid)
  TO authenticated;

CREATE FUNCTION public.discover_expired_photo_uploads(
  p_limit integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_operation private.photo_upload_operations%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_count integer := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_limit IS NULL
     OR p_limit NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_expiry_discovery_required';
    END IF;

  v_now := pg_catalog.clock_timestamp();

  FOR v_operation IN
    SELECT operation.*
    FROM private.photo_upload_operations AS operation
    WHERE operation.status IN ('reserved', 'uploading', 'confirmed')
      AND (
        (
          operation.status = 'reserved'
          AND operation.expires_at + INTERVAL '5 minutes' <= v_now
        )
        OR (
          operation.status = 'uploading'
          AND operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
        )
        OR (
          operation.status = 'confirmed'
          AND operation.expires_at + INTERVAL '5 minutes' <= v_now
        )
      )
    ORDER BY operation.created_at, operation.operation_id
    FOR UPDATE SKIP LOCKED
    LIMIT p_limit
  LOOP
    UPDATE private.photo_upload_operations AS operation
    SET
      status = 'expired',
      upload_lease_until = NULL,
      upload_lease_token = NULL
    WHERE operation.operation_id = v_operation.operation_id;

    IF v_operation.status IN ('uploading', 'confirmed') THEN
      INSERT INTO private.photo_storage_cleanup (
        operation_id,
        available_at
      )
      VALUES (
        v_operation.operation_id,
        CASE
          WHEN v_operation.status = 'uploading'
            THEN v_operation.upload_lease_until + INTERVAL '5 minutes'
          ELSE v_operation.expires_at + INTERVAL '5 minutes'
        END
      )
      ON CONFLICT DO NOTHING;
    END IF;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.discover_expired_photo_uploads(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.discover_expired_photo_uploads(integer)
  TO service_role;

CREATE FUNCTION public.begin_photo_upload(
  p_operation_id uuid,
  p_upload_lease_token uuid DEFAULT NULL
)
RETURNS TABLE (
  photo_id uuid,
  storage_path text,
  upload_lease_until timestamptz,
  upload_lease_token uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_operation private.photo_upload_operations%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_storage_exists boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_upload_required';
  END IF;

  SELECT operation.user_id
  INTO v_user_id
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_found';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = v_user_id
    AND account.role = 'member'::public.user_role
    AND account.account_status = 'pending'::public.account_status
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible';
  END IF;

  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
    AND profile.profile_status IN (
      'draft'::public.profile_status,
      'changes_required'::public.profile_status
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
    AND operation.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_found';
  END IF;

  IF v_operation.status = 'uploading' THEN
    IF v_operation.upload_lease_until + INTERVAL '5 minutes' > v_now THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_begin_already_claimed';
    END IF;

    IF p_upload_lease_token IS NULL
       OR v_operation.upload_lease_token IS DISTINCT FROM p_upload_lease_token THEN
      IF v_operation.expires_at <= v_now THEN
        RAISE EXCEPTION USING
          ERRCODE = 'P0001',
          MESSAGE = 'photo_upload_operation_expired';
      END IF;

      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_begin_already_claimed';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM storage.objects AS object
      WHERE object.bucket_id = 'profile-photos'
        AND object.name = v_operation.storage_path
    )
    INTO v_storage_exists;

    IF v_storage_exists THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_storage_object_exists';
    END IF;

    UPDATE private.photo_upload_operations AS operation
    SET
      expires_at = GREATEST(
        operation.expires_at,
        v_now + INTERVAL '15 minutes'
      ),
      upload_lease_until = LEAST(
        GREATEST(operation.expires_at, v_now + INTERVAL '15 minutes'),
        v_now + INTERVAL '10 minutes'
      ),
      upload_lease_token = pg_catalog.gen_random_uuid()
    WHERE operation.operation_id = p_operation_id
    RETURNING * INTO v_operation;

    RETURN QUERY
    SELECT
      v_operation.photo_id,
      v_operation.storage_path,
      v_operation.upload_lease_until,
      v_operation.upload_lease_token;
    RETURN;
  END IF;

  IF v_operation.status <> 'reserved'
     OR v_operation.expires_at <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_active';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'profile-photos'
      AND object.name = v_operation.storage_path
  )
  INTO v_storage_exists;

  IF v_storage_exists THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_storage_object_exists';
  END IF;

  UPDATE private.photo_upload_operations AS operation
  SET
    status = 'uploading',
    upload_lease_until = LEAST(
      operation.expires_at,
      v_now + INTERVAL '10 minutes'
    ),
    upload_lease_token = pg_catalog.gen_random_uuid()
  WHERE operation.operation_id = p_operation_id
  RETURNING * INTO v_operation;

  RETURN QUERY
  SELECT
    v_operation.photo_id,
    v_operation.storage_path,
    v_operation.upload_lease_until,
    v_operation.upload_lease_token;
END;
$function$;

REVOKE ALL ON FUNCTION public.begin_photo_upload(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_photo_upload(uuid, uuid)
  TO service_role;

CREATE FUNCTION public.confirm_photo_upload(
  p_operation_id uuid
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_operation private.photo_upload_operations%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_output_bytes bigint;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_upload_required';
  END IF;

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_operation.status NOT IN ('uploading', 'confirmed') THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_active';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  IF (
    v_operation.status = 'uploading'
    AND v_operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
  ) OR (
    v_operation.status = 'confirmed'
    AND v_operation.expires_at + INTERVAL '5 minutes' <= v_now
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  v_output_bytes := private.photo_storage_object_size(
    v_operation.user_id,
    v_operation.photo_id,
    v_operation.storage_path
  );

  IF v_output_bytes IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_storage_object_invalid';
  END IF;

  IF v_operation.status = 'confirmed' THEN
    IF v_operation.output_bytes <> v_output_bytes THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_storage_object_changed';
    END IF;

    RETURN v_output_bytes;
  END IF;

  UPDATE private.photo_upload_operations AS operation
  SET
    status = 'confirmed',
    upload_lease_until = NULL,
    upload_lease_token = NULL,
    storage_confirmed_at = v_now,
    output_bytes = v_output_bytes
  WHERE operation.operation_id = p_operation_id;

  RETURN v_output_bytes;
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_photo_upload(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_photo_upload(uuid)
  TO service_role;

CREATE FUNCTION public.fail_photo_upload(
  p_operation_id uuid,
  p_failure_code text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_operation private.photo_upload_operations%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_storage_exists boolean;
  v_new_status text;
  v_cleanup_available_at timestamptz;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL
     OR p_failure_code IS NULL
     OR p_failure_code NOT IN (
       'processing_failed',
       'upload_failed',
       'upload_timeout',
       'storage_confirmation_failed'
     ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_upload_required';
  END IF;

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_found';
  END IF;

  v_now := pg_catalog.clock_timestamp();

  IF v_operation.status IN ('failed', 'expired', 'cancelled') THEN
    RETURN v_operation.status;
  END IF;

  IF v_operation.status NOT IN ('reserved', 'uploading') THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_failible';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'profile-photos'
      AND object.name = v_operation.storage_path
  )
  INTO v_storage_exists;

  v_new_status := CASE
    WHEN (
      v_operation.status = 'uploading'
      AND v_operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
    ) OR (
      v_operation.status = 'reserved'
      AND v_operation.expires_at + INTERVAL '5 minutes' <= v_now
    ) THEN 'expired'
    ELSE 'failed'
  END;

  UPDATE private.photo_upload_operations AS operation
  SET
    status = v_new_status,
    upload_lease_until = NULL,
    upload_lease_token = NULL,
    failure_code = CASE
      WHEN v_new_status = 'failed' THEN p_failure_code
      ELSE NULL
    END
  WHERE operation.operation_id = p_operation_id;

  IF v_operation.status = 'uploading' THEN
    v_cleanup_available_at :=
      v_operation.upload_lease_until + INTERVAL '5 minutes';
    INSERT INTO private.photo_storage_cleanup (
      operation_id,
      available_at
    )
    VALUES (p_operation_id, v_cleanup_available_at)
    ON CONFLICT DO NOTHING;
  ELSIF v_operation.status = 'confirmed' THEN
    v_cleanup_available_at :=
      v_operation.expires_at + INTERVAL '5 minutes';
    INSERT INTO private.photo_storage_cleanup (
      operation_id,
      available_at
    )
    VALUES (p_operation_id, v_cleanup_available_at)
    ON CONFLICT DO NOTHING;
  ELSIF v_storage_exists THEN
    INSERT INTO private.photo_storage_cleanup (
      operation_id,
      available_at
    )
    VALUES (
      p_operation_id,
      v_operation.expires_at + INTERVAL '5 minutes'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_new_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.fail_photo_upload(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_photo_upload(uuid, text)
  TO service_role;

CREATE FUNCTION public.finalize_own_photo_upload(
  p_operation_id uuid
)
RETURNS TABLE (
  photo_id uuid,
  display_order smallint,
  is_primary boolean,
  review_status text,
  operation_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_operation_user_id uuid;
  v_email_confirmed_at timestamptz;
  v_operation private.photo_upload_operations%ROWTYPE;
  v_photo public.photos%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_active_count integer;
  v_order smallint;
  v_output_bytes bigint;
BEGIN
  IF v_user_id IS NULL OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  SELECT operation.user_id
  INTO v_operation_user_id
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
    AND operation.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_found';
  END IF;

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
    AND operation.user_id = v_user_id;

  IF v_operation.status = 'completed' THEN
    SELECT photo.*
    INTO v_photo
    FROM public.photos AS photo
    WHERE photo.id = v_operation.photo_id
      AND photo.user_id = v_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'completed_photo_metadata_missing';
    END IF;

    RETURN QUERY
    SELECT
      v_photo.id,
      v_photo.display_order,
      v_photo.is_primary,
      v_photo.review_status,
      v_operation.status;
    RETURN;
  END IF;

  SELECT auth_user.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id
  FOR KEY SHARE;

  IF NOT FOUND OR v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'email_unconfirmed';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = v_user_id
    AND account.role = 'member'::public.user_role
    AND account.account_status = 'pending'::public.account_status
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible';
  END IF;

  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
    AND profile.profile_status IN (
      'draft'::public.profile_status,
      'changes_required'::public.profile_status
    )
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
    AND operation.user_id = v_user_id
  FOR UPDATE;

  v_now := pg_catalog.clock_timestamp();

  IF v_operation.status = 'completed' THEN
    SELECT photo.*
    INTO v_photo
    FROM public.photos AS photo
    WHERE photo.id = v_operation.photo_id
      AND photo.user_id = v_user_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'completed_photo_metadata_missing';
    END IF;

    RETURN QUERY
    SELECT
      v_photo.id,
      v_photo.display_order,
      v_photo.is_primary,
      v_photo.review_status,
      v_operation.status;
    RETURN;
  END IF;

  IF v_operation.status <> 'confirmed'
     OR v_operation.expires_at + INTERVAL '5 minutes' <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_not_confirmed_or_expired';
  END IF;

  v_output_bytes := private.photo_storage_object_size(
    v_operation.user_id,
    v_operation.photo_id,
    v_operation.storage_path
  );

  IF v_output_bytes IS NULL
     OR v_output_bytes <> v_operation.output_bytes THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_storage_object_invalid';
  END IF;

  SELECT pg_catalog.count(*)::integer
  INTO v_active_count
  FROM public.photos AS photo
  WHERE photo.user_id = v_user_id
    AND photo.removed_at IS NULL;

  IF v_active_count >= 5 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_limit_reached';
  END IF;

  SELECT candidate.position::smallint
  INTO v_order
  FROM pg_catalog.generate_series(1, 5) AS candidate(position)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.photos AS photo
    WHERE photo.user_id = v_user_id
      AND photo.removed_at IS NULL
      AND photo.display_order = candidate.position
  )
  ORDER BY candidate.position
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_display_order_unavailable';
  END IF;

  INSERT INTO public.photos (
    id,
    user_id,
    storage_path,
    is_primary,
    display_order,
    review_status
  )
  VALUES (
    v_operation.photo_id,
    v_user_id,
    v_operation.storage_path,
    v_active_count = 0,
    v_order,
    'pending'
  )
  RETURNING * INTO v_photo;

  UPDATE private.photo_upload_operations AS operation
  SET
    status = 'completed',
    completed_at = v_now,
    upload_lease_until = NULL,
    upload_lease_token = NULL
  WHERE operation.operation_id = p_operation_id;

  RETURN QUERY
  SELECT
    v_photo.id,
    v_photo.display_order,
    v_photo.is_primary,
    v_photo.review_status,
    'completed'::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_own_photo_upload(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.finalize_own_photo_upload(uuid)
  TO authenticated;

CREATE FUNCTION public.cancel_own_photo_upload(
  p_operation_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_operation private.photo_upload_operations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_found';
  END IF;

  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
  FOR UPDATE;

  SELECT operation.*
  INTO v_operation
  FROM private.photo_upload_operations AS operation
  WHERE operation.operation_id = p_operation_id
    AND operation.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_found';
  END IF;

  IF v_operation.status IN ('cancelled', 'failed', 'expired') THEN
    RETURN v_operation.status;
  END IF;

  IF v_operation.status = 'completed' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_already_finalized';
  END IF;

  IF v_operation.status = 'uploading' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_in_progress';
  END IF;

  UPDATE private.photo_upload_operations AS operation
  SET
    status = 'cancelled',
    upload_lease_until = NULL,
    upload_lease_token = NULL
  WHERE operation.operation_id = p_operation_id
  RETURNING * INTO v_operation;

  IF v_operation.storage_confirmed_at IS NOT NULL THEN
    INSERT INTO private.photo_storage_cleanup (
      operation_id,
      available_at
    )
    VALUES (
      p_operation_id,
      v_operation.expires_at + INTERVAL '5 minutes'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN 'cancelled';
END;
$function$;

REVOKE ALL ON FUNCTION public.cancel_own_photo_upload(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_own_photo_upload(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_own_photo(
  p_photo_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_photo public.photos%ROWTYPE;
  v_promote_photo_id uuid;
BEGIN
  IF v_user_id IS NULL OR p_photo_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  PERFORM 1
  FROM public.users AS account
  JOIN public.profiles AS profile
    ON profile.user_id = account.id
  WHERE account.id = v_user_id
    AND account.role = 'member'::public.user_role
    AND account.account_status = 'pending'::public.account_status
    AND profile.profile_status IN (
      'draft'::public.profile_status,
      'changes_required'::public.profile_status
    )
  FOR UPDATE OF account, profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  SELECT photo.*
  INTO v_photo
  FROM public.photos AS photo
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_not_found';
  END IF;

  IF v_photo.is_primary THEN
    SELECT photo.id
    INTO v_promote_photo_id
    FROM public.photos AS photo
    WHERE photo.user_id = v_user_id
      AND photo.id <> p_photo_id
      AND photo.removed_at IS NULL
    ORDER BY photo.display_order, photo.id
    LIMIT 1
    FOR UPDATE;
  END IF;

  UPDATE public.photos AS photo
  SET
    removed_at = pg_catalog.clock_timestamp(),
    is_primary = false
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id;

  IF v_promote_photo_id IS NOT NULL THEN
    UPDATE public.photos AS photo
    SET is_primary = true
    WHERE photo.id = v_promote_photo_id
      AND photo.user_id = v_user_id
      AND photo.removed_at IS NULL;
  END IF;

  INSERT INTO private.photo_storage_cleanup (photo_id)
  VALUES (p_photo_id)
  ON CONFLICT DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_own_photo(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.remove_own_photo(uuid)
  TO authenticated;

CREATE FUNCTION public.claim_photo_cleanup(
  p_limit integer
)
RETURNS TABLE (
  cleanup_id uuid,
  bucket_id text,
  storage_path text,
  lease_token uuid,
  lease_expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_limit IS NULL
     OR p_limit NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_cleanup_required';
  END IF;

  UPDATE private.photo_storage_cleanup AS cleanup
  SET
    status = 'needs_attention',
    lease_token = NULL,
    lease_expires_at = NULL
  WHERE cleanup.attempt_count >= 5
    AND (
      (
        cleanup.status IN ('pending', 'retry')
        AND cleanup.available_at <= pg_catalog.clock_timestamp()
      )
      OR (
        cleanup.status = 'leased'
        AND cleanup.lease_expires_at <= pg_catalog.clock_timestamp()
        AND cleanup.available_at <= pg_catalog.clock_timestamp()
      )
    );

  RETURN QUERY
  WITH candidates AS (
    SELECT cleanup.cleanup_id
    FROM private.photo_storage_cleanup AS cleanup
    WHERE cleanup.attempt_count < 5
      AND (
        (
          cleanup.status IN ('pending', 'retry')
          AND cleanup.available_at <= pg_catalog.clock_timestamp()
        )
        OR (
          cleanup.status = 'leased'
          AND cleanup.lease_expires_at <= pg_catalog.clock_timestamp()
          AND cleanup.available_at <= pg_catalog.clock_timestamp()
        )
      )
      AND (
        (
          cleanup.photo_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.photos AS photo
            WHERE photo.id = cleanup.photo_id
              AND photo.removed_at IS NOT NULL
          )
        )
        OR (
          cleanup.operation_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM private.photo_upload_operations AS operation
            WHERE operation.operation_id = cleanup.operation_id
              AND operation.status IN ('cancelled', 'failed', 'expired')
          )
        )
      )
    ORDER BY cleanup.available_at, cleanup.created_at
    FOR UPDATE SKIP LOCKED
    LIMIT p_limit
  ),
  claimed AS (
    UPDATE private.photo_storage_cleanup AS cleanup
    SET
      status = 'leased',
      attempt_count = cleanup.attempt_count + 1,
      lease_token = pg_catalog.gen_random_uuid(),
      lease_expires_at =
        pg_catalog.clock_timestamp() + INTERVAL '5 minutes',
      last_error_code = NULL
    FROM candidates
    WHERE cleanup.cleanup_id = candidates.cleanup_id
    RETURNING cleanup.*
  )
  SELECT
    claimed.cleanup_id,
    'profile-photos'::text,
    CASE
      WHEN claimed.photo_id IS NOT NULL THEN photo.storage_path
      ELSE operation.storage_path
    END,
    claimed.lease_token,
    claimed.lease_expires_at
  FROM claimed
  LEFT JOIN public.photos AS photo
    ON photo.id = claimed.photo_id
  LEFT JOIN private.photo_upload_operations AS operation
    ON operation.operation_id = claimed.operation_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_photo_cleanup(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_photo_cleanup(integer)
  TO service_role;

CREATE FUNCTION public.complete_photo_cleanup(
  p_cleanup_id uuid,
  p_lease_token uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_job private.photo_storage_cleanup%ROWTYPE;
  v_photo public.photos%ROWTYPE;
  v_operation private.photo_upload_operations%ROWTYPE;
  v_storage_path text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_cleanup_id IS NULL
     OR p_lease_token IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_cleanup_required';
  END IF;

  SELECT cleanup.*
  INTO v_job
  FROM private.photo_storage_cleanup AS cleanup
  WHERE cleanup.cleanup_id = p_cleanup_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_cleanup_job_not_found';
  END IF;

  IF v_job.status = 'complete' THEN
    RETURN;
  END IF;

  IF v_job.status <> 'leased'
     OR v_job.lease_token <> p_lease_token
     OR v_job.lease_expires_at <= pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_cleanup_lease_invalid';
  END IF;

  IF v_job.operation_id IS NOT NULL
     AND v_job.available_at > pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_cleanup_safety_window_active';
  END IF;

  IF v_job.photo_id IS NOT NULL THEN
    SELECT photo.*
    INTO v_photo
    FROM public.photos AS photo
    WHERE photo.id = v_job.photo_id
    FOR UPDATE;

    IF NOT FOUND OR v_photo.removed_at IS NULL THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_cleanup_target_invalid';
    END IF;

    v_storage_path := v_photo.storage_path;
  ELSE
    SELECT operation.*
    INTO v_operation
    FROM private.photo_upload_operations AS operation
    WHERE operation.operation_id = v_job.operation_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_operation.status NOT IN ('cancelled', 'failed', 'expired') THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_cleanup_target_invalid';
    END IF;

    v_storage_path := v_operation.storage_path;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'profile-photos'
      AND object.name = v_storage_path
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_storage_object_still_exists';
  END IF;

  IF v_job.photo_id IS NOT NULL THEN
    UPDATE public.photos AS photo
    SET storage_deleted_at = COALESCE(
      photo.storage_deleted_at,
      pg_catalog.clock_timestamp()
    )
    WHERE photo.id = v_job.photo_id;
  END IF;

  UPDATE private.photo_storage_cleanup AS cleanup
  SET
    status = 'complete',
    completed_at = pg_catalog.clock_timestamp(),
    lease_token = NULL,
    lease_expires_at = NULL,
    last_error_code = NULL
  WHERE cleanup.cleanup_id = p_cleanup_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_photo_cleanup(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_photo_cleanup(uuid, uuid)
  TO service_role;

CREATE FUNCTION public.fail_photo_cleanup(
  p_cleanup_id uuid,
  p_lease_token uuid,
  p_error_code text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_job private.photo_storage_cleanup%ROWTYPE;
  v_next_status text;
  v_backoff interval;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_cleanup_id IS NULL
     OR p_lease_token IS NULL
     OR p_error_code IS NULL
     OR p_error_code NOT IN (
       'storage_unavailable',
       'rate_limited',
       'timeout',
       'permission_denied',
       'unknown'
     ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_cleanup_required';
  END IF;

  SELECT cleanup.*
  INTO v_job
  FROM private.photo_storage_cleanup AS cleanup
  WHERE cleanup.cleanup_id = p_cleanup_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_job.status <> 'leased'
     OR v_job.lease_token <> p_lease_token
     OR v_job.lease_expires_at <= pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_cleanup_lease_invalid';
  END IF;

  v_next_status := CASE
    WHEN v_job.attempt_count >= 5 THEN 'needs_attention'
    ELSE 'retry'
  END;

  v_backoff := CASE v_job.attempt_count
    WHEN 1 THEN INTERVAL '30 seconds'
    WHEN 2 THEN INTERVAL '2 minutes'
    WHEN 3 THEN INTERVAL '10 minutes'
    ELSE INTERVAL '1 hour'
  END;

  UPDATE private.photo_storage_cleanup AS cleanup
  SET
    status = v_next_status,
    available_at = pg_catalog.clock_timestamp() + v_backoff,
    lease_token = NULL,
    lease_expires_at = NULL,
    last_error_code = p_error_code
  WHERE cleanup.cleanup_id = p_cleanup_id;

  RETURN v_next_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.fail_photo_cleanup(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_photo_cleanup(uuid, uuid, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.create_own_photo(smallint, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE UPDATE (storage_deleted_at)
  ON public.photos
  FROM service_role;

COMMIT;
