-- Phase A member database foundation.
--
-- These newer approved decisions take precedence over older design drafts:
-- * public.users.id equals auth.users.id.
-- * private_contacts is separate from profiles.
-- * account_status includes deletion_requested.
-- * profile_status includes payment_pending, not verification_pending.
-- * gender is male/female.
-- * exact church name remains private before matching.
-- * email is not duplicated from Supabase Auth.
-- * postal code is omitted.
--
-- This migration intentionally creates no profile submission, approval,
-- discovery, matching, payment, verification, or contact-sharing workflow.

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM anon, authenticated;

CREATE TYPE public.user_role AS ENUM (
  'member',
  'admin'
);

CREATE TYPE public.account_status AS ENUM (
  'pending',
  'active',
  'suspended',
  'deletion_requested',
  'deleted'
);

CREATE TYPE public.member_gender AS ENUM (
  'male',
  'female'
);

CREATE TYPE public.profile_status AS ENUM (
  'draft',
  'incomplete',
  'payment_pending',
  'under_review',
  'changes_required',
  'approved',
  'rejected',
  'suspended'
);

CREATE TABLE public.users (
  id uuid PRIMARY KEY
    REFERENCES auth.users (id)
    ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'member',
  account_status public.account_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  deleted_at timestamptz,
  CONSTRAINT users_deleted_at_matches_status
    CHECK ((account_status = 'deleted') = (deleted_at IS NOT NULL))
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  profile_status public.profile_status NOT NULL DEFAULT 'draft',

  display_first_name text,
  date_of_birth date,
  gender public.member_gender,
  height_cm smallint,
  marital_status text,

  country_code text,
  state_province text,
  city text,
  is_of_indian_origin boolean,
  indian_state_or_region text,
  indian_city_or_region_of_origin text,

  christian_faith_confirmed boolean,
  denomination_code text,
  denomination_other text,
  baptized boolean,
  faith_importance text,
  faith_journey text,

  church_attendance_status text,
  church_name text,
  church_country_code text,
  church_state_province text,
  church_city text,
  years_at_church smallint,
  attendance_frequency text,
  ministry_involvement boolean,
  ministry_description text,

  education_level text,
  education_details text,
  field_of_study text,
  occupation_category text,
  occupation_title text,
  employment_status text,
  mother_tongue_code text,
  languages text[] NOT NULL DEFAULT ARRAY[]::text[],

  about_me text,
  christian_family_background text,
  parents_christian boolean,
  number_of_siblings smallint,
  family_location text,
  family_description text,
  family_values text,

  willing_to_relocate text,
  smoking text,
  alcohol_use text,
  has_children boolean,
  number_of_children smallint,
  children_living_with_member text,

  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid
    REFERENCES public.users (id)
    ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT profiles_date_of_birth_valid
    CHECK (
      date_of_birth IS NULL
      OR date_of_birth BETWEEN DATE '1900-01-01' AND CURRENT_DATE
    ),
  CONSTRAINT profiles_height_cm_valid
    CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 250),
  CONSTRAINT profiles_marital_status_valid
    CHECK (
      marital_status IS NULL
      OR marital_status IN (
        'never_married',
        'divorced',
        'widowed',
        'annulled'
      )
    ),
  CONSTRAINT profiles_country_code_valid
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT profiles_indian_state_or_region_valid
    CHECK (
      indian_state_or_region IS NULL
      OR (
        indian_state_or_region ~ '[^[:space:]]'
        AND pg_catalog.char_length(indian_state_or_region) <= 100
      )
    ),
  CONSTRAINT profiles_indian_city_or_region_valid
    CHECK (
      indian_city_or_region_of_origin IS NULL
      OR (
        indian_city_or_region_of_origin ~ '[^[:space:]]'
        AND pg_catalog.char_length(indian_city_or_region_of_origin) <= 100
      )
    ),
  CONSTRAINT profiles_denomination_code_valid
    CHECK (
      denomination_code IS NULL
      OR denomination_code ~ '^[a-z][a-z0-9_]{0,39}$'
    ),
  CONSTRAINT profiles_denomination_other_valid
    CHECK (
      denomination_other IS NULL
      OR (
        denomination_other ~ '[^[:space:]]'
        AND pg_catalog.char_length(denomination_other) <= 100
      )
    ),
  CONSTRAINT profiles_faith_importance_valid
    CHECK (
      faith_importance IS NULL
      OR faith_importance IN (
        'central_to_my_life',
        'very_important',
        'important'
      )
    ),
  CONSTRAINT profiles_faith_journey_valid
    CHECK (
      faith_journey IS NULL
      OR (
        faith_journey ~ '[^[:space:]]'
        AND pg_catalog.char_length(faith_journey) <= 2000
      )
    ),
  CONSTRAINT profiles_church_attendance_status_valid
    CHECK (
      church_attendance_status IS NULL
      OR church_attendance_status IN ('yes', 'no', 'looking')
    ),
  CONSTRAINT profiles_church_name_valid
    CHECK (
      church_name IS NULL
      OR (
        church_name ~ '[^[:space:]]'
        AND pg_catalog.char_length(church_name) <= 200
      )
    ),
  CONSTRAINT profiles_church_country_code_valid
    CHECK (
      church_country_code IS NULL
      OR church_country_code ~ '^[A-Z]{2}$'
    ),
  CONSTRAINT profiles_church_state_province_valid
    CHECK (
      church_state_province IS NULL
      OR (
        church_state_province ~ '[^[:space:]]'
        AND pg_catalog.char_length(church_state_province) <= 100
      )
    ),
  CONSTRAINT profiles_church_city_valid
    CHECK (
      church_city IS NULL
      OR (
        church_city ~ '[^[:space:]]'
        AND pg_catalog.char_length(church_city) <= 100
      )
    ),
  CONSTRAINT profiles_years_at_church_valid
    CHECK (years_at_church IS NULL OR years_at_church BETWEEN 0 AND 100),
  CONSTRAINT profiles_attendance_frequency_valid
    CHECK (
      attendance_frequency IS NULL
      OR attendance_frequency IN (
        'weekly',
        'most_weeks',
        'few_times_per_month',
        'occasionally',
        'looking_for_church',
        'other'
      )
    ),
  CONSTRAINT profiles_ministry_description_valid
    CHECK (
      ministry_description IS NULL
      OR (
        ministry_description ~ '[^[:space:]]'
        AND pg_catalog.char_length(ministry_description) <= 1000
      )
    ),
  CONSTRAINT profiles_education_level_valid
    CHECK (
      education_level IS NULL
      OR (
        education_level ~ '[^[:space:]]'
        AND pg_catalog.char_length(education_level) <= 80
      )
    ),
  CONSTRAINT profiles_education_details_valid
    CHECK (
      education_details IS NULL
      OR (
        education_details ~ '[^[:space:]]'
        AND pg_catalog.char_length(education_details) <= 500
      )
    ),
  CONSTRAINT profiles_field_of_study_valid
    CHECK (
      field_of_study IS NULL
      OR (
        field_of_study ~ '[^[:space:]]'
        AND pg_catalog.char_length(field_of_study) <= 160
      )
    ),
  CONSTRAINT profiles_occupation_category_valid
    CHECK (
      occupation_category IS NULL
      OR (
        occupation_category ~ '[^[:space:]]'
        AND pg_catalog.char_length(occupation_category) <= 80
      )
    ),
  CONSTRAINT profiles_occupation_title_valid
    CHECK (
      occupation_title IS NULL
      OR (
        occupation_title ~ '[^[:space:]]'
        AND pg_catalog.char_length(occupation_title) <= 120
      )
    ),
  CONSTRAINT profiles_employment_status_valid
    CHECK (
      employment_status IS NULL
      OR employment_status IN (
        'employed',
        'self_employed',
        'business_owner',
        'student',
        'homemaker',
        'retired',
        'other'
      )
    ),
  CONSTRAINT profiles_mother_tongue_code_valid
    CHECK (
      mother_tongue_code IS NULL
      OR mother_tongue_code ~ '^[a-z][a-z0-9_]{0,39}$'
    ),
  CONSTRAINT profiles_languages_valid
    CHECK (
      pg_catalog.cardinality(languages) <= 20
      AND pg_catalog.array_position(languages, NULL::text) IS NULL
      AND (
        pg_catalog.cardinality(languages) = 0
        OR pg_catalog.array_to_string(languages, ',')
          ~ '^[a-z][a-z0-9_]{0,39}(,[a-z][a-z0-9_]{0,39})*$'
      )
      AND pg_catalog.char_length(
        pg_catalog.array_to_string(languages, ',')
      ) <= 1000
    ),
  CONSTRAINT profiles_about_me_valid
    CHECK (
      about_me IS NULL
      OR (
        about_me ~ '[^[:space:]]'
        AND pg_catalog.char_length(about_me) <= 2000
      )
    ),
  CONSTRAINT profiles_christian_family_background_valid
    CHECK (
      christian_family_background IS NULL
      OR (
        christian_family_background ~ '[^[:space:]]'
        AND pg_catalog.char_length(christian_family_background) <= 500
      )
    ),
  CONSTRAINT profiles_number_of_siblings_valid
    CHECK (
      number_of_siblings IS NULL
      OR number_of_siblings BETWEEN 0 AND 50
    ),
  CONSTRAINT profiles_family_location_valid
    CHECK (
      family_location IS NULL
      OR (
        family_location ~ '[^[:space:]]'
        AND pg_catalog.char_length(family_location) <= 120
      )
    ),
  CONSTRAINT profiles_family_description_valid
    CHECK (
      family_description IS NULL
      OR (
        family_description ~ '[^[:space:]]'
        AND pg_catalog.char_length(family_description) <= 1000
      )
    ),
  CONSTRAINT profiles_family_values_valid
    CHECK (
      family_values IS NULL
      OR (
        family_values ~ '[^[:space:]]'
        AND pg_catalog.char_length(family_values) <= 1000
      )
    ),
  CONSTRAINT profiles_willing_to_relocate_valid
    CHECK (
      willing_to_relocate IS NULL
      OR willing_to_relocate IN ('yes', 'maybe', 'no')
    ),
  CONSTRAINT profiles_smoking_valid
    CHECK (
      smoking IS NULL
      OR smoking IN ('never', 'occasionally', 'yes', 'prefer_not_to_say')
    ),
  CONSTRAINT profiles_alcohol_use_valid
    CHECK (
      alcohol_use IS NULL
      OR alcohol_use IN ('never', 'occasionally', 'yes', 'prefer_not_to_say')
    ),
  CONSTRAINT profiles_number_of_children_valid
    CHECK (
      number_of_children IS NULL
      OR number_of_children BETWEEN 0 AND 20
    ),
  CONSTRAINT profiles_children_count_consistent
    CHECK (
      has_children IS DISTINCT FROM false
      OR number_of_children IS NULL
      OR number_of_children = 0
    ),
  CONSTRAINT profiles_children_living_with_member_valid
    CHECK (
      children_living_with_member IS NULL
      OR children_living_with_member IN ('yes', 'no', 'some')
    ),
  CONSTRAINT profiles_display_first_name_valid
    CHECK (
      display_first_name IS NULL
      OR (
        display_first_name ~ '[^[:space:]]'
        AND pg_catalog.char_length(display_first_name) <= 80
      )
    ),
  CONSTRAINT profiles_state_province_valid
    CHECK (
      state_province IS NULL
      OR (
        state_province ~ '[^[:space:]]'
        AND pg_catalog.char_length(state_province) <= 100
      )
    ),
  CONSTRAINT profiles_city_valid
    CHECK (
      city IS NULL
      OR (
        city ~ '[^[:space:]]'
        AND pg_catalog.char_length(city) <= 100
      )
    )
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.private_contacts (
  user_id uuid PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  legal_first_name text,
  legal_middle_name text,
  legal_last_name text,
  phone_country_code text,
  phone_number text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT private_contacts_legal_first_name_valid
    CHECK (
      legal_first_name IS NULL
      OR (
        legal_first_name = pg_catalog.btrim(legal_first_name)
        AND legal_first_name ~ '[^[:space:]]'
        AND pg_catalog.char_length(legal_first_name) <= 100
      )
    ),
  CONSTRAINT private_contacts_legal_middle_name_valid
    CHECK (
      legal_middle_name IS NULL
      OR (
        legal_middle_name = pg_catalog.btrim(legal_middle_name)
        AND legal_middle_name ~ '[^[:space:]]'
        AND pg_catalog.char_length(legal_middle_name) <= 100
      )
    ),
  CONSTRAINT private_contacts_legal_last_name_valid
    CHECK (
      legal_last_name IS NULL
      OR (
        legal_last_name = pg_catalog.btrim(legal_last_name)
        AND legal_last_name ~ '[^[:space:]]'
        AND pg_catalog.char_length(legal_last_name) <= 100
      )
    ),
  CONSTRAINT private_contacts_phone_country_code_valid
    CHECK (
      phone_country_code IS NULL
      OR phone_country_code ~ '^\+[1-9][0-9]{0,2}$'
    ),
  CONSTRAINT private_contacts_phone_number_valid
    CHECK (
      phone_number IS NULL
      OR phone_number ~ '^[0-9]{4,14}$'
    )
);

