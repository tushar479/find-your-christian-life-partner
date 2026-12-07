BEGIN;

CREATE TABLE private.iso_3166_1_alpha2 (
  country_code text PRIMARY KEY,
  CONSTRAINT iso_3166_1_alpha2_code_valid
    CHECK (country_code ~ '^[A-Z]{2}$')
);

ALTER TABLE private.iso_3166_1_alpha2 ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.iso_3166_1_alpha2
  FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO private.iso_3166_1_alpha2 (country_code)
VALUES
  ('AF'), ('AX'), ('AL'), ('DZ'), ('AS'), ('AD'), ('AO'), ('AI'), ('AQ'), ('AG'),
  ('AR'), ('AM'), ('AW'), ('AU'), ('AT'), ('AZ'), ('BS'), ('BH'), ('BD'), ('BB'),
  ('BY'), ('BE'), ('BZ'), ('BJ'), ('BM'), ('BT'), ('BO'), ('BA'), ('BW'), ('BV'),
  ('BR'), ('IO'), ('VG'), ('BN'), ('BG'), ('BF'), ('BI'), ('KH'), ('CM'), ('CA'),
  ('CV'), ('BQ'), ('KY'), ('CF'), ('TD'), ('CL'), ('CN'), ('CX'), ('CC'), ('CO'),
  ('KM'), ('CG'), ('CD'), ('CK'), ('CR'), ('CI'), ('HR'), ('CU'), ('CW'), ('CY'),
  ('CZ'), ('DK'), ('DJ'), ('DM'), ('DO'), ('EC'), ('EG'), ('SV'), ('GQ'), ('ER'),
  ('EE'), ('SZ'), ('ET'), ('FK'), ('FO'), ('FJ'), ('FI'), ('FR'), ('GF'), ('PF'),
  ('TF'), ('GA'), ('GM'), ('GE'), ('DE'), ('GH'), ('GI'), ('GR'), ('GL'), ('GD'),
  ('GP'), ('GU'), ('GT'), ('GG'), ('GN'), ('GW'), ('GY'), ('HT'), ('HM'), ('HN'),
  ('HK'), ('HU'), ('IS'), ('IN'), ('ID'), ('IR'), ('IQ'), ('IE'), ('IM'), ('IL'),
  ('IT'), ('JM'), ('JP'), ('JE'), ('JO'), ('KZ'), ('KE'), ('KI'), ('KW'), ('KG'),
  ('LA'), ('LV'), ('LB'), ('LS'), ('LR'), ('LY'), ('LI'), ('LT'), ('LU'), ('MO'),
  ('MG'), ('MW'), ('MY'), ('MV'), ('ML'), ('MT'), ('MH'), ('MQ'), ('MR'), ('MU'),
  ('YT'), ('MX'), ('FM'), ('MD'), ('MC'), ('MN'), ('ME'), ('MS'), ('MA'), ('MZ'),
  ('MM'), ('NA'), ('NR'), ('NP'), ('NL'), ('NC'), ('NZ'), ('NI'), ('NE'), ('NG'),
  ('NU'), ('NF'), ('KP'), ('MK'), ('MP'), ('NO'), ('OM'), ('PK'), ('PW'), ('PS'),
  ('PA'), ('PG'), ('PY'), ('PE'), ('PH'), ('PN'), ('PL'), ('PT'), ('PR'), ('QA'),
  ('RE'), ('RO'), ('RU'), ('RW'), ('WS'), ('SM'), ('ST'), ('SA'), ('SN'), ('RS'),
  ('SC'), ('SL'), ('SG'), ('SX'), ('SK'), ('SI'), ('SB'), ('SO'), ('ZA'), ('GS'),
  ('KR'), ('SS'), ('ES'), ('LK'), ('BL'), ('SH'), ('KN'), ('LC'), ('MF'), ('PM'),
  ('VC'), ('SD'), ('SR'), ('SJ'), ('SE'), ('CH'), ('SY'), ('TW'), ('TJ'), ('TZ'),
  ('TH'), ('TL'), ('TG'), ('TK'), ('TO'), ('TT'), ('TN'), ('TR'), ('TM'), ('TC'),
  ('TV'), ('UM'), ('VI'), ('UG'), ('UA'), ('AE'), ('GB'), ('US'), ('UY'), ('UZ'),
  ('VU'), ('VA'), ('VE'), ('VN'), ('WF'), ('EH'), ('YE'), ('ZM'), ('ZW');

