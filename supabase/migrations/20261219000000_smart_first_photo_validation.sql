BEGIN;

ALTER TABLE public.photos
  ADD COLUMN framing_status text NOT NULL DEFAULT 'not_assessed',
  ADD COLUMN manual_review_requested boolean NOT NULL DEFAULT false,
  ADD COLUMN framing_assessed_at timestamptz;

ALTER TABLE public.photos
  ADD CONSTRAINT photos_framing_status_valid
  CHECK (
    framing_status IN (
      'not_assessed',
      'likely_full_body',
      'likely_cropped',
      'uncertain',
      'no_person',
      'manual_review_required'
    )
  );

ALTER TABLE public.photos
  ADD CONSTRAINT photos_manual_framing_consistent
  CHECK (
    NOT manual_review_requested
    OR framing_status IN (
      'likely_cropped',
      'uncertain',
      'no_person',
      'manual_review_required'
    )
  );

CREATE FUNCTION public.set_own_photo_framing(
  p_photo_id uuid,
  p_framing_status text,
  p_manual_review_requested boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  IF p_photo_id IS NULL
     OR p_framing_status IS NULL
     OR p_manual_review_requested IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'invalid_framing_metadata';
  END IF;

  v_status := pg_catalog.btrim(p_framing_status);
  IF v_status NOT IN (
    'likely_full_body',
    'likely_cropped',
    'uncertain',
    'no_person'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'invalid_framing_metadata';
  END IF;

  UPDATE public.photos AS photo
  SET
    framing_status = CASE
      WHEN p_manual_review_requested THEN 'manual_review_required'
      ELSE v_status
    END,
    manual_review_requested = p_manual_review_requested,
    framing_assessed_at = pg_catalog.clock_timestamp()
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.users AS account
      WHERE account.id = v_user_id
        AND account.role = 'member'::public.user_role
        AND account.account_status = 'pending'::public.account_status
    )
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.user_id = v_user_id
        AND profile.profile_status IN (
          'draft'::public.profile_status,
          'changes_required'::public.profile_status
        )
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_framing_update_not_allowed';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_own_photo_framing(uuid, text, boolean)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_own_photo_framing(uuid, text, boolean)
  TO authenticated;

CREATE FUNCTION private.require_primary_photo_framing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_primary_framing_status text;
  v_manual_review_requested boolean;
BEGIN
  IF NEW.profile_status IS DISTINCT FROM 'under_review'::public.profile_status
     OR OLD.profile_status IS NOT DISTINCT FROM 'under_review'::public.profile_status
  THEN
    RETURN NEW;
  END IF;

  SELECT photo.framing_status, photo.manual_review_requested
  INTO v_primary_framing_status, v_manual_review_requested
  FROM public.photos AS photo
  WHERE photo.user_id = NEW.user_id
    AND photo.removed_at IS NULL
    AND photo.is_primary
  LIMIT 1;

  IF v_primary_framing_status IS DISTINCT FROM 'likely_full_body'
     AND v_manual_review_requested IS DISTINCT FROM true
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'primary_photo_full_body_review_required';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.require_primary_photo_framing()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER profiles_require_primary_photo_framing
BEFORE UPDATE OF profile_status
ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.require_primary_photo_framing();

COMMIT;
