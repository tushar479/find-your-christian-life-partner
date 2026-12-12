BEGIN;

CREATE TABLE private.matchmaking_settings (
  singleton_id boolean PRIMARY KEY DEFAULT true CHECK (singleton_id),
  payments_enabled boolean NOT NULL DEFAULT false,
  temporary_free_access_enabled boolean NOT NULL DEFAULT true
);

INSERT INTO private.matchmaking_settings (singleton_id) VALUES (true);

ALTER TABLE private.matchmaking_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.matchmaking_settings
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_matchmaking_settings()
RETURNS TABLE (payments_enabled boolean, temporary_free_access_enabled boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'authentication_required';
  END IF;
  RETURN QUERY
  SELECT setting.payments_enabled, setting.temporary_free_access_enabled
  FROM private.matchmaking_settings AS setting
  WHERE setting.singleton_id;
END;
$function$;

CREATE FUNCTION public.admin_set_matchmaking_setting(p_setting text, p_enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_old boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'admin_required';
  END IF;
  IF p_setting IS NULL OR p_setting NOT IN ('payments_enabled', 'temporary_free_access_enabled')
     OR p_enabled IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'matchmaking_setting_invalid';
  END IF;

  SELECT CASE WHEN p_setting = 'payments_enabled'
    THEN setting.payments_enabled ELSE setting.temporary_free_access_enabled END
  INTO STRICT v_old
  FROM private.matchmaking_settings AS setting
  WHERE setting.singleton_id
  FOR UPDATE;

  IF v_old IS DISTINCT FROM p_enabled THEN
    UPDATE private.matchmaking_settings AS setting
    SET payments_enabled = CASE WHEN p_setting = 'payments_enabled'
          THEN p_enabled ELSE setting.payments_enabled END,
        temporary_free_access_enabled = CASE WHEN p_setting = 'temporary_free_access_enabled'
          THEN p_enabled ELSE setting.temporary_free_access_enabled END
    WHERE setting.singleton_id;

    INSERT INTO public.audit_log (
      actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
    ) VALUES (
      auth.uid(), 'admin', 'matchmaking_setting_changed', 'matchmaking_setting',
      auth.uid(), p_setting || CASE WHEN p_enabled THEN '_enabled' ELSE '_disabled' END
    );
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_matchmaking_settings() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.admin_set_matchmaking_setting(text, boolean) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_matchmaking_settings() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_matchmaking_setting(text, boolean) TO authenticated;

CREATE FUNCTION private.member_has_required_matchmaking_consents(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(ARRAY[
      'terms', 'privacy', 'matrimonial_data_processing',
      'approved_profile_visibility', 'final_declaration'
    ]::text[]) AS required(consent_type)
    WHERE NOT EXISTS (
      SELECT 1
      FROM private.consent_active_acceptances AS active
      JOIN public.consent_records AS record
        ON record.id = active.consent_record_id
       AND record.user_id = active.user_id AND record.document_id = active.document_id
      JOIN public.consent_documents AS document ON document.id = active.document_id
      WHERE active.user_id = p_user_id AND document.consent_type = required.consent_type
        AND document.is_current
        AND document.effective_at <= pg_catalog.statement_timestamp()
        AND record.accepted_at >= document.effective_at
        AND NOT EXISTS (
          SELECT 1 FROM public.consent_withdrawals AS withdrawal
          WHERE withdrawal.consent_record_id = record.id AND withdrawal.user_id = p_user_id
        )
    )
  );
$function$;
REVOKE ALL ON FUNCTION private.member_has_required_matchmaking_consents(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.member_discovery_authorized(p_user_id uuid)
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
      JOIN public.profiles AS profile ON profile.user_id = account.id
      JOIN private.matchmaking_settings AS setting ON setting.singleton_id
      WHERE account.id = p_user_id
        AND account.role = 'member'::public.user_role
        AND account.account_status IN ('active'::public.account_status, 'pending'::public.account_status)
        AND account.deleted_at IS NULL
        AND profile.profile_status = 'approved'::public.profile_status
        AND (
          private.is_active_paid_member(account.id)
          OR (setting.temporary_free_access_enabled
              AND private.member_has_required_matchmaking_consents(account.id))
        )
    );
$function$;

CREATE FUNCTION public.current_user_has_matchmaking_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.member_discovery_authorized(auth.uid());
$function$;

REVOKE ALL ON FUNCTION public.current_user_has_matchmaking_access() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_has_matchmaking_access() TO authenticated;

DO $migration$
DECLARE
  v_definition text;
  v_old text := $old$
         v_account_status = 'active'::public.account_status
         AND v_profile_status = 'approved'::public.profile_status
         AND private.is_active_paid_member(v_user_id)
$old$;
  v_new text := $new$
         v_profile_status = 'approved'::public.profile_status
         AND private.member_discovery_authorized(v_user_id)
$new$;
BEGIN
  SELECT pg_catalog.pg_get_functiondef(
    'public.update_own_partner_preferences(smallint,smallint,text[],text[],text[],text,text[],text[],text[],text,text,text)'::regprocedure
  ) INTO v_definition;
  v_definition := pg_catalog.replace(v_definition, E'\r\n', E'\n');
  v_old := pg_catalog.replace(v_old, E'\r\n', E'\n');
  v_new := pg_catalog.replace(v_new, E'\r\n', E'\n');
  IF pg_catalog.strpos(v_definition, v_old) = 0 OR
     pg_catalog.strpos(pg_catalog.replace(v_definition, v_old, ''), v_old) <> 0 THEN
    RAISE EXCEPTION 'Unexpected partner-preferences authorization definition';
  END IF;
  EXECUTE pg_catalog.replace(v_definition, v_old, v_new);
END;
$migration$;

CREATE TABLE private.member_automatic_contact_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT,
  share_email boolean NOT NULL DEFAULT false,
  contact_email text,
  share_phone boolean NOT NULL DEFAULT false,
  consent_version text,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT automatic_contact_consent_valid CHECK (
    (NOT share_email AND NOT share_phone AND consent_version IS NULL)
    OR ((share_email OR share_phone) AND consent_version IS NOT DISTINCT FROM 'automatic-contact-v1')
  ),
  CONSTRAINT automatic_contact_email_valid CHECK (
    (NOT share_email AND contact_email IS NULL)
    OR (share_email AND contact_email IS NOT NULL AND
        contact_email = pg_catalog.btrim(contact_email) AND
        pg_catalog.char_length(contact_email) <= 320 AND
        contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  )
);
ALTER TABLE private.member_automatic_contact_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.member_automatic_contact_preferences
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_own_automatic_contact_preferences()
RETURNS TABLE (share_email boolean, contact_email text, share_phone boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS account
    JOIN auth.users AS auth_user ON auth_user.id = account.id
    WHERE account.id = auth.uid()
      AND account.role = 'member'::public.user_role
      AND account.account_status IN ('pending'::public.account_status, 'active'::public.account_status)
      AND account.deleted_at IS NULL
      AND auth_user.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'automatic_contact_forbidden';
  END IF;
  RETURN QUERY
  SELECT COALESCE(preference.share_email, false), preference.contact_email,
         COALESCE(preference.share_phone, false)
  FROM (SELECT auth.uid() AS user_id) AS owner
  LEFT JOIN private.member_automatic_contact_preferences AS preference
    ON preference.user_id = owner.user_id;
END;
$function$;

CREATE FUNCTION public.set_own_automatic_contact_preferences(
  p_share_email boolean, p_contact_email text, p_share_phone boolean,
  p_acknowledged_version text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text := CASE WHEN p_share_email THEN pg_catalog.btrim(p_contact_email) ELSE NULL END;
BEGIN
  IF v_user_id IS NULL OR p_share_email IS NULL OR p_share_phone IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS account
    JOIN auth.users AS auth_user ON auth_user.id = account.id
    WHERE account.id = v_user_id
      AND account.role = 'member'::public.user_role
      AND account.account_status IN ('pending'::public.account_status, 'active'::public.account_status)
      AND account.deleted_at IS NULL
      AND auth_user.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'automatic_contact_forbidden';
  END IF;
  IF (p_share_email OR p_share_phone)
     AND p_acknowledged_version IS DISTINCT FROM 'automatic-contact-v1' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'automatic_contact_acknowledgement_required';
  END IF;
  IF p_share_email AND (
    v_email IS NULL OR pg_catalog.char_length(v_email) > 320 OR
    v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
    EXISTS (SELECT 1 FROM auth.users AS auth_user WHERE auth_user.id = v_user_id
      AND pg_catalog.lower(auth_user.email) = pg_catalog.lower(v_email))
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'automatic_contact_email_invalid';
  END IF;
  IF p_share_phone AND NOT EXISTS (
    SELECT 1 FROM public.private_contacts AS contact
    WHERE contact.user_id = v_user_id AND contact.verified_phone_e164 IS NOT NULL
      AND contact.verified_phone_e164 = contact.phone_e164
      AND contact.phone_verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'member_contact_phone_unverified';
  END IF;
  INSERT INTO private.member_automatic_contact_preferences (
    user_id, share_email, contact_email, share_phone, consent_version
  ) VALUES (
    v_user_id, p_share_email, v_email, p_share_phone,
    CASE WHEN p_share_email OR p_share_phone THEN p_acknowledged_version ELSE NULL END
  )
  ON CONFLICT (user_id) DO UPDATE SET
    share_email = EXCLUDED.share_email,
    contact_email = EXCLUDED.contact_email,
    share_phone = EXCLUDED.share_phone,
    consent_version = EXCLUDED.consent_version,
    updated_at = pg_catalog.statement_timestamp();

  INSERT INTO public.audit_log (
    actor_user_id, actor_kind, action_type, target_type, target_id, reason_code
  ) VALUES (
    v_user_id, 'member', 'automatic_contact_preferences_changed',
    'member', v_user_id,
    CASE WHEN p_share_email OR p_share_phone THEN 'automatic-contact-v1' ELSE 'withdrawn' END
      || ':' || p_share_email::text || ':' || p_share_phone::text
  );
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_own_automatic_contact_preferences() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.set_own_automatic_contact_preferences(boolean, text, boolean, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_own_automatic_contact_preferences() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_own_automatic_contact_preferences(boolean, text, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_member_shared_contacts(p_conversation_id uuid)
RETURNS TABLE (contact_type text, contact_value text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_automatic_allowed boolean;
BEGIN
  IF p_conversation_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'member_contact_sharing_forbidden';
  END IF;
  SELECT CASE WHEN conversation.participant_a = v_user_id
    THEN conversation.participant_b ELSE conversation.participant_a END
  INTO v_peer_user_id
  FROM private.member_conversations AS conversation
  WHERE conversation.id = p_conversation_id
    AND v_user_id IN (conversation.participant_a, conversation.participant_b);
  IF v_peer_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'member_contact_sharing_forbidden';
  END IF;
  PERFORM private.lock_member_communication_pair(v_user_id, v_peer_user_id);
  IF NOT private.member_conversation_authorized(p_conversation_id, v_user_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'member_contact_sharing_forbidden';
  END IF;
  PERFORM 1 FROM private.member_automatic_contact_preferences AS preference
  WHERE preference.user_id = v_peer_user_id FOR SHARE;
  v_automatic_allowed := private.member_has_required_matchmaking_consents(v_user_id)
    AND private.member_has_required_matchmaking_consents(v_peer_user_id);

  RETURN QUERY
  SELECT 'email'::text, preference.contact_email
  FROM private.member_automatic_contact_preferences AS preference
  WHERE v_automatic_allowed AND preference.user_id = v_peer_user_id AND preference.share_email
    AND preference.consent_version = 'automatic-contact-v1'
    AND NOT EXISTS (
      SELECT 1 FROM auth.users AS auth_user WHERE auth_user.id = preference.user_id
        AND pg_catalog.lower(auth_user.email) = pg_catalog.lower(preference.contact_email)
    )
  UNION
  SELECT 'email'::text, auth_user.email::text
  FROM private.member_contact_sharing_consents AS consent
  JOIN auth.users AS auth_user ON auth_user.id = consent.owner_user_id
  WHERE consent.conversation_id = p_conversation_id
    AND consent.owner_user_id = v_peer_user_id AND consent.recipient_user_id = v_user_id
    AND consent.contact_type = 'email' AND consent.revoked_at IS NULL
    AND auth_user.email IS NOT NULL AND auth_user.email_confirmed_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM private.member_contact_sharing_requests AS request
      WHERE request.conversation_id = p_conversation_id AND request.status = 'accepted'
    )
  UNION
  SELECT 'phone'::text, contact.verified_phone_e164
  FROM public.private_contacts AS contact
  WHERE contact.user_id = v_peer_user_id
    AND contact.verified_phone_e164 IS NOT NULL
    AND contact.verified_phone_e164 = contact.phone_e164
    AND contact.phone_verified_at IS NOT NULL
    AND (
      (v_automatic_allowed AND EXISTS (SELECT 1 FROM private.member_automatic_contact_preferences AS preference
        WHERE preference.user_id = v_peer_user_id AND preference.share_phone
          AND preference.consent_version = 'automatic-contact-v1'))
      OR EXISTS (
        SELECT 1 FROM private.member_contact_sharing_consents AS consent
        WHERE consent.conversation_id = p_conversation_id
          AND consent.owner_user_id = v_peer_user_id AND consent.recipient_user_id = v_user_id
          AND consent.contact_type = 'phone' AND consent.revoked_at IS NULL
          AND EXISTS (
            SELECT 1 FROM private.member_contact_sharing_requests AS request
            WHERE request.conversation_id = p_conversation_id AND request.status = 'accepted'
          )
      )
    );
END;
$function$;

COMMIT;
