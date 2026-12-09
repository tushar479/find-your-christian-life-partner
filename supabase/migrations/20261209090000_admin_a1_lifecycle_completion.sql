BEGIN;

CREATE FUNCTION private.is_active_paid_member(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM private.memberships AS membership
      JOIN public.payments AS payment
        ON payment.id = membership.verified_payment_id
      JOIN public.users AS account
        ON account.id = membership.user_id
      JOIN public.profiles AS profile
        ON profile.user_id = membership.user_id
      WHERE membership.user_id = p_user_id
        AND membership.starts_at <= pg_catalog.statement_timestamp()
        AND membership.expires_at > pg_catalog.statement_timestamp()
        AND payment.payment_type = 'membership'
        AND payment.status = 'paid'
        AND payment.paid_at IS NOT NULL
        AND payment.provider_payment_id IS NOT NULL
        AND (
          payment.provider <> 'stripe'
          OR EXISTS (
            SELECT 1
            FROM private.membership_price_quotes AS quote
            WHERE quote.id = payment.membership_price_quote_id
              AND quote.user_id = payment.user_id
              AND quote.payable_amount_minor = payment.amount_minor
              AND quote.currency = payment.currency
              AND quote.term_months = 12
              AND quote.expires_at > payment.checkout_initiated_at
              AND quote.country_code = payment.provider_billing_country
              AND payment.provider_billing_country_verified_at IS NOT NULL
          )
        )
        AND account.role = 'member'::public.user_role
        AND account.account_status = 'active'::public.account_status
        AND profile.profile_status = 'approved'::public.profile_status
    );
$function$;