ALTER TABLE public.private_contacts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.partner_preferences (
  user_id uuid PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  minimum_age smallint,
  maximum_age smallint,
  preferred_country_codes text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_states_provinces text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_indian_regions text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_denomination_codes text[] NOT NULL DEFAULT ARRAY[]::text[],
  baptized_partner_requirement text,
  preferred_marital_statuses text[],
  preferred_education_levels text[] NOT NULL DEFAULT ARRAY[]::text[],
  preferred_language_codes text[] NOT NULL DEFAULT ARRAY[]::text[],
  relocation_expectation text,
  faith_expectations text,
  other_preferences text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT partner_preferences_minimum_age_valid
    CHECK (minimum_age IS NULL OR minimum_age BETWEEN 18 AND 100),
  CONSTRAINT partner_preferences_maximum_age_valid
    CHECK (maximum_age IS NULL OR maximum_age BETWEEN 18 AND 100),
  CONSTRAINT partner_preferences_age_range_valid
    CHECK (
      minimum_age IS NULL
      OR maximum_age IS NULL
      OR maximum_age >= minimum_age
    ),
  CONSTRAINT partner_preferences_country_codes_valid
    CHECK (
      pg_catalog.cardinality(preferred_country_codes) <= 50
      AND pg_catalog.array_position(
        preferred_country_codes,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_country_codes) = 0
        OR pg_catalog.array_to_string(preferred_country_codes, ',')
          ~ '^[A-Z]{2}(,[A-Z]{2})*$'
      )
    ),
  CONSTRAINT partner_preferences_states_valid
    CHECK (
      pg_catalog.cardinality(preferred_states_provinces) <= 50
      AND pg_catalog.array_position(
        preferred_states_provinces,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_states_provinces) = 0
        OR (
          pg_catalog.char_length(
            pg_catalog.array_to_string(
              preferred_states_provinces,
              pg_catalog.chr(31)
            )
          ) <= 5000
          AND pg_catalog.array_to_string(
            preferred_states_provinces,
            pg_catalog.chr(31)
          ) !~
            (
              '(^|' || pg_catalog.chr(31) || ')[[:space:]]*('
              || pg_catalog.chr(31) || '|$)'
            )
        )
      )
    ),
  CONSTRAINT partner_preferences_indian_regions_valid
    CHECK (
      pg_catalog.cardinality(preferred_indian_regions) <= 50
      AND pg_catalog.array_position(
        preferred_indian_regions,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_indian_regions) = 0
        OR (
          pg_catalog.char_length(
            pg_catalog.array_to_string(
              preferred_indian_regions,
              pg_catalog.chr(31)
            )
          ) <= 5000
          AND pg_catalog.array_to_string(
            preferred_indian_regions,
            pg_catalog.chr(31)
          ) !~
            (
              '(^|' || pg_catalog.chr(31) || ')[[:space:]]*('
              || pg_catalog.chr(31) || '|$)'
            )
        )
      )
    ),
  CONSTRAINT partner_preferences_denominations_valid
    CHECK (
      pg_catalog.cardinality(preferred_denomination_codes) <= 50
      AND pg_catalog.array_position(
        preferred_denomination_codes,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_denomination_codes) = 0
        OR pg_catalog.array_to_string(preferred_denomination_codes, ',')
          ~ '^[a-z][a-z0-9_]{0,39}(,[a-z][a-z0-9_]{0,39})*$'
      )
    ),
  CONSTRAINT partner_preferences_baptized_requirement_valid
    CHECK (
      baptized_partner_requirement IS NULL
      OR baptized_partner_requirement IN (
        'required',
        'preferred',
        'not_required'
      )
    ),
  CONSTRAINT partner_preferences_marital_statuses_valid
    CHECK (
      preferred_marital_statuses IS NULL
      OR (
        pg_catalog.cardinality(preferred_marital_statuses) BETWEEN 1 AND 4
        AND pg_catalog.array_position(
          preferred_marital_statuses,
          NULL::text
        ) IS NULL
        AND preferred_marital_statuses <@ ARRAY[
          'never_married',
          'divorced',
          'widowed',
          'annulled'
        ]::text[]
      )
    ),
  CONSTRAINT partner_preferences_education_levels_valid
    CHECK (
      pg_catalog.cardinality(preferred_education_levels) <= 50
      AND pg_catalog.array_position(
        preferred_education_levels,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_education_levels) = 0
        OR pg_catalog.array_to_string(preferred_education_levels, ',')
          ~ '^[a-z][a-z0-9_]{0,39}(,[a-z][a-z0-9_]{0,39})*$'
      )
    ),
  CONSTRAINT partner_preferences_languages_valid
    CHECK (
      pg_catalog.cardinality(preferred_language_codes) <= 50
      AND pg_catalog.array_position(
        preferred_language_codes,
        NULL::text
      ) IS NULL
      AND (
        pg_catalog.cardinality(preferred_language_codes) = 0
        OR pg_catalog.array_to_string(preferred_language_codes, ',')
          ~ '^[a-z][a-z0-9_]{0,39}(,[a-z][a-z0-9_]{0,39})*$'
      )
    ),
  CONSTRAINT partner_preferences_relocation_expectation_valid
    CHECK (
      relocation_expectation IS NULL
      OR relocation_expectation IN ('yes', 'maybe', 'no')
    ),
  CONSTRAINT partner_preferences_faith_expectations_valid
    CHECK (
      faith_expectations IS NULL
      OR (
        faith_expectations ~ '[^[:space:]]'
        AND pg_catalog.char_length(faith_expectations) <= 1500
      )
    ),
  CONSTRAINT partner_preferences_other_preferences_valid
    CHECK (
      other_preferences IS NULL
      OR (
        other_preferences ~ '[^[:space:]]'
        AND pg_catalog.char_length(other_preferences) <= 1500
      )
    )
);

