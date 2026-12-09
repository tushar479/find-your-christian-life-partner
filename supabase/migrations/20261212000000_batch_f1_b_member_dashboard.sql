BEGIN;

CREATE FUNCTION public.get_own_membership_summary()
RETURNS TABLE (
  membership_status text,
  starts_at timestamptz,
  expires_at timestamptz,
  days_remaining integer,
  term_months smallint,
  renewal_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_starts_at timestamptz;
  v_expires_at timestamptz;
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_is_active boolean;
BEGIN
  IF v_user_id IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM public.users AS account
       WHERE account.id = v_user_id
         AND account.role = 'member'::public.user_role
         AND account.deleted_at IS NULL
     )
  THEN
    RETURN;
  END IF;

  SELECT membership.starts_at, membership.expires_at
  INTO v_starts_at, v_expires_at
  FROM private.memberships AS membership
  WHERE membership.user_id = v_user_id
  ORDER BY
    CASE
      WHEN membership.starts_at <= v_now
       AND membership.expires_at > v_now THEN 0
      WHEN membership.starts_at > v_now THEN 1
      ELSE 2
    END,
    membership.starts_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY
    SELECT
      'not_started'::text,
      NULL::timestamptz,
      NULL::timestamptz,
      NULL::integer,
      12::smallint,
      'manual'::text;
    RETURN;
  END IF;

  v_is_active := private.is_active_paid_member(v_user_id);

  RETURN QUERY
  SELECT
    CASE
      WHEN v_is_active
       AND v_starts_at <= v_now
       AND v_expires_at > v_now THEN 'active'
      WHEN v_expires_at <= v_now THEN 'expired'
      WHEN v_starts_at > v_now THEN 'scheduled'
      ELSE 'inactive'
    END::text,
    v_starts_at,
    v_expires_at,
    CASE
      WHEN v_is_active AND v_expires_at > v_now THEN
        GREATEST(
          0,
          pg_catalog.ceil(
            pg_catalog.date_part('epoch', v_expires_at - v_now) / 86400
          )::integer
        )
      ELSE NULL::integer
    END,
    12::smallint,
    'manual'::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_own_membership_summary()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_own_membership_summary()
  TO authenticated;

