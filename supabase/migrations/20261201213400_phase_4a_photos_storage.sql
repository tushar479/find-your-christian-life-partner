BEGIN;

CREATE TABLE public.photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  storage_path text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  display_order smallint NOT NULL,
  review_status text NOT NULL DEFAULT 'pending',
  reviewed_at timestamptz,
  reviewed_by uuid
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  rejection_reason_to_member text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  removed_at timestamptz,
  storage_deleted_at timestamptz,
  CONSTRAINT photos_storage_path_matches_id
    CHECK (
      storage_path = user_id::text || '/' || id::text || '.webp'
    ),
  CONSTRAINT photos_display_order_valid
    CHECK (display_order BETWEEN 1 AND 5),
  CONSTRAINT photos_review_status_valid
    CHECK (review_status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT photos_review_metadata_consistent
    CHECK (
      (
        review_status = 'pending'
        AND reviewed_at IS NULL
        AND reviewed_by IS NULL
      )
      OR (
        review_status IN ('approved', 'rejected')
        AND reviewed_at IS NOT NULL
        AND reviewed_by IS NOT NULL
      )
    ),
  CONSTRAINT photos_rejection_reason_valid
    CHECK (
      rejection_reason_to_member IS NULL
      OR (
        rejection_reason_to_member = pg_catalog.btrim(rejection_reason_to_member)
        AND rejection_reason_to_member <> ''
        AND pg_catalog.char_length(rejection_reason_to_member) <= 2000
      )
    ),
  CONSTRAINT photos_review_reason_consistent
    CHECK (
      (review_status = 'rejected')
      OR rejection_reason_to_member IS NULL
    ),
  CONSTRAINT photos_storage_deleted_only_after_removal
    CHECK (storage_deleted_at IS NULL OR removed_at IS NOT NULL)
);

CREATE UNIQUE INDEX photos_one_active_primary_per_user
  ON public.photos (user_id)
  WHERE is_primary AND removed_at IS NULL;

CREATE UNIQUE INDEX photos_unique_active_display_order
  ON public.photos (user_id, display_order)
  WHERE removed_at IS NULL;

CREATE INDEX photos_active_owner_review_order_idx
  ON public.photos (user_id, review_status, display_order)
  WHERE removed_at IS NULL;

CREATE FUNCTION private.enforce_photo_limits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_active_count integer;
BEGIN
  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = NEW.user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '23503',
      MESSAGE = 'photo_profile_required';
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.removed_at IS NOT NULL
     AND NEW.removed_at IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'removed_photo_cannot_be_restored';
  END IF;

  IF NEW.removed_at IS NULL THEN
    SELECT pg_catalog.count(*)::integer
    INTO v_active_count
    FROM public.photos AS photo
    WHERE photo.user_id = NEW.user_id
      AND photo.removed_at IS NULL
      AND photo.id <> NEW.id;

    IF v_active_count >= 5 THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'maximum_active_photos_reached';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.enforce_photo_limits()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER photos_enforce_limits
BEFORE INSERT OR UPDATE OF user_id, is_primary, display_order, removed_at
ON public.photos
FOR EACH ROW
EXECUTE FUNCTION private.enforce_photo_limits();

CREATE TRIGGER photos_set_updated_at
BEFORE UPDATE ON public.photos
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.photos
  FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.photos TO authenticated;
GRANT SELECT ON TABLE public.photos TO service_role;
GRANT UPDATE (storage_deleted_at)
  ON TABLE public.photos
  TO service_role;
CREATE POLICY photos_select_own
ON public.photos
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY photos_update_own_editable_profile
ON public.photos
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND removed_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'
      AND profile.profile_status IN ('draft', 'changes_required')
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'
      AND profile.profile_status IN ('draft', 'changes_required')
  )
);

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'profile-photos',
  'profile-photos',
  false,
  1310720,
  ARRAY['image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY profile_photos_owner_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY profile_photos_restrict_select
ON storage.objects
AS RESTRICTIVE
FOR SELECT
TO anon, authenticated
USING (
  bucket_id <> 'profile-photos'
  OR (
    auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
);

CREATE POLICY profile_photos_restrict_insert
ON storage.objects
AS RESTRICTIVE
FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id <> 'profile-photos');

CREATE POLICY profile_photos_restrict_update
ON storage.objects
AS RESTRICTIVE
FOR UPDATE
TO anon, authenticated
USING (bucket_id <> 'profile-photos')
WITH CHECK (bucket_id <> 'profile-photos');

CREATE POLICY profile_photos_restrict_delete
ON storage.objects
AS RESTRICTIVE
FOR DELETE
TO anon, authenticated
USING (bucket_id <> 'profile-photos');

COMMENT ON TABLE public.photos IS
  'Photo metadata only. Phase 4C must select a trusted image-processing runtime before member uploads to final processed objects are enabled.';
COMMENT ON COLUMN public.photos.storage_path IS
  'Private profile-photos object path: {user_id}/{photo_id}.webp. Store processed WebP output only.';
COMMENT ON COLUMN public.photos.storage_deleted_at IS
  'Set only after the private Storage object has been successfully deleted.';

COMMIT;