ALTER TABLE public.partner_preferences ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  -- Failure here aborts the Auth-user insert and therefore fails signup closed.
  INSERT INTO public.users (id)
  VALUES (NEW.id);

  RETURN NEW;
END;
$function$;

CREATE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER phase_a_auth_user_bootstrap
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.handle_new_auth_user();

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER private_contacts_set_updated_at
BEFORE UPDATE ON public.private_contacts
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER partner_preferences_set_updated_at
BEFORE UPDATE ON public.partner_preferences
FOR EACH ROW
EXECUTE FUNCTION private.set_updated_at();

COMMENT ON TABLE public.profiles IS
  'Raw profile data is owner-only. Member discovery must use a later explicit safe projection.';
COMMENT ON COLUMN public.profiles.date_of_birth IS
  'Private date of birth; age is derived later and is not stored.';
COMMENT ON COLUMN public.profiles.church_name IS
  'Private before matching; not exposed through raw profile access or search.';
COMMENT ON COLUMN public.profiles.profile_status IS
  'System-managed workflow state; not directly editable by members.';
COMMENT ON COLUMN public.profiles.approved_by IS
  'Reserved for a future trusted review workflow; not member-editable.';
COMMENT ON TABLE public.private_contacts IS
  'Owner-only legal-name and contact data; no cross-member SELECT policy exists.';