COMMENT ON TABLE private.iso_3166_1_alpha2 IS
  'Static allowlist of assigned ISO 3166-1 alpha-2 country codes.';

CREATE TABLE private.membership_pricing_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_code text NOT NULL,
  region_country_code text GENERATED ALWAYS AS (
    CASE WHEN region_code = 'DEFAULT' THEN NULL ELSE region_code END
  ) STORED,
  currency text NOT NULL,
  term_months smallint NOT NULL DEFAULT 12,
  annual_price_minor bigint NOT NULL,
  enabled boolean NOT NULL,
  effective_from timestamptz NOT NULL,
  effective_until timestamptz,
  pricing_version bigint NOT NULL,
  discount_type text,
  discount_value bigint,
  created_by uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT membership_pricing_region_code_valid
    CHECK (
      region_code = 'DEFAULT'
      OR region_code ~ '^[A-Z]{2}$'
    ),
  CONSTRAINT membership_pricing_region_country_fk
    FOREIGN KEY (region_country_code)
    REFERENCES private.iso_3166_1_alpha2 (country_code),
  CONSTRAINT membership_pricing_region_currency_valid
    CHECK (
      (region_code = 'DEFAULT' AND currency = 'USD')
      OR (region_code = 'IN' AND currency = 'INR')
      OR (region_code = 'CA' AND currency = 'CAD')
      OR (
        region_code = 'US'
        AND currency = 'USD'
      )
      OR (
        region_code NOT IN ('DEFAULT', 'IN', 'CA', 'US')
        AND region_code ~ '^[A-Z]{2}$'
        AND currency = 'USD'
      )
    ),
  CONSTRAINT membership_pricing_currency_valid
    CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT membership_pricing_amount_positive
    CHECK (annual_price_minor > 0),
  CONSTRAINT membership_pricing_term_is_annual
    CHECK (term_months = 12),
  CONSTRAINT membership_pricing_version_positive
    CHECK (pricing_version > 0),
  CONSTRAINT membership_pricing_window_valid
    CHECK (
      effective_until IS NULL
      OR effective_until > effective_from
    ),
  CONSTRAINT membership_pricing_discount_valid
    CHECK (
      (discount_type IS NULL AND discount_value IS NULL)
      OR (
        discount_type IS NOT NULL
        AND discount_value IS NOT NULL
        AND (
          (
            discount_type = 'fixed_minor'
            AND discount_value >= 0
            AND discount_value < annual_price_minor
          )
          OR (
            discount_type = 'basis_points'
            AND discount_value >= 0
            AND discount_value < 10000
          )
        )
      )
    ),
  CONSTRAINT membership_pricing_region_version_unique
    UNIQUE (region_code, pricing_version),
  CONSTRAINT membership_pricing_region_start_unique
    UNIQUE (region_code, effective_from)
);

ALTER TABLE private.membership_pricing_versions ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.membership_pricing_versions
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE private.membership_pricing_versions IS
  'Append-only annual membership price versions. Historical amounts and terms are immutable; an open window may only be closed once by an authorized admin pricing RPC.';

