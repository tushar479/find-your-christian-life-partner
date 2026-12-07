BEGIN;

CREATE OR REPLACE FUNCTION public.accept_current_consent(p_document_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text;
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_record_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  SELECT account.role::text, account.account_status
  INTO v_role, v_account_status
  FROM public.users AS account
  WHERE account.id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_found';
  END IF;

  IF v_role IS DISTINCT FROM 'member' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_role_required';
  END IF;

  IF v_account_status IS DISTINCT FROM 'pending'::public.account_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible_for_consent';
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

  SELECT profile.profile_status
  INTO v_profile_status
  FROM public.profiles AS profile
  WHERE profile.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_found';
  END IF;

  IF v_profile_status NOT IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_editable_for_consent';
  END IF;

  PERFORM 1
  FROM public.consent_documents AS document
  WHERE document.id = p_document_id
    AND document.is_current
    AND document.effective_at <= pg_catalog.statement_timestamp()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'consent_document_not_current';
  END IF;

  SELECT active.consent_record_id
  INTO v_record_id
  FROM private.consent_active_acceptances AS active
  WHERE active.user_id = v_user_id
    AND active.document_id = p_document_id;

  IF v_record_id IS NOT NULL THEN
    RETURN v_record_id;
  END IF;

  INSERT INTO public.consent_records (user_id, document_id)
  VALUES (v_user_id, p_document_id)
  RETURNING id INTO v_record_id;

  INSERT INTO private.consent_active_acceptances (
    user_id,
    document_id,
    consent_record_id
  )
  VALUES (
    v_user_id,
    p_document_id,
    v_record_id
  );

  RETURN v_record_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_current_consent(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_current_consent(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_profile_for_review()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role text;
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

  SELECT account.role::text, account.account_status
  INTO v_role, v_account_status
  FROM public.users AS account
  WHERE account.id = v_user_id;

  IF v_role IS DISTINCT FROM 'member' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_role_required';
  END IF;

  IF v_account_status IS DISTINCT FROM 'pending'::public.account_status THEN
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

  IF v_profile.profile_status = 'under_review'::public.profile_status THEN
    RETURN;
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
      AND document.effective_at <= pg_catalog.statement_timestamp()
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

CREATE OR REPLACE FUNCTION public.admin_review_profile(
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

COMMENT ON FUNCTION public.accept_current_consent(uuid) IS
  'Records or returns the current effective consent acceptance for an eligible, email-confirmed member.';
COMMENT ON FUNCTION public.submit_profile_for_review() IS
  'Submits an eligible, complete member profile for review without requiring payment; repeated submissions while under review are idempotent.';
COMMENT ON FUNCTION public.admin_review_profile(uuid, text, text, text, text) IS
  'Admin-only transactional profile decision; approval leaves the account pending until a separate trusted activation flow.';

COMMIT;