REVOKE ALL PRIVILEGES ON TABLE
  public.users,
  public.profiles,
  public.private_contacts,
  public.partner_preferences
FROM anon, authenticated;

GRANT SELECT (id, account_status, created_at, updated_at)
  ON TABLE public.users
  TO authenticated;

GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT INSERT (
  display_first_name,
  date_of_birth,
  gender,
  height_cm,
  marital_status,
  country_code,
  state_province,
  city,
  is_of_indian_origin,
  indian_state_or_region,
  indian_city_or_region_of_origin,
  christian_faith_confirmed,
  denomination_code,
  denomination_other,
  baptized,
  faith_importance,
  faith_journey,
  church_attendance_status,
  church_name,
  church_country_code,
  church_state_province,
  church_city,
  years_at_church,
  attendance_frequency,
  ministry_involvement,
  ministry_description,
  education_level,
  education_details,
  field_of_study,
  occupation_category,
  occupation_title,
  employment_status,
  mother_tongue_code,
  languages,
  about_me,
  christian_family_background,
  parents_christian,
  number_of_siblings,
  family_location,
  family_description,
  family_values,
  willing_to_relocate,
  smoking,
  alcohol_use,
  has_children,
  number_of_children,
  children_living_with_member
)
  ON TABLE public.profiles
  TO authenticated;
