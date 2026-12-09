BEGIN;

-- Recovery: revoke authenticated EXECUTE on search_discoverable_members and
-- get_discoverable_member_profile, and service_role EXECUTE on
-- resolve_discoverable_photo_storage_path to disable discovery safely.
-- Retain discovery_id values after exposure to avoid invalidating profile links.
ALTER TABLE public.profiles
  ADD COLUMN discovery_id uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX profiles_discovery_id_unique
  ON public.profiles (discovery_id);

CREATE INDEX profiles_approved_discovery_page_idx
  ON public.profiles (discovery_id)
  WHERE profile_status = 'approved'::public.profile_status;

CREATE INDEX profiles_approved_discovery_location_idx
  ON public.profiles (
    country_code,
    state_province,
    city,
    discovery_id
  )
  WHERE profile_status = 'approved'::public.profile_status;

CREATE FUNCTION private.member_discovery_authorized(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.users AS account
      JOIN public.profiles AS profile
        ON profile.user_id = account.id
      WHERE account.id = p_user_id
        AND account.role = 'member'::public.user_role
        AND account.account_status = 'active'::public.account_status
        AND account.deleted_at IS NULL
        AND profile.profile_status = 'approved'::public.profile_status
        AND private.is_active_paid_member(account.id)
    );
$function$;

CREATE FUNCTION private.member_has_current_visibility_consent(
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM private.consent_active_acceptances AS active
      JOIN public.consent_records AS record
        ON record.id = active.consent_record_id
       AND record.user_id = active.user_id
       AND record.document_id = active.document_id
      JOIN public.consent_documents AS document
        ON document.id = active.document_id
      WHERE active.user_id = p_user_id
        AND document.consent_type = 'approved_profile_visibility'
        AND document.is_current
        AND document.effective_at <= pg_catalog.statement_timestamp()
        AND record.accepted_at >= document.effective_at
        AND NOT EXISTS (
          SELECT 1
          FROM public.consent_withdrawals AS withdrawal
          WHERE withdrawal.consent_record_id = record.id
            AND withdrawal.user_id = p_user_id
        )
    );
$function$;

