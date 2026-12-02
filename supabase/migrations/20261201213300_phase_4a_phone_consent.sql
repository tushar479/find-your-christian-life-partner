BEGIN;

ALTER TABLE public.private_contacts
  ADD COLUMN phone_e164 text,
  ADD COLUMN verified_phone_e164 text,
  ADD COLUMN phone_verified_at timestamptz;

ALTER TABLE public.private_contacts
  ADD CONSTRAINT private_contacts_phone_e164_valid
    CHECK (
      phone_e164 IS NULL
      OR (
        phone_e164 ~ '^\+[1-9][0-9]{1,14}$'
        AND phone_country_code IS NOT NULL
        AND phone_number IS NOT NULL
        AND phone_e164 = phone_country_code || phone_number
      )
    ),
  ADD CONSTRAINT private_contacts_verified_phone_e164_valid
    CHECK (
      verified_phone_e164 IS NULL
      OR verified_phone_e164 ~ '^\+[1-9][0-9]{1,14}$'
    ),
  ADD CONSTRAINT private_contacts_phone_verification_pair_valid
    CHECK (
      (verified_phone_e164 IS NULL) = (phone_verified_at IS NULL)
    );

REVOKE INSERT, UPDATE ON TABLE public.private_contacts
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.invalidate_phone_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW.phone_country_code IS DISTINCT FROM OLD.phone_country_code
     OR NEW.phone_number IS DISTINCT FROM OLD.phone_number
     OR NEW.phone_e164 IS DISTINCT FROM OLD.phone_e164
  THEN
    NEW.verified_phone_e164 := NULL;
    NEW.phone_verified_at := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.invalidate_phone_verification()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER private_contacts_invalidate_phone_verification
BEFORE INSERT OR UPDATE OF phone_country_code, phone_number, phone_e164,
  verified_phone_e164, phone_verified_at
ON public.private_contacts
FOR EACH ROW
EXECUTE FUNCTION private.invalidate_phone_verification();

GRANT INSERT (phone_e164)
  ON TABLE public.private_contacts
  TO authenticated;
GRANT UPDATE (phone_e164)
  ON TABLE public.private_contacts
  TO authenticated;
REVOKE INSERT (verified_phone_e164, phone_verified_at)
  ON TABLE public.private_contacts
  FROM authenticated;
REVOKE UPDATE (verified_phone_e164, phone_verified_at)
  ON TABLE public.private_contacts
  FROM authenticated;

CREATE TABLE public.consent_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consent_type text NOT NULL,
  version text NOT NULL,
  content_hash text NOT NULL,
  document_url text NOT NULL,
  effective_at timestamptz NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT consent_documents_type_valid
    CHECK (
      consent_type IN (
        'terms',
        'privacy',
        'matrimonial_data_processing',
        'approved_profile_visibility',
        'final_declaration'
      )
    ),
  CONSTRAINT consent_documents_version_valid
    CHECK (
      version = pg_catalog.btrim(version)
      AND version <> ''
      AND pg_catalog.char_length(version) <= 80
    ),
  CONSTRAINT consent_documents_content_hash_valid
    CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT consent_documents_url_valid
    CHECK (
      document_url = pg_catalog.btrim(document_url)
      AND document_url <> ''
      AND pg_catalog.char_length(document_url) <= 2048
    ),
  CONSTRAINT consent_documents_type_version_unique
    UNIQUE (consent_type, version)
);

CREATE UNIQUE INDEX consent_documents_one_current_per_type
  ON public.consent_documents (consent_type)
  WHERE is_current;

CREATE TABLE public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  document_id uuid NOT NULL
    REFERENCES public.consent_documents (id)
    ON DELETE RESTRICT,
  accepted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT consent_records_id_user_unique
    UNIQUE (id, user_id),
  CONSTRAINT consent_records_id_user_document_unique
    UNIQUE (id, user_id, document_id)
);

CREATE INDEX consent_records_owner_document_idx
  ON public.consent_records (user_id, document_id, accepted_at DESC);