GRANT UPDATE (
  display_first_name,
  date_of_birth,
  gender,
  height_cm,
  marital_status,
  country_code,
  state_province,
  city,
  is_of_indian_origin,
  indian_state_or_region,
  indian_city_or_region_of_origin,
  christian_faith_confirmed,
  denomination_code,
  denomination_other,
  baptized,
  faith_importance,
  faith_journey,
  church_attendance_status,
  church_name,
  church_country_code,
  church_state_province,
  church_city,
  years_at_church,
  attendance_frequency,
  ministry_involvement,
  ministry_description,
  education_level,
  education_details,
  field_of_study,
  occupation_category,
  occupation_title,
  employment_status,
  mother_tongue_code,
  languages,
  about_me,
  christian_family_background,
  parents_christian,
  number_of_siblings,
  family_location,
  family_description,
  family_values,
  willing_to_relocate,
  smoking,
  alcohol_use,
  has_children,
  number_of_children,
  children_living_with_member
)
  ON TABLE public.profiles
  TO authenticated;

GRANT SELECT ON TABLE public.private_contacts TO authenticated;
GRANT INSERT (
  legal_first_name,
  legal_middle_name,
  legal_last_name,
  phone_country_code,
  phone_number
)
  ON TABLE public.private_contacts
  TO authenticated;