CREATE FUNCTION public.update_own_partner_preferences(
  p_minimum_age smallint,
  p_maximum_age smallint,
  p_preferred_country_codes text[],
  p_preferred_states_provinces text[],
  p_preferred_denomination_codes text[],
  p_baptized_partner_requirement text,
  p_preferred_marital_statuses text[],
  p_preferred_education_levels text[],
  p_preferred_language_codes text[],
  p_relocation_expectation text,
  p_faith_expectations text,
  p_other_preferences text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_country_codes text[] :=
    COALESCE(p_preferred_country_codes, ARRAY[]::text[]);
  v_states text[] :=
    COALESCE(p_preferred_states_provinces, ARRAY[]::text[]);
  v_denominations text[] :=
    COALESCE(p_preferred_denomination_codes, ARRAY[]::text[]);
  v_marital_statuses text[] :=
    CASE
      WHEN COALESCE(
        pg_catalog.cardinality(p_preferred_marital_statuses),
        0
      ) = 0 THEN NULL
      ELSE p_preferred_marital_statuses
    END;
  v_education_levels text[] :=
    COALESCE(p_preferred_education_levels, ARRAY[]::text[]);
  v_language_codes text[] :=
    COALESCE(p_preferred_language_codes, ARRAY[]::text[]);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'partner_preferences_update_forbidden';
  END IF;

  SELECT account.account_status
  INTO v_account_status
  FROM public.users AS account
  WHERE account.id = v_user_id
    AND account.role = 'member'::public.user_role
    AND account.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'partner_preferences_update_forbidden';
  END IF;

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR NOT (
       (
         v_account_status = 'pending'::public.account_status
         AND v_profile_status IN (
           'draft'::public.profile_status,
           'changes_required'::public.profile_status
         )
       )
       OR (
         v_account_status = 'active'::public.account_status
         AND v_profile_status = 'approved'::public.profile_status
         AND private.is_active_paid_member(v_user_id)
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'partner_preferences_update_forbidden';
  END IF;

  IF (p_minimum_age IS NOT NULL AND p_minimum_age NOT BETWEEN 18 AND 100)
     OR (p_maximum_age IS NOT NULL AND p_maximum_age NOT BETWEEN 18 AND 100)
     OR (
       p_minimum_age IS NOT NULL
       AND p_maximum_age IS NOT NULL
       AND p_minimum_age > p_maximum_age
     )
     OR pg_catalog.cardinality(v_country_codes) > 50
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(v_country_codes) AS country_code(value)
       WHERE country_code.value IS NULL
          OR country_code.value !~ '^[A-Z]{2}$'
          OR NOT EXISTS (
            SELECT 1
            FROM private.iso_3166_1_alpha2 AS country
            WHERE country.country_code = country_code.value
          )
     )
     OR pg_catalog.cardinality(v_states) > 50
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(v_states) AS state(value)
       WHERE state.value IS NULL
          OR state.value = ''
          OR state.value <> pg_catalog.btrim(state.value)
          OR pg_catalog.char_length(state.value) > 100
          OR state.value ~ '[[:cntrl:]]'
     )
     OR COALESCE(
       (
         SELECT pg_catalog.sum(pg_catalog.char_length(state.value))
           + GREATEST(pg_catalog.count(*) - 1, 0)
         FROM pg_catalog.unnest(v_states) AS state(value)
       ),
       0
     ) > 5000
     OR pg_catalog.cardinality(v_denominations) > 50
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(v_denominations) AS denomination(value)
       WHERE denomination.value IS NULL
          OR NOT (denomination.value = ANY (ARRAY[
            'catholic',
            'pentecostal',
            'baptist',
            'cni',
            'csi',
            'methodist',
            'presbyterian',
            'brethren',
            'evangelical',
            'assemblies_of_god',
            'non_denominational',
            'other'
          ]::text[]))
     )
     OR (
       v_marital_statuses IS NOT NULL
       AND (
         pg_catalog.cardinality(v_marital_statuses) > 4
         OR EXISTS (
           SELECT 1
           FROM pg_catalog.unnest(v_marital_statuses) AS marital(value)
           WHERE marital.value IS NULL
              OR NOT (marital.value = ANY (ARRAY[
                'never_married',
                'divorced',
                'widowed',
                'annulled'
              ]::text[]))
         )
       )
     )
     OR pg_catalog.cardinality(v_education_levels) > 50
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(v_education_levels) AS education(value)
       WHERE education.value IS NULL
          OR NOT (education.value = ANY (ARRAY[
            'high_school',
            'diploma',
            'bachelors_degree',
            'masters_degree',
            'doctorate_phd',
            'professional_qualification',
            'trade_technical_qualification',
            'other'
          ]::text[]))
     )
     OR pg_catalog.cardinality(v_language_codes) > 50
     OR EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(v_language_codes) AS language(value)
       WHERE language.value IS NULL
          OR NOT (language.value = ANY (ARRAY[
            'english',
            'punjabi',
            'hindi',
            'urdu',
            'tamil',
            'telugu',
            'malayalam',
            'kannada',
            'gujarati',
            'marathi',
            'bengali',
            'other'
          ]::text[]))
     )
     OR (
       p_baptized_partner_requirement IS NOT NULL
       AND p_baptized_partner_requirement NOT IN (
         'required',
         'preferred',
         'not_required'
       )
     )
     OR (
       p_relocation_expectation IS NOT NULL
       AND p_relocation_expectation NOT IN ('yes', 'maybe', 'no')
     )
     OR (
       p_faith_expectations IS NOT NULL
       AND (
         p_faith_expectations <> pg_catalog.btrim(p_faith_expectations)
         OR p_faith_expectations !~ '[^[:space:]]'
         OR pg_catalog.char_length(p_faith_expectations) > 1500
       )
     )
     OR (
       p_other_preferences IS NOT NULL
       AND (
         p_other_preferences <> pg_catalog.btrim(p_other_preferences)
         OR p_other_preferences !~ '[^[:space:]]'
         OR pg_catalog.char_length(p_other_preferences) > 1500
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'partner_preferences_invalid';
  END IF;

  INSERT INTO public.partner_preferences (
    user_id,
    minimum_age,
    maximum_age,
    preferred_country_codes,
    preferred_states_provinces,
    preferred_denomination_codes,
    baptized_partner_requirement,
    preferred_marital_statuses,
    preferred_education_levels,
    preferred_language_codes,
    relocation_expectation,
    faith_expectations,
    other_preferences
  )
  VALUES (
    v_user_id,
    p_minimum_age,
    p_maximum_age,
    v_country_codes,
    v_states,
    v_denominations,
    p_baptized_partner_requirement,
    v_marital_statuses,
    v_education_levels,
    v_language_codes,
    p_relocation_expectation,
    p_faith_expectations,
    p_other_preferences
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    minimum_age = EXCLUDED.minimum_age,
    maximum_age = EXCLUDED.maximum_age,
    preferred_country_codes = EXCLUDED.preferred_country_codes,
    preferred_states_provinces = EXCLUDED.preferred_states_provinces,
    preferred_denomination_codes = EXCLUDED.preferred_denomination_codes,
    baptized_partner_requirement = EXCLUDED.baptized_partner_requirement,
    preferred_marital_statuses = EXCLUDED.preferred_marital_statuses,
    preferred_education_levels = EXCLUDED.preferred_education_levels,
    preferred_language_codes = EXCLUDED.preferred_language_codes,
    relocation_expectation = EXCLUDED.relocation_expectation,
    faith_expectations = EXCLUDED.faith_expectations,
    other_preferences = EXCLUDED.other_preferences;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_own_partner_preferences(
  smallint,
  smallint,
  text[],
  text[],
  text[],
  text,
  text[],
  text[],
  text[],
  text,
  text,
  text
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.update_own_partner_preferences(
  smallint,
  smallint,
  text[],
  text[],
  text[],
  text,
  text[],
  text[],
  text[],
  text,
  text,
  text
) TO authenticated;

CREATE FUNCTION public.search_discoverable_members(
  p_search_mode text,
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

  IF p_search_mode IS NULL
     OR p_search_mode NOT IN ('explore', 'recommended')
     OR p_page IS NULL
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
      p_search_mode = 'explore'
      OR preferences.minimum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) >= preferences.minimum_age
    )
    AND (
      p_search_mode = 'explore'
      OR preferences.maximum_age IS NULL
      OR pg_catalog.date_part(
        'year',
        pg_catalog.age(v_today, profile.date_of_birth)
      ) <= preferences.maximum_age
    )
    AND (
      p_search_mode = 'explore'
      OR COALESCE(
        pg_catalog.cardinality(preferences.preferred_country_codes),
        0
      ) = 0
      OR profile.country_code = ANY (preferences.preferred_country_codes)
    )
    AND (
      p_search_mode = 'explore'
      OR COALESCE(
        pg_catalog.cardinality(preferences.preferred_states_provinces),
        0
      ) = 0
      OR profile.state_province = ANY (
        preferences.preferred_states_provinces
      )
    )
    AND (
      p_search_mode = 'explore'
      OR preferences.preferred_marital_statuses IS NULL
      OR profile.marital_status = ANY (
        preferences.preferred_marital_statuses
      )
    )
    AND (
      p_search_mode = 'explore'
      OR COALESCE(
        pg_catalog.cardinality(preferences.preferred_education_levels),
        0
      ) = 0
      OR profile.education_level = ANY (
        preferences.preferred_education_levels
      )
    )
    AND (
      p_search_mode = 'explore'
      OR COALESCE(
        pg_catalog.cardinality(preferences.preferred_denomination_codes),
        0
      ) = 0
      OR profile.denomination_code = ANY (
        preferences.preferred_denomination_codes
      )
    )
    AND (
      p_search_mode = 'explore'
      OR COALESCE(
        pg_catalog.cardinality(preferences.preferred_language_codes),
        0
      ) = 0
      OR profile.languages && preferences.preferred_language_codes
    )
    AND (
      p_search_mode = 'explore'
      OR preferences.baptized_partner_requirement IS DISTINCT FROM 'required'
      OR profile.baptized IS TRUE
    )
  ORDER BY profile.discovery_id
  LIMIT p_page_size
  OFFSET ((p_page - 1) * p_page_size);
END;
$function$;

REVOKE ALL ON FUNCTION public.search_discoverable_members(
  text,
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
  text,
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

REVOKE EXECUTE ON FUNCTION public.search_discoverable_members(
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
) FROM authenticated;

COMMENT ON FUNCTION public.get_own_membership_summary() IS
  'Returns only the authenticated member''s membership period, status, remaining days, fixed term, and manual renewal status.';

COMMENT ON FUNCTION public.update_own_partner_preferences(
  smallint,
  smallint,
  text[],
  text[],
  text[],
  text,
  text[],
  text[],
  text[],
  text,
  text,
  text
) IS
  'Updates only the authenticated member''s validated preferences while pending in draft/changes-required or active, approved, and paid.';

COMMENT ON FUNCTION public.search_discoverable_members(
  text,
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
  'Returns bounded, allowlisted discoverable profiles; explore applies explicit filters only, while recommended also applies saved partner preferences.';

COMMIT;