CREATE TABLE private.membership_price_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES public.users (id)
    ON DELETE RESTRICT,
  pricing_version_id uuid NOT NULL
    REFERENCES private.membership_pricing_versions (id)
    ON DELETE RESTRICT,
  country_code text NOT NULL,
  pricing_region text NOT NULL,
  pricing_region_country_code text GENERATED ALWAYS AS (
    CASE WHEN pricing_region = 'DEFAULT' THEN NULL ELSE pricing_region END
  ) STORED,
  currency text NOT NULL,
  term_months smallint NOT NULL,
  base_amount_minor bigint NOT NULL,
  discount_type text,
  discount_value bigint,
  discount_amount_minor bigint NOT NULL,
  payable_amount_minor bigint NOT NULL,
  pricing_version bigint NOT NULL,
  country_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  CONSTRAINT membership_price_quote_country_valid
    CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT membership_price_quote_country_fk
    FOREIGN KEY (country_code)
    REFERENCES private.iso_3166_1_alpha2 (country_code),
  CONSTRAINT membership_price_quote_pricing_region_valid
    CHECK (
      pricing_region = 'DEFAULT'
      OR pricing_region ~ '^[A-Z]{2}$'
    ),
  CONSTRAINT membership_price_quote_pricing_region_country_fk
    FOREIGN KEY (pricing_region_country_code)
    REFERENCES private.iso_3166_1_alpha2 (country_code),
  CONSTRAINT membership_price_quote_currency_valid
    CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT membership_price_quote_region_currency_valid
    CHECK (
      (
        pricing_region = 'DEFAULT'
        AND country_code NOT IN ('IN', 'CA', 'US')
        AND currency = 'USD'
      )
      OR (
        pricing_region = country_code
        AND (
          (country_code = 'IN' AND currency = 'INR')
          OR (country_code = 'CA' AND currency = 'CAD')
          OR (country_code = 'US' AND currency = 'USD')
          OR (
            country_code NOT IN ('IN', 'CA', 'US')
            AND currency = 'USD'
          )
        )
      )
    ),
  CONSTRAINT membership_price_quote_term_is_annual
    CHECK (term_months = 12),
  CONSTRAINT membership_price_quote_amounts_valid
    CHECK (
      base_amount_minor > 0
      AND discount_amount_minor >= 0
      AND payable_amount_minor > 0
      AND payable_amount_minor = base_amount_minor - discount_amount_minor
    ),
  CONSTRAINT membership_price_quote_discount_valid
    CHECK (
      (
        discount_type IS NULL
        AND discount_value IS NULL
        AND discount_amount_minor = 0
      )
      OR (
        discount_type IS NOT NULL
        AND discount_value IS NOT NULL
        AND (
          (
            discount_type = 'fixed_minor'
            AND discount_value >= 0
            AND discount_value < base_amount_minor
            AND discount_amount_minor = discount_value
          )
          OR (
            discount_type = 'basis_points'
            AND discount_value >= 0
            AND discount_value < 10000
            AND discount_amount_minor = pg_catalog.floor(
              base_amount_minor::numeric * discount_value::numeric / 10000
            )::bigint
          )
        )
      )
    ),
  CONSTRAINT membership_price_quote_expiry_valid
    CHECK (expires_at = created_at + INTERVAL '15 minutes'),
  CONSTRAINT membership_price_quote_version_positive
    CHECK (pricing_version > 0),
  CONSTRAINT membership_price_quote_country_unverified
    CHECK (country_verified = false)
);

ALTER TABLE private.membership_price_quotes ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.membership_price_quotes
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE private.membership_price_quotes IS
  'Immutable, owner-bound 15-minute price quote snapshots. Country remains provisional until a future checkout verifies billing-country eligibility.';

