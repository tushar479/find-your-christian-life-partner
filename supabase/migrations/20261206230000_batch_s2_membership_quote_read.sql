BEGIN;

CREATE FUNCTION public.get_own_membership_price_quote(p_quote_id uuid)
RETURNS TABLE (
  quote_id uuid,
  user_id uuid,
  country_code text,
  pricing_region text,
  currency text,
  term_months smallint,
  payable_amount_minor bigint,
  pricing_version bigint,
  country_verified boolean,
  expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    quote.id,
    quote.user_id,
    quote.country_code,
    quote.pricing_region,
    quote.currency,
    quote.term_months,
    quote.payable_amount_minor,
    quote.pricing_version,
    quote.country_verified,
    quote.expires_at
  FROM private.membership_price_quotes AS quote
  WHERE quote.id = p_quote_id
    AND quote.user_id = auth.uid()
$function$;

REVOKE ALL ON FUNCTION public.get_own_membership_price_quote(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_own_membership_price_quote(uuid)
  TO authenticated;

COMMENT ON FUNCTION public.get_own_membership_price_quote(uuid) IS
  'Returns an immutable membership price quote only to its authenticated owner. Expired quotes are returned for explicit server-side expiry validation.';

COMMIT;