CREATE FUNCTION private.member_discovery_target_eligible(
  p_target_user_id uuid,
  p_requester_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_target_user_id IS NOT NULL
    AND p_requester_user_id IS NOT NULL
    AND p_target_user_id <> p_requester_user_id
    AND private.member_discovery_authorized(p_target_user_id)
    AND private.member_has_current_visibility_consent(p_target_user_id);
$function$;

REVOKE ALL ON FUNCTION private.member_discovery_authorized(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.member_has_current_visibility_consent(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.member_discovery_target_eligible(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.search_discoverable_members(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_minimum_age smallint DEFAULT NULL,
  p_maximum_age smallint DEFAULT NULL,
  p_country_code text DEFAULT NULL,
  p_state_province text DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_education_level text DEFAULT NULL,
  p_denomination_code text DEFAULT NULL,
  p_baptized boolean DEFAULT NULL
)
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  age smallint,
  gender public.member_gender,
  country_code text,
  state_province text,
  city text,
  education_level text,
  occupation_category text,
  denomination_code text,
  baptized boolean,
  primary_photo_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_requester_id uuid := auth.uid();
  v_today date :=
    (pg_catalog.statement_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
  IF v_requester_id IS NULL
     OR NOT private.member_discovery_authorized(v_requester_id)
  THEN
    RETURN;
  END IF;

  IF p_page IS NULL
     OR p_page NOT BETWEEN 1 AND 50
     OR p_page_size IS NULL
     OR p_page_size NOT BETWEEN 1 AND 20
     OR (
       p_minimum_age IS NOT NULL
       AND p_minimum_age NOT BETWEEN 18 AND 100
     )
     OR (
       p_maximum_age IS NOT NULL
       AND p_maximum_age NOT BETWEEN 18 AND 100
     )
     OR (
       p_minimum_age IS NOT NULL
       AND p_maximum_age IS NOT NULL
       AND p_minimum_age > p_maximum_age
     )
     OR (
       p_state_province IS NOT NULL
       AND (
         p_state_province <> pg_catalog.btrim(p_state_province)
         OR pg_catalog.char_length(p_state_province) > 100
         OR p_state_province = ''
       )
     )
     OR (
       p_city IS NOT NULL
       AND (
         p_city <> pg_catalog.btrim(p_city)
         OR pg_catalog.char_length(p_city) > 100
         OR p_city = ''
       )
     )
     OR (
       p_education_level IS NOT NULL
       AND (
         p_education_level <> pg_catalog.btrim(p_education_level)
         OR pg_catalog.char_length(p_education_level) > 80
         OR p_education_level = ''
       )
     )
     OR (
       p_denomination_code IS NOT NULL
       AND p_denomination_code !~ '^[a-z][a-z0-9_]{0,39}$'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'discovery_filter_invalid';
  END IF;

  IF p_country_code IS NOT NULL
     AND (
       p_country_code !~ '^[A-Z]{2}$'
       OR NOT EXISTS (
         SELECT 1
         FROM private.iso_3166_1_alpha2 AS country
         WHERE country.country_code = p_country_code
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'discovery_filter_invalid';
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    pg_catalog.date_part(
      'year',
      pg_catalog.age(v_today, profile.date_of_birth)
    )::smallint,
    profile.gender,
    profile.country_code,
    profile.state_province,
    profile.city,
    profile.education_level,
    profile.occupation_category,
    profile.denomination_code,
    profile.baptized,
    primary_photo.id
  FROM public.profiles AS profile
  LEFT JOIN public.partner_preferences AS preferences
    ON preferences.user_id = v_requester_id
  LEFT JOIN LATERAL (
    SELECT photo.id
    FROM public.photos AS photo
    WHERE photo.user_id = profile.user_id
      AND photo.review_status = 'approved'
      AND photo.removed_at IS NULL
      AND photo.storage_deleted_at IS NULL
    ORDER BY photo.is_primary DESC, photo.display_order, photo.id
    LIMIT 1
  ) AS primary_photo
    ON true
  WHERE private.member_discovery_target_eligible(
    profile.user_id,
    v_requester_id
  )
    AND (
      p_minimum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) >= p_minimum_age
    )
    AND (
      p_maximum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) <= p_maximum_age
    )
    AND (p_country_code IS NULL OR profile.country_code = p_country_code)
    AND (
      p_state_province IS NULL
      OR profile.state_province = p_state_province
    )
    AND (p_city IS NULL OR profile.city = p_city)
    AND (
      p_education_level IS NULL
      OR profile.education_level = p_education_level
    )
    AND (
      p_denomination_code IS NULL
      OR profile.denomination_code = p_denomination_code
    )
    AND (p_baptized IS NULL OR profile.baptized = p_baptized)
    AND (
      preferences.minimum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) >= preferences.minimum_age
    )
    AND (
      preferences.maximum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) <= preferences.maximum_age
    )
    AND (
      COALESCE(
        pg_catalog.cardinality(preferences.preferred_country_codes),
        0
      ) = 0
      OR profile.country_code = ANY (preferences.preferred_country_codes)
    )
    AND (
      COALESCE(
        pg_catalog.cardinality(preferences.preferred_states_provinces),
        0
      ) = 0
      OR profile.state_province = ANY (
        preferences.preferred_states_provinces
      )
    )
    AND (
      preferences.preferred_marital_statuses IS NULL
      OR profile.marital_status = ANY (
        preferences.preferred_marital_statuses
      )
    )
    AND (
      COALESCE(
        pg_catalog.cardinality(preferences.preferred_education_levels),
        0
      ) = 0
      OR profile.education_level = ANY (
        preferences.preferred_education_levels
      )
    )
    AND (
      COALESCE(
        pg_catalog.cardinality(preferences.preferred_denomination_codes),
        0
      ) = 0
      OR profile.denomination_code = ANY (
        preferences.preferred_denomination_codes
      )
    )
    AND (
      COALESCE(
        pg_catalog.cardinality(preferences.preferred_language_codes),
        0
      ) = 0
      OR profile.languages && preferences.preferred_language_codes
    )
    AND (
      preferences.baptized_partner_requirement IS DISTINCT FROM 'required'
      OR profile.baptized IS TRUE
    )
  ORDER BY profile.discovery_id
  LIMIT p_page_size
  OFFSET ((p_page - 1) * p_page_size);
END;
$function$;

REVOKE ALL ON FUNCTION public.search_discoverable_members(
  integer,
  integer,
  smallint,
  smallint,
  text,
  text,
  text,
  text,
  text,
  boolean
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.search_discoverable_members(
  integer,
  integer,
  smallint,
  smallint,
  text,
  text,
  text,
  text,
  text,
  boolean
) TO authenticated;

CREATE FUNCTION public.get_discoverable_member_profile(p_profile_id uuid)
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  age smallint,
  gender public.member_gender,
  height_cm smallint,
  marital_status text,
  country_code text,
  state_province text,
  city text,
  denomination_code text,
  baptized boolean,
  faith_importance text,
  education_level text,
  field_of_study text,
  occupation_category text,
  occupation_title text,
  mother_tongue_code text,
  languages text[],
  willing_to_relocate text,
  approved_photo_ids uuid[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_requester_id uuid := auth.uid();
  v_today date :=
    (pg_catalog.statement_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
  IF v_requester_id IS NULL
     OR NOT private.member_discovery_authorized(v_requester_id)
     OR p_profile_id IS NULL
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    pg_catalog.date_part(
      'year',
      pg_catalog.age(v_today, profile.date_of_birth)
    )::smallint,
    profile.gender,
    profile.height_cm,
    profile.marital_status,
    profile.country_code,
    profile.state_province,
    profile.city,
    profile.denomination_code,
    profile.baptized,
    profile.faith_importance,
    profile.education_level,
    profile.field_of_study,
    profile.occupation_category,
    profile.occupation_title,
    profile.mother_tongue_code,
    profile.languages,
    profile.willing_to_relocate,
    COALESCE(
      approved_photos.photo_ids,
      ARRAY[]::uuid[]
    )
  FROM public.profiles AS profile
  LEFT JOIN LATERAL (
    SELECT pg_catalog.array_agg(
      photo.id
      ORDER BY photo.is_primary DESC, photo.display_order, photo.id
    ) AS photo_ids
    FROM public.photos AS photo
    WHERE photo.user_id = profile.user_id
      AND photo.review_status = 'approved'
      AND photo.removed_at IS NULL
      AND photo.storage_deleted_at IS NULL
  ) AS approved_photos
    ON true
  WHERE profile.discovery_id = p_profile_id
    AND private.member_discovery_target_eligible(
      profile.user_id,
      v_requester_id
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_discoverable_member_profile(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_discoverable_member_profile(uuid)
  TO authenticated;

CREATE FUNCTION public.resolve_discoverable_photo_storage_path(
  p_requester_user_id uuid,
  p_profile_id uuid,
  p_photo_id uuid
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT photo.storage_path
  FROM public.profiles AS profile
  JOIN public.photos AS photo
    ON photo.user_id = profile.user_id
  WHERE profile.discovery_id = p_profile_id
    AND photo.id = p_photo_id
    AND photo.review_status = 'approved'
    AND photo.removed_at IS NULL
    AND photo.storage_deleted_at IS NULL
    AND private.member_discovery_authorized(p_requester_user_id)
    AND private.member_discovery_target_eligible(
      profile.user_id,
      p_requester_user_id
    )
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.resolve_discoverable_photo_storage_path(
  uuid,
  uuid,
  uuid
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_discoverable_photo_storage_path(
  uuid,
  uuid,
  uuid
) TO service_role;

COMMENT ON COLUMN public.profiles.discovery_id IS
  'Stable public profile identifier; distinct from the Supabase Auth user ID.';

COMMENT ON FUNCTION public.search_discoverable_members(
  integer,
  integer,
  smallint,
  smallint,
  text,
  text,
  text,
  text,
  text,
  boolean
) IS
  'Returns a bounded, allowlisted discovery projection for authorized paid members and applies only explicit search and partner-preference filters.';

COMMENT ON FUNCTION public.get_discoverable_member_profile(uuid) IS
  'Returns an allowlisted profile projection only when requester and target discovery eligibility checks pass.';

COMMENT ON FUNCTION public.resolve_discoverable_photo_storage_path(
  uuid,
  uuid,
  uuid
) IS
  'Service-role-only resolver for an eligible approved photo; callers must keep the returned private Storage path server-side.';

COMMIT;