CREATE FUNCTION private.validate_membership_pricing_window()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'membership-pricing:' || NEW.region_code,
      0
    )
  );

  IF EXISTS (
    SELECT 1
    FROM private.membership_pricing_versions AS existing
    WHERE existing.region_code = NEW.region_code
      AND existing.id IS DISTINCT FROM NEW.id
      AND pg_catalog.tstzrange(
        existing.effective_from,
        COALESCE(existing.effective_until, 'infinity'::timestamptz),
        '[)'
      ) && pg_catalog.tstzrange(
        NEW.effective_from,
        COALESCE(NEW.effective_until, 'infinity'::timestamptz),
        '[)'
      )
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_window_overlap';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.validate_membership_pricing_window()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER membership_pricing_versions_validate_window
BEFORE INSERT OR UPDATE OF region_code, effective_from, effective_until
ON private.membership_pricing_versions
FOR EACH ROW
EXECUTE FUNCTION private.validate_membership_pricing_window();

CREATE FUNCTION private.protect_membership_pricing_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_history_immutable';
  END IF;

  IF v_actor_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_required';
  END IF;

  IF OLD.effective_until IS NOT NULL
     OR NEW.effective_until IS NULL
     OR NEW.effective_until < pg_catalog.statement_timestamp()
     OR NEW.effective_until <= OLD.effective_from
     OR OLD.id IS DISTINCT FROM NEW.id
     OR OLD.region_code IS DISTINCT FROM NEW.region_code
     OR OLD.currency IS DISTINCT FROM NEW.currency
     OR OLD.annual_price_minor IS DISTINCT FROM NEW.annual_price_minor
     OR OLD.enabled IS DISTINCT FROM NEW.enabled
     OR OLD.effective_from IS DISTINCT FROM NEW.effective_from
     OR OLD.pricing_version IS DISTINCT FROM NEW.pricing_version
     OR OLD.discount_type IS DISTINCT FROM NEW.discount_type
     OR OLD.discount_value IS DISTINCT FROM NEW.discount_value
     OR OLD.created_by IS DISTINCT FROM NEW.created_by
     OR OLD.created_at IS DISTINCT FROM NEW.created_at
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_history_immutable';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.protect_membership_pricing_history()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER membership_pricing_versions_protect_history
BEFORE UPDATE OR DELETE ON private.membership_pricing_versions
FOR EACH ROW
EXECUTE FUNCTION private.protect_membership_pricing_history();

CREATE FUNCTION private.prevent_membership_price_quote_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = 'membership_price_quote_immutable';
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_membership_price_quote_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER membership_price_quotes_reject_mutation
BEFORE UPDATE OR DELETE ON private.membership_price_quotes
FOR EACH ROW
EXECUTE FUNCTION private.prevent_membership_price_quote_mutation();

CREATE FUNCTION public.admin_create_membership_pricing_version(
  p_region_code text,
  p_currency text,
  p_annual_price_minor bigint,
  p_enabled boolean,
  p_effective_from timestamptz,
  p_effective_until timestamptz DEFAULT NULL,
  p_discount_type text DEFAULT NULL,
  p_discount_value bigint DEFAULT NULL,
  p_reason_code text DEFAULT NULL
)
RETURNS TABLE (
  pricing_id uuid,
  pricing_version bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_previous private.membership_pricing_versions%ROWTYPE;
  v_pricing_id uuid;
  v_pricing_version bigint;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_required';
  END IF;

  IF p_region_code IS NULL
     OR (
       p_region_code <> 'DEFAULT'
       AND NOT EXISTS (
         SELECT 1
         FROM private.iso_3166_1_alpha2 AS country
         WHERE country.country_code = p_region_code
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_region_invalid';
  END IF;

  IF p_currency IS NULL
     OR p_currency !~ '^[A-Z]{3}$'
     OR NOT (
       (p_region_code = 'DEFAULT' AND p_currency = 'USD')
       OR (p_region_code = 'IN' AND p_currency = 'INR')
       OR (p_region_code = 'CA' AND p_currency = 'CAD')
       OR (
         p_region_code NOT IN ('DEFAULT', 'IN', 'CA', 'US')
         AND p_currency = 'USD'
       )
       OR (p_region_code = 'US' AND p_currency = 'USD')
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_currency_country_mismatch';
  END IF;

  IF p_annual_price_minor IS NULL OR p_annual_price_minor <= 0 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_price_invalid';
  END IF;

  IF p_enabled IS NULL
     OR p_effective_from IS NULL
     OR p_effective_from < v_now
     OR (
       p_effective_until IS NOT NULL
       AND p_effective_until <= p_effective_from
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_window_invalid';
  END IF;

  IF (p_discount_type IS NULL) IS DISTINCT FROM
     (p_discount_value IS NULL)
     OR (
       p_discount_type IS NOT NULL
       AND p_discount_type NOT IN ('fixed_minor', 'basis_points')
     )
     OR (
       p_discount_type = 'fixed_minor'
       AND (
         p_discount_value < 0
         OR p_discount_value >= p_annual_price_minor
       )
     )
     OR (
       p_discount_type = 'basis_points'
       AND (
         p_discount_value < 0
         OR p_discount_value >= 10000
       )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_discount_invalid';
  END IF;

  IF p_reason_code IS NOT NULL
     AND (
       p_reason_code <> pg_catalog.btrim(p_reason_code)
       OR p_reason_code = ''
       OR pg_catalog.char_length(p_reason_code) > 80
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_reason_invalid';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'membership-pricing:' || p_region_code,
      0
    )
  );

  SELECT price.*
  INTO v_previous
  FROM private.membership_pricing_versions AS price
  WHERE price.region_code = p_region_code
  ORDER BY price.pricing_version DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF p_effective_from <= v_previous.effective_from THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_pricing_version_not_chronological';
    END IF;

    IF v_previous.effective_until IS NULL THEN
      UPDATE private.membership_pricing_versions AS price
      SET effective_until = p_effective_from
      WHERE price.id = v_previous.id;

      INSERT INTO public.audit_log (
        actor_user_id,
        actor_kind,
        action_type,
        target_type,
        target_id,
        reason_code
      )
      VALUES (
        v_actor_id,
        'admin',
        'membership_pricing_window_closed',
        'membership_pricing',
        v_previous.id,
        p_reason_code
      );
    ELSIF v_previous.effective_until IS DISTINCT FROM p_effective_from THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_pricing_windows_must_be_contiguous';
    END IF;
  END IF;

  SELECT COALESCE(pg_catalog.max(price.pricing_version), 0) + 1
  INTO v_pricing_version
  FROM private.membership_pricing_versions AS price
  WHERE price.region_code = p_region_code;

  INSERT INTO private.membership_pricing_versions (
    region_code,
    currency,
    annual_price_minor,
    enabled,
    effective_from,
    effective_until,
    pricing_version,
    discount_type,
    discount_value,
    created_by
  )
  VALUES (
    p_region_code,
    p_currency,
    p_annual_price_minor,
    p_enabled,
    p_effective_from,
    p_effective_until,
    v_pricing_version,
    p_discount_type,
    p_discount_value,
    v_actor_id
  )
  RETURNING id INTO v_pricing_id;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code
  )
  VALUES (
    v_actor_id,
    'admin',
    'membership_pricing_version_created',
    'membership_pricing',
    v_pricing_id,
    p_reason_code
  );

  RETURN QUERY
  SELECT v_pricing_id, v_pricing_version;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_create_membership_pricing_version(
  text,
  text,
  bigint,
  boolean,
  timestamptz,
  timestamptz,
  text,
  bigint,
  text
)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_create_membership_pricing_version(
  text,
  text,
  bigint,
  boolean,
  timestamptz,
  timestamptz,
  text,
  bigint,
  text
)
  TO authenticated;

CREATE FUNCTION public.admin_list_membership_pricing_history(
  p_region_code text DEFAULT NULL
)
RETURNS TABLE (
  pricing_id uuid,
  region_code text,
  currency text,
  term_months smallint,
  annual_price_minor bigint,
  enabled boolean,
  effective_from timestamptz,
  effective_until timestamptz,
  pricing_version bigint,
  discount_type text,
  discount_value bigint,
  created_by uuid,
  created_at timestamptz,
  last_audit_action text,
  last_audit_reason text,
  last_audit_actor uuid,
  last_audit_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_required';
  END IF;

  IF p_region_code IS NOT NULL
     AND p_region_code <> 'DEFAULT'
     AND NOT EXISTS (
       SELECT 1
       FROM private.iso_3166_1_alpha2 AS country
       WHERE country.country_code = p_region_code
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_pricing_region_invalid';
  END IF;

  RETURN QUERY
  SELECT
    price.id,
    price.region_code,
    price.currency,
    price.term_months,
    price.annual_price_minor,
    price.enabled,
    price.effective_from,
    price.effective_until,
    price.pricing_version,
    price.discount_type,
    price.discount_value,
    price.created_by,
    price.created_at,
    audit.action_type,
    audit.reason_code,
    audit.actor_user_id,
    audit.created_at
  FROM private.membership_pricing_versions AS price
  LEFT JOIN LATERAL (
    SELECT
      log.action_type,
      log.reason_code,
      log.actor_user_id,
      log.created_at
    FROM public.audit_log AS log
    WHERE log.target_type = 'membership_pricing'
      AND log.target_id = price.id
    ORDER BY log.created_at DESC, log.id DESC
    LIMIT 1
  ) AS audit ON true
  WHERE p_region_code IS NULL OR price.region_code = p_region_code
  ORDER BY price.region_code, price.pricing_version DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_list_membership_pricing_history(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_membership_pricing_history(text)
  TO authenticated;

CREATE FUNCTION public.get_membership_quote(p_country_code text)
RETURNS TABLE (
  quote_id uuid,
  country_code text,
  pricing_region text,
  currency text,
  term_months smallint,
  base_amount_minor bigint,
  discount_type text,
  discount_value bigint,
  discount_amount_minor bigint,
  payable_amount_minor bigint,
  pricing_version bigint,
  country_verified boolean,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_account_status public.account_status;
  v_profile_status public.profile_status;
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_price private.membership_pricing_versions%ROWTYPE;
  v_has_prior_regional_price boolean;
  v_discount_amount_minor bigint := 0;
  v_payable_amount_minor bigint;
  v_quote_id uuid;
  v_expires_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'authentication_required';
  END IF;

  SELECT account.role, account.account_status
  INTO v_role, v_account_status
  FROM public.users AS account
  WHERE account.id = v_user_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_found';
  END IF;

  IF v_role IS DISTINCT FROM 'member'::public.user_role THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_role_required';
  END IF;

  IF v_account_status IS DISTINCT FROM 'pending'::public.account_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'account_not_eligible_for_payment';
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
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_found';
  END IF;

  IF v_profile_status IS DISTINCT FROM 'approved'::public.profile_status THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'profile_not_approved';
  END IF;

  IF p_country_code IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM private.iso_3166_1_alpha2 AS country
       WHERE country.country_code = p_country_code
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_country_invalid';
  END IF;

  SELECT price.*
  INTO v_price
  FROM private.membership_pricing_versions AS price
  WHERE price.region_code = p_country_code
    AND price.effective_from <= v_now
    AND (
      price.effective_until IS NULL
      OR price.effective_until > v_now
    )
  ORDER BY price.pricing_version DESC
  LIMIT 1
  FOR SHARE;

  IF FOUND THEN
    IF NOT v_price.enabled THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_regional_pricing_disabled';
    END IF;
  ELSE
    IF p_country_code IN ('IN', 'CA', 'US') THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_regional_pricing_unavailable';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM private.membership_pricing_versions AS price
      WHERE price.region_code = p_country_code
        AND price.effective_from <= v_now
    )
    INTO v_has_prior_regional_price;

    IF v_has_prior_regional_price THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_regional_pricing_unavailable';
    END IF;

    SELECT price.*
    INTO v_price
    FROM private.membership_pricing_versions AS price
    WHERE price.region_code = 'DEFAULT'
      AND price.effective_from <= v_now
      AND (
        price.effective_until IS NULL
        OR price.effective_until > v_now
      )
    ORDER BY price.pricing_version DESC
    LIMIT 1
    FOR SHARE;

    IF NOT FOUND OR NOT v_price.enabled THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'membership_default_pricing_unavailable';
    END IF;
  END IF;

  IF v_price.discount_type = 'fixed_minor' THEN
    v_discount_amount_minor := v_price.discount_value;
  ELSIF v_price.discount_type = 'basis_points' THEN
    v_discount_amount_minor := pg_catalog.floor(
      v_price.annual_price_minor::numeric
      * v_price.discount_value::numeric
      / 10000
    )::bigint;
  END IF;

  v_payable_amount_minor :=
    v_price.annual_price_minor - v_discount_amount_minor;

  IF v_payable_amount_minor <= 0 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'membership_payable_amount_invalid';
  END IF;

  v_expires_at := v_now + INTERVAL '15 minutes';

  INSERT INTO private.membership_price_quotes (
    user_id,
    pricing_version_id,
    country_code,
    pricing_region,
    currency,
    term_months,
    base_amount_minor,
    discount_type,
    discount_value,
    discount_amount_minor,
    payable_amount_minor,
    pricing_version,
    country_verified,
    created_at,
    expires_at
  )
  VALUES (
    v_user_id,
    v_price.id,
    p_country_code,
    v_price.region_code,
    v_price.currency,
    v_price.term_months,
    v_price.annual_price_minor,
    v_price.discount_type,
    v_price.discount_value,
    v_discount_amount_minor,
    v_payable_amount_minor,
    v_price.pricing_version,
    false,
    v_now,
    v_expires_at
  )
  RETURNING id INTO v_quote_id;

  RETURN QUERY
  SELECT
    v_quote_id,
    p_country_code,
    v_price.region_code,
    v_price.currency,
    v_price.term_months,
    v_price.annual_price_minor,
    v_price.discount_type,
    v_price.discount_value,
    v_discount_amount_minor,
    v_payable_amount_minor,
    v_price.pricing_version,
    false,
    v_expires_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_membership_quote(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_membership_quote(text)
  TO authenticated;

COMMENT ON FUNCTION public.admin_create_membership_pricing_version(
  text,
  text,
  bigint,
  boolean,
  timestamptz,
  timestamptz,
  text,
  bigint,
  text
) IS
  'Creates an audited regional annual pricing version. Pricing windows are serialized per region and cannot overlap.';

COMMENT ON FUNCTION public.admin_list_membership_pricing_history(text) IS
  'Returns regional pricing versions and linked audit metadata to admins only.';

COMMENT ON FUNCTION public.get_membership_quote(text) IS
  'Persists a 15-minute provisional country price quote for a confirmed, approved member with a pending account. Does not create payment or membership records.';

COMMIT;
