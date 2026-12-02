BEGIN;

CREATE TABLE private.registration_pricing (
  pricing_key text PRIMARY KEY,
  required_amount_minor bigint NOT NULL,
  currency text NOT NULL,
  effective_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT registration_pricing_key_valid
    CHECK (pricing_key = 'registration'),
  CONSTRAINT registration_pricing_amount_positive
    CHECK (required_amount_minor > 0),
  CONSTRAINT registration_pricing_currency_valid
    CHECK (currency ~ '^[A-Z]{3}$')
);

ALTER TABLE private.registration_pricing ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.registration_pricing
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE private.registration_pricing IS
  'Trusted registration price configuration. Intentionally has no seeded price; submission fails closed until an approved price is configured by a trusted database operator.';

CREATE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = auth.uid()
      AND account.role = 'admin'::public.user_role
  );
$function$;

REVOKE ALL ON FUNCTION public.is_current_user_admin()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin()
  TO authenticated;

DROP POLICY profile_photos_restrict_select ON storage.objects;
CREATE POLICY profile_photos_restrict_select
ON storage.objects
AS RESTRICTIVE
FOR SELECT
TO anon, authenticated
USING (
  bucket_id <> 'profile-photos'
  OR (
    auth.uid() IS NOT NULL
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_current_user_admin()
    )
  )
);

CREATE POLICY profile_photos_admin_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND public.is_current_user_admin()
);

CREATE POLICY profiles_select_admin_review
ON public.profiles
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY private_contacts_select_admin_review
ON public.private_contacts
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY partner_preferences_select_admin_review
ON public.partner_preferences
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY photos_select_admin_review
ON public.photos
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

GRANT SELECT ON TABLE public.audit_log TO authenticated;

CREATE POLICY audit_log_select_admin
ON public.audit_log
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY consent_records_select_admin_review
ON public.consent_records
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY consent_withdrawals_select_admin_review
ON public.consent_withdrawals
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY payments_select_admin_review
ON public.payments
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

CREATE POLICY payment_refunds_select_admin_review
ON public.payment_refunds
FOR SELECT
TO authenticated
USING (public.is_current_user_admin());

DROP POLICY profiles_insert_own_onboarding ON public.profiles;
CREATE POLICY profiles_insert_own_onboarding
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND profile_status = 'draft'::public.profile_status
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
  )
);

DROP POLICY profiles_update_own_draft ON public.profiles;
CREATE POLICY profiles_update_own_draft
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND profile_status IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND profile_status IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
  )
);

DROP POLICY private_contacts_insert_own_onboarding
  ON public.private_contacts;
CREATE POLICY private_contacts_insert_own_onboarding
ON public.private_contacts
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
  )
);

DROP POLICY private_contacts_update_own_onboarding
  ON public.private_contacts;
CREATE POLICY private_contacts_update_own_onboarding
ON public.private_contacts
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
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
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
  )
);

DROP POLICY partner_preferences_insert_own_onboarding
  ON public.partner_preferences;
CREATE POLICY partner_preferences_insert_own_onboarding
ON public.partner_preferences
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
  )
);

DROP POLICY partner_preferences_update_own_onboarding
  ON public.partner_preferences;
CREATE POLICY partner_preferences_update_own_onboarding
ON public.partner_preferences
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.users AS account
    JOIN public.profiles AS profile
      ON profile.user_id = account.id
    WHERE account.id = (SELECT auth.uid())
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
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
      AND account.account_status = 'pending'::public.account_status
      AND profile.profile_status IN (
        'draft'::public.profile_status,
        'changes_required'::public.profile_status
      )
  )
);