CREATE TABLE private.consent_active_acceptances (
  user_id uuid NOT NULL,
  document_id uuid NOT NULL,
  consent_record_id uuid NOT NULL,
  CONSTRAINT consent_active_acceptances_owner_document_pk
    PRIMARY KEY (user_id, document_id),
  CONSTRAINT consent_active_acceptances_record_unique
    UNIQUE (consent_record_id),
  CONSTRAINT consent_active_acceptances_record_fk
    FOREIGN KEY (consent_record_id, user_id, document_id)
    REFERENCES public.consent_records (id, user_id, document_id)
    ON DELETE RESTRICT
);

ALTER TABLE private.consent_active_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE private.consent_active_acceptances
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.consent_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consent_record_id uuid NOT NULL,
  user_id uuid NOT NULL,
  withdrawn_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT consent_withdrawals_owner_record_fk
    FOREIGN KEY (consent_record_id, user_id)
    REFERENCES public.consent_records (id, user_id)
    ON DELETE RESTRICT,
  CONSTRAINT consent_withdrawals_one_per_acceptance
    UNIQUE (consent_record_id)
);

CREATE INDEX consent_withdrawals_owner_idx
  ON public.consent_withdrawals (user_id, withdrawn_at DESC);

ALTER TABLE public.consent_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_withdrawals ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.consent_documents,
  public.consent_records,
  public.consent_withdrawals
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE
  public.consent_documents,
  public.consent_records,
  public.consent_withdrawals
FROM service_role;

GRANT SELECT ON TABLE public.consent_documents TO authenticated;
GRANT SELECT ON TABLE public.consent_records TO authenticated;
GRANT SELECT ON TABLE public.consent_withdrawals TO authenticated;

CREATE POLICY consent_documents_select_authenticated
ON public.consent_documents
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY consent_records_select_own
ON public.consent_records
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY consent_withdrawals_select_own
ON public.consent_withdrawals
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.accept_current_consent(p_document_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_record_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  PERFORM 1
  FROM public.consent_documents AS document
  WHERE document.id = p_document_id
    AND document.is_current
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

CREATE FUNCTION public.withdraw_own_consent(p_consent_record_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_document_id uuid;
  v_withdrawal_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  SELECT record.document_id
  INTO v_document_id
  FROM public.consent_records AS record
  WHERE record.id = p_consent_record_id
    AND record.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'consent_record_not_found';
  END IF;

  PERFORM 1
  FROM public.consent_documents AS document
  WHERE document.id = v_document_id
  FOR UPDATE;

  PERFORM 1
  FROM public.consent_records AS record
  WHERE record.id = p_consent_record_id
    AND record.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'consent_record_not_found';
  END IF;

  INSERT INTO public.consent_withdrawals (consent_record_id, user_id)
  VALUES (p_consent_record_id, v_user_id)
  ON CONFLICT (consent_record_id) DO NOTHING;

  DELETE FROM private.consent_active_acceptances AS active
  WHERE active.user_id = v_user_id
    AND active.document_id = v_document_id
    AND active.consent_record_id = p_consent_record_id;

  SELECT withdrawal.id
  INTO v_withdrawal_id
  FROM public.consent_withdrawals AS withdrawal
  WHERE withdrawal.consent_record_id = p_consent_record_id;

  RETURN v_withdrawal_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.withdraw_own_consent(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_own_consent(uuid)
  TO authenticated;

COMMENT ON COLUMN public.private_contacts.phone_e164 IS
  'Canonical current phone in E.164 form; maintained with the member phone fields.';
COMMENT ON COLUMN public.private_contacts.verified_phone_e164 IS
  'Private phone snapshot verified by a trusted server-side OTP provider flow.';
COMMENT ON TABLE public.consent_records IS
  'Immutable member acceptance evidence for a specific versioned consent document.';
COMMENT ON TABLE public.consent_withdrawals IS
  'Append-only withdrawal events; historic consent acceptance rows are never edited.';

COMMIT;
