-- Keep residence country, state, city, and the origin answer required.
-- Only the optional Indian-origin state/region predicate is removed.
DO $migration$
DECLARE
  v_function_oid oid;
  v_security_definer boolean;
  v_function_config text[];
  v_function_definition text;
  v_updated_definition text;
  v_optional_region_predicate CONSTANT text := $pattern$
[[:space:]]+OR[[:space:]]+\(
[[:space:]]+v_profile\.is_of_indian_origin
[[:space:]]+AND[[:space:]]+\(
[[:space:]]+v_profile\.indian_state_or_region[[:space:]]+IS[[:space:]]+NULL
[[:space:]]+OR[[:space:]]+pg_catalog\.btrim\(v_profile\.indian_state_or_region\)[[:space:]]*=[[:space:]]*''
[[:space:]]+\)
[[:space:]]+\)
$pattern$;
  v_match_count integer;
BEGIN
  SELECT
    proc.oid,
    proc.prosecdef,
    proc.proconfig,
    pg_catalog.pg_get_functiondef(proc.oid)
  INTO
    v_function_oid,
    v_security_definer,
    v_function_config,
    v_function_definition
  FROM pg_catalog.pg_proc AS proc
  WHERE proc.oid =
    'public.submit_profile_for_review()'::regprocedure;

  IF NOT v_security_definer THEN
    RAISE EXCEPTION
      'public.submit_profile_for_review() must remain SECURITY DEFINER';
  END IF;

  SELECT pg_catalog.count(*)::integer
  INTO v_match_count
  FROM pg_catalog.regexp_matches(
    v_function_definition,
    v_optional_region_predicate,
    'g'
  );

  IF v_match_count <> 1 THEN
    RAISE EXCEPTION
      'Expected one Indian-origin state/region predicate in public.submit_profile_for_review(), found %',
      v_match_count;
  END IF;

  v_updated_definition := pg_catalog.regexp_replace(
    v_function_definition,
    v_optional_region_predicate,
    '',
    'g'
  );

  IF pg_catalog.strpos(v_updated_definition, 'v_profile.country_code IS NULL') = 0
     OR pg_catalog.strpos(v_updated_definition, 'v_profile.state_province IS NULL') = 0
     OR pg_catalog.strpos(v_updated_definition, 'v_profile.city IS NULL') = 0
     OR pg_catalog.strpos(v_updated_definition, 'v_profile.is_of_indian_origin IS NULL') = 0
     OR pg_catalog.strpos(v_updated_definition, 'MESSAGE = ''location_incomplete''') = 0
     OR pg_catalog.strpos(v_updated_definition, 'v_profile.indian_state_or_region IS NULL') <> 0
  THEN
    RAISE EXCEPTION
      'The updated submission function did not preserve the required location checks';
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
      'public.submit_profile_for_review() security settings changed';
  END IF;
END;
$migration$;

REVOKE ALL ON FUNCTION public.submit_profile_for_review()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_profile_for_review()
  TO authenticated;
