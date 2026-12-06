BEGIN;

CREATE OR REPLACE FUNCTION public.set_own_primary_photo(p_photo_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_email_confirmed_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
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

  PERFORM 1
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

  UPDATE public.photos AS photo
  SET is_primary = false
  WHERE photo.user_id = v_user_id
    AND photo.removed_at IS NULL
    AND photo.is_primary;

  UPDATE public.photos AS photo
  SET is_primary = true
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_own_primary_photo(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_own_primary_photo(uuid)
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
  v_email_confirmed_at timestamptz;
  v_photo public.photos%ROWTYPE;
  v_promote_photo_id uuid;
BEGIN
  IF v_user_id IS NULL OR p_photo_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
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

COMMIT;