GRANT UPDATE (
  legal_first_name,
  legal_middle_name,
  legal_last_name,
  phone_country_code,
  phone_number
)
  ON TABLE public.private_contacts
  TO authenticated;

GRANT SELECT ON TABLE public.partner_preferences TO authenticated;
GRANT INSERT (
  minimum_age,
  maximum_age,
  preferred_country_codes,
  preferred_states_provinces,
  preferred_indian_regions,
  preferred_denomination_codes,
  baptized_partner_requirement,
  preferred_marital_statuses,
  preferred_education_levels,
  preferred_language_codes,
  relocation_expectation,
  faith_expectations,
  other_preferences
)
  ON TABLE public.partner_preferences
  TO authenticated;
GRANT UPDATE (
  minimum_age,
  maximum_age,
  preferred_country_codes,
  preferred_states_provinces,
  preferred_indian_regions,
  preferred_denomination_codes,
  baptized_partner_requirement,
  preferred_marital_statuses,
  preferred_education_levels,
  preferred_language_codes,
  relocation_expectation,
  faith_expectations,
  other_preferences
)
  ON TABLE public.partner_preferences
  TO authenticated;

GRANT USAGE ON TYPE
  public.account_status,
  public.member_gender,
  public.profile_status
TO authenticated;

CREATE POLICY users_select_own
ON public.users
FOR SELECT
TO authenticated
USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_select_own
ON public.profiles
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY profiles_insert_own_onboarding
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);

CREATE POLICY profiles_update_own_draft
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND profile_status IN (
    'draft'::public.profile_status,
    'incomplete'::public.profile_status,
    'changes_required'::public.profile_status,
    'payment_pending'::public.profile_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND profile_status IN (
    'draft'::public.profile_status,
    'incomplete'::public.profile_status,
    'changes_required'::public.profile_status,
    'payment_pending'::public.profile_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);

CREATE POLICY private_contacts_select_own
ON public.private_contacts
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY private_contacts_insert_own_onboarding
ON public.private_contacts
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);

CREATE POLICY private_contacts_update_own_onboarding
ON public.private_contacts
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);

CREATE POLICY partner_preferences_select_own
ON public.partner_preferences
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY partner_preferences_insert_own_onboarding
ON public.partner_preferences
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);

CREATE POLICY partner_preferences_update_own_onboarding
ON public.partner_preferences
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status IN (
        'pending'::public.account_status,
        'active'::public.account_status
      )
  )
);
