BEGIN;

ALTER TABLE private.photo_upload_operations
  ADD COLUMN processing_lease_token uuid,
  ADD COLUMN processing_lease_until timestamptz;

UPDATE private.photo_upload_operations AS operation
SET
  expires_at = LEAST(
    operation.expires_at,
    operation.created_at + INTERVAL '60 minutes'
  ),
  upload_lease_until = CASE
    WHEN operation.upload_lease_until IS NULL THEN NULL
    ELSE LEAST(
      operation.upload_lease_until,
      operation.created_at + INTERVAL '60 minutes'
    )
  END;

ALTER TABLE private.photo_upload_operations
  ADD CONSTRAINT photo_upload_operations_hard_deadline_valid
    CHECK (
      expires_at <= created_at + INTERVAL '60 minutes'
      AND (
        upload_lease_until IS NULL
        OR upload_lease_until <= created_at + INTERVAL '60 minutes'
      )
    ),
  ADD CONSTRAINT photo_upload_operations_processing_lease_pair
    CHECK (
      (processing_lease_token IS NULL)
      = (processing_lease_until IS NULL)
    ),
  ADD CONSTRAINT photo_upload_operations_processing_lease_status
    CHECK (
      processing_lease_token IS NULL
      OR (
        status IN ('reserved', 'uploading')
        AND storage_confirmed_at IS NULL
        AND processing_lease_until
          <= created_at + INTERVAL '60 minutes'
      )
    );

CREATE FUNCTION private.clear_photo_processing_lease()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status NOT IN ('reserved', 'uploading')
     OR NEW.storage_confirmed_at IS NOT NULL THEN
    NEW.processing_lease_token := NULL;
    NEW.processing_lease_until := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.clear_photo_processing_lease()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER photo_upload_operations_clear_processing_lease
BEFORE UPDATE OF status, storage_confirmed_at
ON private.photo_upload_operations
FOR EACH ROW
EXECUTE FUNCTION private.clear_photo_processing_lease();