CREATE FUNCTION public.create_own_photo(
  p_display_order smallint,
  p_is_primary boolean DEFAULT false
)
RETURNS TABLE (photo_id uuid, storage_path text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_photo_id uuid := pg_catalog.gen_random_uuid();
  v_path text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  IF p_display_order IS NULL OR p_display_order NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_display_order_invalid';
  END IF;

  PERFORM 1
  FROM public.users AS account
  JOIN public.profiles AS profile
    ON profile.user_id = account.id
  WHERE account.id = v_user_id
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

  v_path := v_user_id::text || '/' || v_photo_id::text || '.webp';

  INSERT INTO public.photos (
    id,
    user_id,
    storage_path,
    is_primary,
    display_order
  )
  VALUES (
    v_photo_id,
    v_user_id,
    v_path,
    COALESCE(p_is_primary, false),
    p_display_order
  );

  RETURN QUERY SELECT v_photo_id, v_path;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_own_photo(smallint, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_own_photo(smallint, boolean)
  TO authenticated;

CREATE FUNCTION public.set_own_primary_photo(p_photo_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  PERFORM 1
  FROM public.users AS account
  JOIN public.profiles AS profile
    ON profile.user_id = account.id
  WHERE account.id = v_user_id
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
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_own_primary_photo(uuid)
  TO authenticated;

CREATE FUNCTION public.remove_own_photo(p_photo_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  PERFORM 1
  FROM public.users AS account
  JOIN public.profiles AS profile
    ON profile.user_id = account.id
  WHERE account.id = v_user_id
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

  UPDATE public.photos AS photo
  SET removed_at = pg_catalog.now()
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_not_found';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_own_photo(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_own_photo(uuid)
  TO authenticated;

CREATE FUNCTION public.record_phone_verification(
  p_user_id uuid,
  p_phone_e164 text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_current_phone text;
  v_verified_phone text;
  v_verified_at timestamptz;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'trusted_phone_verification_required';
  END IF;

  SELECT account.account_status
  INTO v_account_status
  FROM public.users AS account
  WHERE account.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_account_status <> 'pending'::public.account_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible_for_phone_verification';
  END IF;

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_profile_status NOT IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable';
  END IF;

  SELECT
    contact.phone_e164,
    contact.verified_phone_e164,
    contact.phone_verified_at
  INTO
    v_current_phone,
    v_verified_phone,
    v_verified_at
  FROM public.private_contacts AS contact
  WHERE contact.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR p_phone_e164 IS NULL
     OR p_phone_e164 !~ '^\+[1-9][0-9]{1,14}$'
     OR v_current_phone IS DISTINCT FROM p_phone_e164
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'phone_changed_during_verification';
  END IF;

  IF v_verified_phone = p_phone_e164 AND v_verified_at IS NOT NULL THEN
    RETURN;
  END IF;

  UPDATE public.private_contacts AS contact
  SET
    verified_phone_e164 = p_phone_e164,
    phone_verified_at = pg_catalog.now()
  WHERE contact.user_id = p_user_id;

  INSERT INTO public.audit_log (
    actor_kind,
    action_type,
    target_type,
    target_id
  )
  VALUES (
    'system',
    'phone_verification_succeeded',
    'private_contacts',
    p_user_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.record_phone_verification(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_phone_verification(uuid, text)
  TO service_role;

CREATE FUNCTION public.submit_profile_for_review()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_account_status public.account_status;
  v_profile public.profiles%ROWTYPE;
  v_contact public.private_contacts%ROWTYPE;
  v_preferences public.partner_preferences%ROWTYPE;
  v_today date;
  v_active_photo_count integer;
  v_active_primary_count integer;
  v_active_photo_missing_object_count integer;
  v_primary_photo_status text;
  v_required_consent_type text;
  v_current_document_id uuid;
  v_required_amount bigint;
  v_required_currency text;
  v_has_effective_payment boolean;
BEGIN
  IF v_user_id IS NULL THEN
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

  SELECT account.account_status
  INTO v_account_status
  FROM public.users AS account
  WHERE account.id = v_user_id;

  IF v_account_status <> 'pending'::public.account_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible_for_submission';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.users AS auth_user
    WHERE auth_user.id = v_user_id
      AND auth_user.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'email_unconfirmed';
  END IF;

  SELECT profile.*
  INTO v_profile
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_found';
  END IF;

  IF v_profile.profile_status NOT IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_state_invalid';
  END IF;

  SELECT contact.*
  INTO v_contact
  FROM public.private_contacts AS contact
  WHERE contact.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'basic_fields_incomplete';
  END IF;

  SELECT preferences.*
  INTO v_preferences
  FROM public.partner_preferences AS preferences
  WHERE preferences.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'partner_preferences_incomplete';
  END IF;

  v_today := (pg_catalog.statement_timestamp() AT TIME ZONE 'UTC')::date;

  IF v_profile.display_first_name IS NULL
     OR pg_catalog.btrim(v_profile.display_first_name) = ''
     OR v_profile.date_of_birth IS NULL
     OR v_profile.gender IS NULL
     OR v_profile.height_cm IS NULL
     OR v_profile.marital_status IS NULL
     OR v_contact.legal_first_name IS NULL
     OR pg_catalog.btrim(v_contact.legal_first_name) = ''
     OR v_contact.legal_last_name IS NULL
     OR pg_catalog.btrim(v_contact.legal_last_name) = ''
     OR v_contact.phone_country_code IS NULL
     OR v_contact.phone_number IS NULL
     OR v_contact.phone_e164 IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'basic_fields_incomplete';
  END IF;

  IF pg_catalog.age(
       v_today::timestamp without time zone,
       v_profile.date_of_birth::timestamp without time zone
     ) < INTERVAL '18 years'
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'minimum_age_not_met';
  END IF;

  IF v_contact.verified_phone_e164 IS DISTINCT FROM v_contact.phone_e164
     OR v_contact.phone_verified_at IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'phone_unverified';
  END IF;

  IF v_profile.country_code IS NULL
     OR v_profile.state_province IS NULL
     OR pg_catalog.btrim(v_profile.state_province) = ''
     OR v_profile.city IS NULL
     OR pg_catalog.btrim(v_profile.city) = ''
     OR v_profile.is_of_indian_origin IS NULL
     OR (
       v_profile.is_of_indian_origin
       AND (
         v_profile.indian_state_or_region IS NULL
         OR pg_catalog.btrim(v_profile.indian_state_or_region) = ''
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'location_incomplete';
  END IF;

  IF v_profile.christian_faith_confirmed IS DISTINCT FROM true
     OR v_profile.denomination_code IS NULL
     OR pg_catalog.btrim(v_profile.denomination_code) = ''
     OR v_profile.baptized IS NULL
     OR v_profile.faith_importance IS NULL
     OR v_profile.faith_journey IS NULL
     OR pg_catalog.btrim(v_profile.faith_journey) = ''
     OR (
       v_profile.denomination_code = 'other'
       AND (
         v_profile.denomination_other IS NULL
         OR pg_catalog.btrim(v_profile.denomination_other) = ''
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'christian_faith_incomplete';
  END IF;

  IF v_profile.church_attendance_status IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'church_information_incomplete';
  END IF;

  IF v_profile.church_attendance_status = 'yes'
     AND (
       v_profile.church_name IS NULL
       OR pg_catalog.btrim(v_profile.church_name) = ''
       OR v_profile.church_country_code IS NULL
       OR v_profile.church_city IS NULL
       OR pg_catalog.btrim(v_profile.church_city) = ''
       OR v_profile.attendance_frequency IS NULL
       OR v_profile.ministry_involvement IS NULL
       OR (
         v_profile.ministry_involvement
         AND (
           v_profile.ministry_description IS NULL
           OR pg_catalog.btrim(v_profile.ministry_description) = ''
         )
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'church_information_incomplete';
  END IF;

  IF v_profile.education_level IS NULL
     OR pg_catalog.btrim(v_profile.education_level) = ''
     OR v_profile.occupation_category IS NULL
     OR pg_catalog.btrim(v_profile.occupation_category) = ''
     OR v_profile.occupation_title IS NULL
     OR pg_catalog.btrim(v_profile.occupation_title) = ''
     OR v_profile.employment_status IS NULL
     OR v_profile.mother_tongue_code IS NULL
     OR pg_catalog.btrim(v_profile.mother_tongue_code) = ''
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'education_and_career_incomplete';
  END IF;

  IF v_profile.about_me IS NULL
     OR pg_catalog.btrim(v_profile.about_me) = ''
     OR v_profile.willing_to_relocate IS NULL
     OR v_profile.smoking IS NULL
     OR v_profile.alcohol_use IS NULL
     OR v_profile.has_children IS NULL
     OR (
       v_profile.has_children
       AND (
         v_profile.number_of_children IS NULL
         OR v_profile.children_living_with_member IS NULL
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'family_and_lifestyle_incomplete';
  END IF;

  IF v_preferences.minimum_age IS NULL
     OR v_preferences.maximum_age IS NULL
     OR v_preferences.minimum_age < 18
     OR v_preferences.maximum_age > 100
     OR v_preferences.minimum_age > v_preferences.maximum_age
     OR v_preferences.faith_expectations IS NULL
     OR pg_catalog.btrim(v_preferences.faith_expectations) = ''
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'partner_preferences_incomplete';
  END IF;

  PERFORM 1
  FROM public.photos AS photo
  WHERE photo.user_id = v_user_id
    AND photo.removed_at IS NULL
  ORDER BY photo.id
  FOR UPDATE;

  SELECT
    pg_catalog.count(*)::integer,
    pg_catalog.count(*) FILTER (WHERE photo.is_primary)::integer,
    pg_catalog.count(*) FILTER (
      WHERE NOT EXISTS (
        SELECT 1
        FROM storage.objects AS object
        WHERE object.bucket_id = 'profile-photos'
          AND object.name = photo.storage_path
      )
    )::integer,
    pg_catalog.max(photo.review_status) FILTER (WHERE photo.is_primary)
  INTO
    v_active_photo_count,
    v_active_primary_count,
    v_active_photo_missing_object_count,
    v_primary_photo_status
  FROM public.photos AS photo
  WHERE photo.user_id = v_user_id
    AND photo.removed_at IS NULL;

  IF v_active_photo_count NOT BETWEEN 1 AND 5
     OR v_active_primary_count <> 1
     OR v_active_photo_missing_object_count <> 0
     OR v_primary_photo_status NOT IN ('pending', 'approved')
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photos_incomplete';
  END IF;

  FOR v_required_consent_type IN
    SELECT required.consent_type
    FROM (
      VALUES
        ('terms'),
        ('privacy'),
        ('matrimonial_data_processing'),
        ('approved_profile_visibility'),
        ('final_declaration')
    ) AS required(consent_type)
  LOOP
    SELECT document.id
    INTO v_current_document_id
    FROM public.consent_documents AS document
    WHERE document.consent_type = v_required_consent_type
      AND document.is_current
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'required_consent_document_unconfigured';
    END IF;

    PERFORM 1
    FROM public.consent_records AS record
    WHERE record.user_id = v_user_id
      AND record.document_id = v_current_document_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.consent_withdrawals AS withdrawal
        WHERE withdrawal.consent_record_id = record.id
      )
    ORDER BY record.accepted_at DESC
    LIMIT 1
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'required_consent_missing_or_withdrawn';
    END IF;
  END LOOP;

  SELECT pricing.required_amount_minor, pricing.currency
  INTO v_required_amount, v_required_currency
  FROM private.registration_pricing AS pricing
  WHERE pricing.pricing_key = 'registration'
    AND pricing.effective_at <= pg_catalog.statement_timestamp()
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'payment_pricing_configuration_unavailable';
  END IF;

  PERFORM 1
  FROM public.payments AS payment
  WHERE payment.user_id = v_user_id
    AND payment.payment_type = 'registration'
  ORDER BY payment.id
  FOR SHARE;

  IF EXISTS (
    SELECT 1
    FROM public.payments AS payment
    WHERE payment.user_id = v_user_id
      AND payment.payment_type = 'registration'
      AND payment.status = 'disputed'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'payment_dispute_unresolved';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.payments AS payment
    WHERE payment.user_id = v_user_id
      AND payment.payment_type = 'registration'
      AND payment.status IN ('paid', 'partially_refunded')
      AND payment.paid_at IS NOT NULL
      AND payment.currency = v_required_currency
      AND payment.amount_minor - COALESCE((
        SELECT pg_catalog.sum(refund.amount_minor)
        FROM public.payment_refunds AS refund
        WHERE refund.payment_id = payment.id
          AND refund.status = 'succeeded'
      ), 0) >= v_required_amount
  )
  INTO v_has_effective_payment;

  IF NOT v_has_effective_payment THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'full_registration_payment_required';
  END IF;

  UPDATE public.profiles AS profile
  SET
    profile_status = 'under_review'::public.profile_status,
    submitted_at = pg_catalog.now()
  WHERE profile.user_id = v_user_id;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id
  )
  VALUES (
    v_user_id,
    'member',
    'profile_submitted',
    'profile',
    v_user_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_profile_for_review()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_profile_for_review()
  TO authenticated;

CREATE FUNCTION public.admin_review_photo(
  p_photo_id uuid,
  p_decision text,
  p_rejection_reason_to_member text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin_id uuid := auth.uid();
  v_user_id uuid;
BEGIN
  IF v_admin_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_required';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_decision_invalid';
  END IF;

  IF p_decision = 'rejected'
     AND (
       p_rejection_reason_to_member IS NULL
       OR pg_catalog.btrim(p_rejection_reason_to_member) = ''
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_rejection_message_required';
  END IF;

  SELECT photo.user_id
  INTO v_user_id
  FROM public.photos AS photo
  WHERE photo.id = p_photo_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_not_found';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = v_user_id
  FOR UPDATE;

  PERFORM 1
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
    AND profile.profile_status = 'under_review'::public.profile_status
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_under_review';
  END IF;

  PERFORM 1
  FROM public.photos AS photo
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_not_found';
  END IF;

  UPDATE public.photos AS photo
  SET
    review_status = p_decision,
    reviewed_at = pg_catalog.now(),
    reviewed_by = v_admin_id,
    rejection_reason_to_member = CASE
      WHEN p_decision = 'rejected'
        THEN pg_catalog.btrim(p_rejection_reason_to_member)
      ELSE NULL
    END
  WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL
    AND photo.review_status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photo_not_pending_or_active';
  END IF;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    member_message
  )
  VALUES (
    v_admin_id,
    'admin',
    CASE
      WHEN p_decision = 'approved' THEN 'photo_approved'
      ELSE 'photo_rejected'
    END,
    'photo',
    p_photo_id,
    CASE
      WHEN p_decision = 'rejected'
        THEN pg_catalog.btrim(p_rejection_reason_to_member)
      ELSE NULL
    END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_review_photo(uuid, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_photo(uuid, text, text)
  TO authenticated;

CREATE FUNCTION public.admin_review_profile(
  p_user_id uuid,
  p_decision text,
  p_reason_code text DEFAULT NULL,
  p_member_message text DEFAULT NULL,
  p_internal_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin_id uuid := auth.uid();
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_active_photo_count integer;
  v_active_primary_count integer;
  v_active_unapproved_count integer;
  v_active_photo_missing_object_count integer;
  v_primary_status text;
BEGIN
  IF v_admin_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_required';
  END IF;

  IF p_user_id IS NULL OR p_user_id = v_admin_id THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'review_target_invalid';
  END IF;

  IF p_decision IS NULL
     OR p_decision NOT IN ('approved', 'changes_required', 'rejected')
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_decision_invalid';
  END IF;

  IF p_decision IN ('changes_required', 'rejected')
     AND (
       p_member_message IS NULL
       OR pg_catalog.btrim(p_member_message) = ''
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_message_required';
  END IF;

  IF p_reason_code IS NOT NULL
     AND (
       pg_catalog.btrim(p_reason_code) = ''
       OR pg_catalog.char_length(p_reason_code) > 80
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'reason_code_invalid';
  END IF;

  IF p_member_message IS NOT NULL
     AND pg_catalog.char_length(p_member_message) > 2000
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_message_too_long';
  END IF;

  IF p_internal_notes IS NOT NULL
     AND pg_catalog.char_length(p_internal_notes) > 4000
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'internal_notes_too_long';
  END IF;

  PERFORM 1
  FROM public.users AS account
  WHERE account.id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'review_target_not_found';
  END IF;

  SELECT account.account_status
  INTO v_account_status
  FROM public.users AS account
  WHERE account.id = p_user_id;

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'review_target_not_found';
  END IF;

  IF v_profile_status <> 'under_review'::public.profile_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_under_review';
  END IF;

  IF p_decision = 'approved' THEN
    IF v_account_status <> 'pending'::public.account_status THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'account_not_pending';
    END IF;

    PERFORM 1
    FROM public.photos AS photo
    WHERE photo.user_id = p_user_id
      AND photo.removed_at IS NULL
    ORDER BY photo.id
    FOR UPDATE;

    SELECT
      pg_catalog.count(*)::integer,
      pg_catalog.count(*) FILTER (WHERE photo.is_primary)::integer,
      pg_catalog.count(*) FILTER (
        WHERE photo.review_status <> 'approved'
      )::integer,
      pg_catalog.count(*) FILTER (
        WHERE NOT EXISTS (
          SELECT 1
          FROM storage.objects AS object
          WHERE object.bucket_id = 'profile-photos'
            AND object.name = photo.storage_path
        )
      )::integer,
      pg_catalog.max(photo.review_status) FILTER (WHERE photo.is_primary)
    INTO
      v_active_photo_count,
      v_active_primary_count,
      v_active_unapproved_count,
      v_active_photo_missing_object_count,
      v_primary_status
    FROM public.photos AS photo
    WHERE photo.user_id = p_user_id
      AND photo.removed_at IS NULL;

    IF v_active_photo_count NOT BETWEEN 1 AND 5
       OR v_active_primary_count <> 1
       OR v_primary_status IS DISTINCT FROM 'approved'
       OR v_active_unapproved_count <> 0
       OR v_active_photo_missing_object_count <> 0
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'all_active_photos_must_be_approved';
    END IF;

    UPDATE public.profiles AS profile
    SET
      profile_status = 'approved'::public.profile_status,
      approved_at = pg_catalog.now(),
      approved_by = v_admin_id
    WHERE profile.user_id = p_user_id;

    UPDATE public.users AS account
    SET account_status = 'active'::public.account_status
    WHERE account.id = p_user_id;
  ELSE
    UPDATE public.profiles AS profile
    SET profile_status = p_decision::public.profile_status
    WHERE profile.user_id = p_user_id;
  END IF;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code,
    member_message,
    internal_notes
  )
  VALUES (
    v_admin_id,
    'admin',
    CASE p_decision
      WHEN 'approved' THEN 'profile_approved'
      WHEN 'changes_required' THEN 'profile_changes_required'
      ELSE 'profile_rejected'
    END,
    'profile',
    p_user_id,
    p_reason_code,
    CASE
      WHEN p_member_message IS NULL THEN NULL
      ELSE pg_catalog.btrim(p_member_message)
    END,
    p_internal_notes
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_review_profile(uuid, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_profile(uuid, text, text, text, text)
  TO authenticated;

COMMENT ON FUNCTION public.record_phone_verification(uuid, text) IS
  'Call only after the trusted server has confirmed the provider OTP challenge; this database function does not verify external provider responses.';
COMMENT ON FUNCTION public.submit_profile_for_review() IS
  'Fails closed with payment_pricing_configuration_unavailable until a trusted registration price is configured in private.registration_pricing.';
COMMENT ON FUNCTION public.admin_review_profile(uuid, text, text, text, text) IS
  'Admin-only transactional profile decision; approval activates the account and audits the decision atomically.';

COMMIT;