REVOKE ALL ON FUNCTION private.is_active_paid_member(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_user_has_active_membership()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND private.is_active_paid_member(auth.uid());
$function$;

CREATE FUNCTION private.prevent_resubmission_with_rejected_photos()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.profile_status = 'changes_required'::public.profile_status
     AND NEW.profile_status = 'under_review'::public.profile_status
     AND EXISTS (
       SELECT 1
       FROM public.photos AS photo
       WHERE photo.user_id = NEW.user_id
         AND photo.removed_at IS NULL
         AND photo.review_status = 'rejected'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'photos_rejected_require_removal';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_resubmission_with_rejected_photos()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER profiles_prevent_rejected_photo_resubmission
BEFORE UPDATE OF profile_status ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.prevent_resubmission_with_rejected_photos();

CREATE FUNCTION public.get_own_profile_review_message()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT audit.member_message
  FROM public.audit_log AS audit
  WHERE audit.target_type = 'profile'
    AND audit.target_id = auth.uid()
    AND audit.action_type IN (
      'profile_changes_required',
      'profile_rejected'
    )
    AND audit.member_message IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.users AS account
      JOIN public.profiles AS profile
        ON profile.user_id = account.id
      WHERE account.id = auth.uid()
        AND account.role = 'member'::public.user_role
        AND account.account_status = 'pending'::public.account_status
        AND profile.profile_status IN (
          'changes_required'::public.profile_status,
          'rejected'::public.profile_status
        )
    )
  ORDER BY audit.created_at DESC, audit.id DESC
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_own_profile_review_message()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_own_profile_review_message()
  TO authenticated;

DO $migration$
DECLARE
  v_function_oid oid;
  v_function_definition text;
  v_updated_definition text;
  v_security_definer boolean;
  v_function_config text[];
  v_match_count integer;
  v_processed_count integer := 0;
  v_expected_functions oid[] := ARRAY[
    'public.reserve_own_photo_upload(uuid)'::regprocedure::oid,
    'public.claim_photo_processing(uuid)'::regprocedure::oid,
    'public.begin_photo_upload(uuid,uuid,uuid)'::regprocedure::oid,
    'public.finalize_own_photo_upload(uuid)'::regprocedure::oid,
    'public.set_own_primary_photo(uuid)'::regprocedure::oid,
    'public.remove_own_photo(uuid)'::regprocedure::oid
  ];
  v_account_pattern CONSTANT text := pg_catalog.btrim($pattern$
AND[[:space:]]+account\.account_status[[:space:]]*=[[:space:]]*'pending'::public\.account_status
$pattern$, E' \t\n\r');
  v_account_replacement CONSTANT text := $replacement$
AND (
  account.account_status = 'pending'::public.account_status
  OR (
    account.account_status = 'active'::public.account_status
    AND private.is_active_paid_member(account.id)
  )
)
$replacement$;
  v_profile_pattern CONSTANT text := $pattern$AND[[:space:]]+profile\.profile_status[[:space:]]+IN[[:space:]]*[(][[:space:]]*'draft'::public\.profile_status,[[:space:]]*'changes_required'::public\.profile_status[[:space:]]*[)]$pattern$;
  v_profile_replacement CONSTANT text := $replacement$
AND (
  profile.profile_status IN (
    'draft'::public.profile_status,
    'changes_required'::public.profile_status
  )
  OR (
    profile.profile_status = 'approved'::public.profile_status
    AND private.is_active_paid_member(profile.user_id)
  )
)
$replacement$;
  v_primary_photo_pattern CONSTANT text := pg_catalog.btrim($pattern$
WHERE photo\.id = p_photo_id
[[:space:]]+AND photo\.user_id = v_user_id
[[:space:]]+AND photo\.removed_at IS NULL
[[:space:]]+FOR UPDATE;
$pattern$, E' \t\n\r');
  v_primary_photo_selection_marker CONSTANT text := $marker$
WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL
    AND (
      NOT private.is_active_paid_member(v_user_id)
      OR photo.review_status = 'approved'
    )
  FOR UPDATE;$marker$;
  v_remove_photo_guard_pattern CONSTANT text := pg_catalog.btrim($pattern$
MESSAGE = 'photo_not_found';
[[:space:]]+END IF;
[[:space:]]+IF v_photo\.is_primary THEN
$pattern$, E' \t\n\r');
  v_remove_photo_approval_pattern CONSTANT text := pg_catalog.btrim($pattern$
AND photo\.removed_at IS NULL
([[:space:]]+ORDER BY photo\.display_order, photo\.id)
$pattern$, E' \t\n\r');
  v_admin_profile_pattern CONSTANT text := pg_catalog.btrim($pattern$
AND[[:space:]]+profile\.profile_status[[:space:]]*=[[:space:]]*'under_review'::public\.profile_status
$pattern$, E' \t\n\r');
BEGIN
  FOREACH v_function_oid IN ARRAY v_expected_functions
  LOOP
    SELECT
      proc.prosecdef,
      proc.proconfig,
      pg_catalog.pg_get_functiondef(proc.oid)
    INTO
      v_security_definer,
      v_function_config,
      v_function_definition
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid = v_function_oid;

    IF NOT v_security_definer
       OR NOT (
         v_function_config @> ARRAY['search_path=""']::text[]
       )
    THEN
      RAISE EXCEPTION
        'Photo lifecycle function % lost its SECURITY DEFINER or empty search_path configuration',
        v_function_oid::regprocedure;
    END IF;

    SELECT pg_catalog.count(*)::integer
    INTO v_match_count
    FROM pg_catalog.regexp_matches(
      v_function_definition,
      v_profile_pattern,
      'g'
    );

    IF v_match_count <> 1 THEN
      RAISE EXCEPTION
        'Expected one editable-profile guard in %, found %',
        v_function_oid::regprocedure,
        v_match_count;
    END IF;

    v_updated_definition := pg_catalog.regexp_replace(
      v_function_definition,
      v_profile_pattern,
      v_profile_replacement,
      'g'
    );

    SELECT pg_catalog.count(*)::integer
    INTO v_match_count
    FROM pg_catalog.regexp_matches(
      v_updated_definition,
      v_account_pattern,
      'g'
    );

    IF v_match_count <> 1 THEN
      RAISE EXCEPTION
        'Expected one pending-account guard in %, found %',
        v_function_oid::regprocedure,
        v_match_count;
    END IF;

    v_updated_definition := pg_catalog.regexp_replace(
      v_updated_definition,
      v_account_pattern,
      v_account_replacement,
      'g'
    );

    IF v_function_oid =
       'public.set_own_primary_photo(uuid)'::regprocedure::oid
    THEN
      IF pg_catalog.strpos(
        v_updated_definition,
        v_primary_photo_selection_marker
      ) <> 0
      THEN
        RAISE EXCEPTION
          'Primary-photo eligibility guard already exists in %',
          v_function_oid::regprocedure;
      END IF;

      SELECT pg_catalog.count(*)::integer
      INTO v_match_count
      FROM pg_catalog.regexp_matches(
        v_updated_definition,
        v_primary_photo_pattern,
        'g'
      );

      IF v_match_count <> 1 THEN
        RAISE EXCEPTION
          'Expected one primary-photo target in %, found %',
          v_function_oid::regprocedure,
          v_match_count;
      END IF;

      v_updated_definition := pg_catalog.regexp_replace(
        v_updated_definition,
        v_primary_photo_pattern,
        $replacement$
WHERE photo.id = p_photo_id
    AND photo.user_id = v_user_id
    AND photo.removed_at IS NULL
    AND (
      NOT private.is_active_paid_member(v_user_id)
      OR photo.review_status = 'approved'
    )
  FOR UPDATE;
$replacement$,
        'g'
      );

      IF pg_catalog.strpos(
        v_updated_definition,
        v_primary_photo_selection_marker
      ) = 0
      THEN
        RAISE EXCEPTION
          'Could not add the approved-photo primary guard to %',
          v_function_oid::regprocedure;
      END IF;
    ELSIF v_function_oid =
          'public.remove_own_photo(uuid)'::regprocedure::oid
    THEN
      SELECT pg_catalog.count(*)::integer
      INTO v_match_count
      FROM pg_catalog.regexp_matches(
        v_updated_definition,
        v_remove_photo_guard_pattern,
        'g'
      );

      IF v_match_count <> 1 THEN
        RAISE EXCEPTION
          'Expected one photo-removal guard target in %, found %',
          v_function_oid::regprocedure,
          v_match_count;
      END IF;

      v_updated_definition := pg_catalog.regexp_replace(
        v_updated_definition,
        v_remove_photo_guard_pattern,
        $replacement$
MESSAGE = 'photo_not_found';
  END IF;

  IF private.is_active_paid_member(v_user_id)
     AND NOT EXISTS (
       SELECT 1
       FROM public.photos AS approved_photo
       WHERE approved_photo.user_id = v_user_id
         AND approved_photo.id <> p_photo_id
         AND approved_photo.removed_at IS NULL
         AND approved_photo.review_status = 'approved'
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'active_member_requires_approved_photo';
  END IF;

  IF v_photo.is_primary THEN
$replacement$,
        'g'
      );

      SELECT pg_catalog.count(*)::integer
      INTO v_match_count
      FROM pg_catalog.regexp_matches(
        v_updated_definition,
        v_remove_photo_approval_pattern,
        'g'
      );

      IF v_match_count <> 1 THEN
        RAISE EXCEPTION
          'Expected one approved-photo removal target in %, found %',
          v_function_oid::regprocedure,
          v_match_count;
      END IF;

      v_updated_definition := pg_catalog.regexp_replace(
        v_updated_definition,
        v_remove_photo_approval_pattern,
        $replacement$
AND photo.removed_at IS NULL
      AND (
        NOT private.is_active_paid_member(v_user_id)
        OR photo.review_status = 'approved'
      )
\1
$replacement$,
        'g'
      );

      IF pg_catalog.strpos(
        v_updated_definition,
        'active_member_requires_approved_photo'
      ) = 0
         OR pg_catalog.strpos(
           v_updated_definition,
           'NOT private.is_active_paid_member(v_user_id)'
         ) = 0
      THEN
        RAISE EXCEPTION
          'Could not add safe approved-photo removal guards to %',
          v_function_oid::regprocedure;
      END IF;
    END IF;

    EXECUTE v_updated_definition;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_proc AS proc
      WHERE proc.oid = v_function_oid
        AND proc.prosecdef = v_security_definer
        AND proc.proconfig IS NOT DISTINCT FROM v_function_config
    ) THEN
      RAISE EXCEPTION
        'Security configuration changed for %',
        v_function_oid::regprocedure;
    END IF;

    v_processed_count := v_processed_count + 1;
  END LOOP;

  IF v_processed_count <> pg_catalog.cardinality(v_expected_functions) THEN
    RAISE EXCEPTION
      'Expected to update % photo lifecycle functions, updated %',
      pg_catalog.cardinality(v_expected_functions),
      v_processed_count;
  END IF;

  SELECT
    proc.prosecdef,
    proc.proconfig,
    pg_catalog.pg_get_functiondef(proc.oid)
  INTO
    v_security_definer,
    v_function_config,
    v_function_definition
  FROM pg_catalog.pg_proc AS proc
  WHERE proc.oid =
    'public.admin_review_photo(uuid,text,text)'::regprocedure;

  IF NOT v_security_definer
     OR NOT (
       v_function_config @> ARRAY['search_path=""']::text[]
     )
  THEN
    RAISE EXCEPTION
      'admin_review_photo() lost its SECURITY DEFINER or empty search_path configuration';
  END IF;

  SELECT pg_catalog.count(*)::integer
  INTO v_match_count
  FROM pg_catalog.regexp_matches(
    v_function_definition,
    v_admin_profile_pattern,
    'g'
  );

  IF v_match_count <> 1 THEN
    RAISE EXCEPTION
      'Expected one under-review profile guard in admin_review_photo(), found %',
      v_match_count;
  END IF;

  v_updated_definition := pg_catalog.regexp_replace(
    v_function_definition,
    v_admin_profile_pattern,
    $replacement$
AND (
  profile.profile_status = 'under_review'::public.profile_status
  OR (
    profile.profile_status = 'approved'::public.profile_status
    AND private.is_active_paid_member(profile.user_id)
  )
)
$replacement$,
    'g'
  );

  EXECUTE v_updated_definition;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid =
        'public.admin_review_photo(uuid,text,text)'::regprocedure
      AND proc.prosecdef = v_security_definer
      AND proc.proconfig IS NOT DISTINCT FROM v_function_config
  ) THEN
    RAISE EXCEPTION
      'Security configuration changed for admin_review_photo()';
  END IF;
END;
$migration$;

COMMIT;
