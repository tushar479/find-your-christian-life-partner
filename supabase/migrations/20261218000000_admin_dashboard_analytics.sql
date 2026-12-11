BEGIN;

CREATE FUNCTION public.admin_get_dashboard_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_result jsonb;
BEGIN
  IF v_actor_id IS NULL
     OR private.f3_active_admin(v_actor_id) IS DISTINCT FROM true
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_access_required';
  END IF;

  WITH member_accounts AS (
    SELECT account.id, account.account_status, account.created_at
    FROM public.users AS account
    WHERE account.role = 'member'::public.user_role
  ),
  member_metrics AS (
    SELECT
      pg_catalog.count(*) AS total_registered,
      pg_catalog.count(*) FILTER (
        WHERE account.account_status = 'active'::public.account_status
      ) AS active_accounts,
      pg_catalog.count(*) FILTER (
        WHERE account.account_status = 'suspended'::public.account_status
      ) AS suspended_members,
      pg_catalog.count(*) FILTER (
        WHERE account.account_status = 'deletion_requested'::public.account_status
      ) AS deletion_requests,
      pg_catalog.count(*) FILTER (
        WHERE account.account_status = 'deleted'::public.account_status
      ) AS deleted_accounts
    FROM member_accounts AS account
  ),
  registration_metrics AS (
    SELECT
      pg_catalog.count(*) FILTER (
        WHERE account.created_at >= v_now - INTERVAL '7 days'
          AND account.created_at <= v_now
      ) AS registrations_last_7_days,
      pg_catalog.count(*) FILTER (
        WHERE account.created_at >= v_now - INTERVAL '30 days'
          AND account.created_at <= v_now
      ) AS registrations_last_30_days
    FROM member_accounts AS account
  ),
  pending_profile_metrics AS (
    SELECT pg_catalog.count(*) AS pending_profile_approval
    FROM public.profiles AS profile
    JOIN member_accounts AS account
      ON account.id = profile.user_id
    WHERE profile.profile_status = 'under_review'::public.profile_status
      AND account.account_status <> 'deleted'::public.account_status
  ),
  latest_memberships AS (
    SELECT DISTINCT ON (membership.user_id)
      membership.user_id,
      membership.starts_at,
      membership.expires_at
    FROM private.memberships AS membership
    JOIN member_accounts AS account
      ON account.id = membership.user_id
    ORDER BY
      membership.user_id,
      membership.starts_at DESC,
      membership.id DESC
  ),
  membership_metrics AS (
    SELECT
      (
        SELECT pg_catalog.count(DISTINCT account.id)
        FROM member_accounts AS account
        WHERE private.is_active_paid_member(account.id)
      ) AS active_paid_memberships,
      pg_catalog.count(*) FILTER (
        WHERE membership.expires_at <= v_now
      ) AS expired_memberships,
      (
        SELECT pg_catalog.count(DISTINCT membership.user_id)
        FROM private.memberships AS membership
        JOIN member_accounts AS account
          ON account.id = membership.user_id
        WHERE membership.starts_at <= v_now
          AND membership.expires_at > v_now
          AND membership.expires_at <= v_now + INTERVAL '30 days'
          AND private.is_active_paid_member(account.id)
      ) AS expiring_within_30_days
    FROM latest_memberships AS membership
  ),
  payment_metrics AS (
    SELECT pg_catalog.count(DISTINCT payment.id) FILTER (
      WHERE payment.paid_at IS NOT NULL
        AND payment.provider_payment_id IS NOT NULL
        AND payment.status IN (
          'paid',
          'refunded',
          'partially_refunded',
          'disputed'
        )
    ) AS successful_payments
    FROM public.payments AS payment
    JOIN member_accounts AS account
      ON account.id = payment.user_id
  ),
  gross_collections AS (
    SELECT COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'currency', totals.currency,
          'amount_minor', totals.amount_minor::text
        )
        ORDER BY totals.currency
      ),
      '[]'::jsonb
    ) AS by_currency
    FROM (
      SELECT payment.currency, pg_catalog.sum(payment.amount_minor) AS amount_minor
      FROM public.payments AS payment
      JOIN member_accounts AS account
        ON account.id = payment.user_id
      WHERE payment.payment_type = 'membership'
        AND payment.paid_at IS NOT NULL
        AND payment.provider_payment_id IS NOT NULL
        AND payment.status IN (
          'paid',
          'refunded',
          'partially_refunded',
          'disputed'
        )
      GROUP BY payment.currency
    ) AS totals
  ),
  refund_totals AS (
    SELECT COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'currency', totals.currency,
          'amount_minor', totals.amount_minor::text
        )
        ORDER BY totals.currency
      ),
      '[]'::jsonb
    ) AS by_currency
    FROM (
      SELECT payment.currency, pg_catalog.sum(refund.amount_minor) AS amount_minor
      FROM public.payment_refunds AS refund
      JOIN public.payments AS payment
        ON payment.id = refund.payment_id
      JOIN member_accounts AS account
        ON account.id = payment.user_id
      WHERE refund.status = 'succeeded'
        AND payment.paid_at IS NOT NULL
        AND payment.provider_payment_id IS NOT NULL
      GROUP BY payment.currency
    ) AS totals
  ),
  pending_country_reviews AS (
    SELECT pg_catalog.count(DISTINCT payment.id) AS pending_reviews
    FROM public.payments AS payment
    JOIN member_accounts AS account
      ON account.id = payment.user_id
    JOIN private.membership_price_quotes AS quote
      ON quote.id = payment.membership_price_quote_id
    LEFT JOIN private.payment_country_mismatch_reviews AS review
      ON review.payment_id = payment.id
    WHERE payment.provider_billing_country_verified_at IS NOT NULL
      AND payment.provider_billing_country IS NOT NULL
      AND quote.country_code IS DISTINCT FROM payment.provider_billing_country
      AND COALESCE(review.review_status, 'pending') = 'pending'
  )
  SELECT pg_catalog.jsonb_build_object(
    'members',
    pg_catalog.jsonb_build_object(
      'total_registered', member_metrics.total_registered::text,
      'active_accounts', member_metrics.active_accounts::text,
      'active_paid_members', membership_metrics.active_paid_memberships::text,
      'pending_profile_approval', pending_profile_metrics.pending_profile_approval::text,
      'suspended_members', member_metrics.suspended_members::text,
      'deletion_requests', member_metrics.deletion_requests::text,
      'deleted_accounts', member_metrics.deleted_accounts::text,
      'registrations_last_7_days', registration_metrics.registrations_last_7_days::text,
      'registrations_last_30_days', registration_metrics.registrations_last_30_days::text
    ),
    'memberships',
    pg_catalog.jsonb_build_object(
      'active_paid_memberships', membership_metrics.active_paid_memberships::text,
      'expired_memberships', membership_metrics.expired_memberships::text,
      'expiring_within_30_days', membership_metrics.expiring_within_30_days::text
    ),
    'payments',
    pg_catalog.jsonb_build_object(
      'successful_payments', payment_metrics.successful_payments::text,
      'gross_successful_membership_collections', gross_collections.by_currency,
      'recorded_refunds', refund_totals.by_currency,
      'pending_country_mismatch_reviews', pending_country_reviews.pending_reviews::text
    )
  )
  INTO v_result
  FROM member_metrics
  CROSS JOIN registration_metrics
  CROSS JOIN pending_profile_metrics
  CROSS JOIN membership_metrics
  CROSS JOIN payment_metrics
  CROSS JOIN gross_collections
  CROSS JOIN refund_totals
  CROSS JOIN pending_country_reviews;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_dashboard_analytics()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.admin_get_dashboard_analytics()
  TO authenticated;

COMMENT ON FUNCTION public.admin_get_dashboard_analytics() IS
  'Returns bounded member, membership, payment, refund, and review aggregates for active administrators only. Registration totals include retained deleted-member accounts; activity windows are rolling UTC periods.';

COMMIT;