CREATE FUNCTION public.claim_photo_processing(
  p_operation_id uuid
)
RETURNS TABLE (
  processing_lease_token uuid,
  processing_lease_until timestamptz,
  prior_upload_lease_token uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_operation private.photo_upload_operations%ROWTYPE;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_hard_deadline timestamptz;
  v_processing_lease_until timestamptz;
  v_processing_token uuid;
  v_prior_upload_token uuid;
  v_storage_exists boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_processing_required';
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

  v_now := pg_catalog.clock_timestamp();
  v_hard_deadline :=
    v_operation.created_at + INTERVAL '60 minutes';
  -- Reserve the final ten minutes for upload grace and reconciliation.
  v_processing_lease_until := LEAST(
    v_hard_deadline - INTERVAL '10 minutes',
    v_now + INTERVAL '3 minutes'
  );

  IF v_now >= v_hard_deadline
     OR v_processing_lease_until <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  IF v_operation.status NOT IN ('reserved', 'uploading') THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_active';
  END IF;

  IF v_operation.expires_at + INTERVAL '5 minutes' <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  IF v_operation.processing_lease_until IS NOT NULL
     AND v_operation.processing_lease_until + INTERVAL '5 minutes' > v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_processing_already_claimed';
  END IF;

  IF v_operation.status = 'uploading' THEN
    IF v_operation.upload_lease_until + INTERVAL '5 minutes' > v_now THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_in_progress';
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

    v_prior_upload_token := v_operation.upload_lease_token;
  END IF;

  v_processing_token := pg_catalog.gen_random_uuid();

  UPDATE private.photo_upload_operations AS operation
  SET
    expires_at = LEAST(
      v_hard_deadline,
      GREATEST(operation.expires_at, v_now + INTERVAL '15 minutes')
    ),
    processing_lease_token = v_processing_token,
    processing_lease_until = v_processing_lease_until
  WHERE operation.operation_id = p_operation_id;

  RETURN QUERY
  SELECT
    v_processing_token,
    v_processing_lease_until,
    v_prior_upload_token;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_photo_processing(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_photo_processing(uuid)
  TO service_role;

REVOKE ALL ON FUNCTION public.begin_photo_upload(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION public.begin_photo_upload(uuid, uuid);

CREATE FUNCTION public.begin_photo_upload(
  p_operation_id uuid,
  p_processing_lease_token uuid,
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
  v_hard_deadline timestamptz;
  v_upload_lease_until timestamptz;
  v_storage_exists boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL
     OR p_processing_lease_token IS NULL THEN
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

  v_now := pg_catalog.clock_timestamp();
  v_hard_deadline :=
    v_operation.created_at + INTERVAL '60 minutes';

  -- Keep the five-minute upload grace and reconciliation window before expiry.
  IF v_now >= v_hard_deadline
     OR v_operation.expires_at <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  v_upload_lease_until := LEAST(
    v_hard_deadline - INTERVAL '10 minutes',
    v_now + INTERVAL '10 minutes'
  );

  IF v_upload_lease_until <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  IF v_operation.status = 'uploading'
     AND v_operation.upload_lease_until + INTERVAL '5 minutes' > v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_begin_already_claimed';
  END IF;

  IF v_operation.processing_lease_token
       IS DISTINCT FROM p_processing_lease_token
     OR v_operation.processing_lease_until IS NULL
     OR v_operation.processing_lease_until <= v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_processing_lease_invalid';
  END IF;

  IF v_operation.status = 'reserved' THEN
    IF p_upload_lease_token IS NOT NULL THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_lease_invalid';
    END IF;
  ELSIF v_operation.status = 'uploading' THEN
    IF v_operation.upload_lease_until + INTERVAL '5 minutes' > v_now THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_begin_already_claimed';
    END IF;

    IF p_upload_lease_token IS NULL
       OR v_operation.upload_lease_token
         IS DISTINCT FROM p_upload_lease_token THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_upload_lease_invalid';
    END IF;
  ELSE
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
    expires_at = LEAST(
      v_hard_deadline,
      GREATEST(operation.expires_at, v_now + INTERVAL '15 minutes')
    ),
    upload_lease_until = v_upload_lease_until,
    upload_lease_token = pg_catalog.gen_random_uuid(),
    processing_lease_token = NULL,
    processing_lease_until = NULL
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

REVOKE ALL ON FUNCTION public.begin_photo_upload(uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.begin_photo_upload(uuid, uuid, uuid)
  TO service_role;

CREATE FUNCTION public.reconcile_photo_upload(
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
  v_hard_deadline timestamptz;
  v_output_bytes bigint;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     OR p_operation_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_photo_reconciliation_required';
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
  v_hard_deadline :=
    v_operation.created_at + INTERVAL '60 minutes';

  IF v_now >= v_hard_deadline THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_expired';
  END IF;

  IF v_operation.status = 'confirmed' THEN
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

    IF v_operation.output_bytes <> v_output_bytes THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'photo_storage_object_changed';
    END IF;

    RETURN v_output_bytes;
  END IF;

  IF v_operation.status <> 'uploading' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_operation_not_active';
  END IF;

  IF v_operation.upload_lease_until > v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_in_progress';
  END IF;

  IF v_operation.upload_lease_until + INTERVAL '5 minutes' > v_now THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_upload_reconciliation_grace_active';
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

  UPDATE private.photo_upload_operations AS operation
  SET
    status = 'confirmed',
    expires_at = LEAST(
      v_hard_deadline,
      GREATEST(operation.expires_at, v_now + INTERVAL '15 minutes')
    ),
    upload_lease_until = NULL,
    upload_lease_token = NULL,
    storage_confirmed_at = v_now,
    output_bytes = v_output_bytes
  WHERE operation.operation_id = p_operation_id;

  RETURN v_output_bytes;
END;
$function$;

REVOKE ALL ON FUNCTION public.reconcile_photo_upload(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_photo_upload(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_own_photo_upload(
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
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
        OR (
          operation.status = 'uploading'
          AND operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
        OR (
          operation.status = 'confirmed'
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
      )
      AND (
        operation.processing_lease_until IS NULL
        OR operation.processing_lease_until + INTERVAL '5 minutes' <= v_now
      )
      AND NOT (
        -- Preserve valid objects for reconciliation until the hard deadline.
        operation.status = 'uploading'
        AND operation.created_at + INTERVAL '60 minutes' > v_now
        AND private.photo_storage_object_size(
          operation.user_id,
          operation.photo_id,
          operation.storage_path
        ) IS NOT NULL
      )
    FOR UPDATE
  LOOP
    UPDATE private.photo_upload_operations AS operation
    SET
      status = 'expired',
      upload_lease_until = NULL,
      upload_lease_token = NULL,
      processing_lease_until = NULL,
      processing_lease_token = NULL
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
    v_user_id::text || '/' || v_photo_id::text || '.webp',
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

CREATE OR REPLACE FUNCTION public.discover_expired_photo_uploads(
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
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
        OR (
          operation.status = 'uploading'
          AND operation.upload_lease_until + INTERVAL '5 minutes' <= v_now
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
        OR (
          operation.status = 'confirmed'
          AND (
            operation.expires_at + INTERVAL '5 minutes' <= v_now
            OR operation.created_at + INTERVAL '60 minutes' <= v_now
          )
        )
      )
      AND (
        operation.processing_lease_until IS NULL
        OR operation.processing_lease_until + INTERVAL '5 minutes' <= v_now
      )
      AND NOT (
        operation.status = 'uploading'
        AND operation.created_at + INTERVAL '60 minutes' > v_now
        AND private.photo_storage_object_size(
          operation.user_id,
          operation.photo_id,
          operation.storage_path
        ) IS NOT NULL
      )
    ORDER BY operation.created_at, operation.operation_id
    FOR UPDATE SKIP LOCKED
    LIMIT p_limit
  LOOP
    UPDATE private.photo_upload_operations AS operation
    SET
      status = 'expired',
      upload_lease_until = NULL,
      upload_lease_token = NULL,
      processing_lease_until = NULL,
      processing_lease_token = NULL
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
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.discover_expired_photo_uploads(integer)
  TO service_role;

COMMIT;
