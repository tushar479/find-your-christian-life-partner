-- Batch F3 administrator operations security tests.
-- Run only against a fresh, isolated disposable Supabase database after all
-- migrations are installed. Never run this test against hosted DEV.
-- The test bootstraps a synthetic platform owner and rolls every row back.

BEGIN;

SELECT no_plan();

SELECT ok(
  NOT EXISTS (SELECT 1 FROM private.platform_owner),
  'test requires a fresh disposable database with no platform owner'
);

INSERT INTO auth.users (
  id, email, email_confirmed_at, raw_user_meta_data
)
VALUES
  ('81500000-0000-4000-8000-000000000001', 'f3-owner@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000002', 'f3-admin@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000003', 'f3-member@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000004', 'f3-invitee@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000005', 'f3-revoked@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000006', 'f3-expired@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('81500000-0000-4000-8000-000000000007', 'f3-new-admin@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET account_status = 'active'::public.account_status
WHERE id IN (
  '81500000-0000-4000-8000-000000000001',
  '81500000-0000-4000-8000-000000000002',
  '81500000-0000-4000-8000-000000000003',
  '81500000-0000-4000-8000-000000000004',
  '81500000-0000-4000-8000-000000000005',
  '81500000-0000-4000-8000-000000000006'
);

UPDATE public.users
SET role = 'admin'::public.user_role
WHERE id IN (
  '81500000-0000-4000-8000-000000000001',
  '81500000-0000-4000-8000-000000000002'
);

UPDATE public.users
SET account_status = 'deletion_requested'::public.account_status
WHERE id = '81500000-0000-4000-8000-000000000006';

INSERT INTO public.profiles (
  user_id, profile_status, display_first_name, country_code
)
VALUES (
  '81500000-0000-4000-8000-000000000003',
  'approved',
  'F3 Member',
  'US'
);

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_payment_id,
  status,
  paid_at
)
VALUES (
  '81600000-0000-4000-8000-000000000001',
  '81500000-0000-4000-8000-000000000003',
  'test_provider',
  'membership',
  10000,
  'USD',
  'f3-member-payment',
  'f3-member-payment-reference',
  'paid',
  pg_catalog.statement_timestamp()
);

INSERT INTO private.memberships (
  id, user_id, verified_payment_id, starts_at, expires_at
)
VALUES (
  '81700000-0000-4000-8000-000000000001',
  '81500000-0000-4000-8000-000000000003',
  '81600000-0000-4000-8000-000000000001',
  pg_catalog.statement_timestamp() - INTERVAL '1 minute',
  pg_catalog.statement_timestamp() - INTERVAL '1 minute' + INTERVAL '12 months'
);

SELECT ok(
  private.member_discovery_authorized(
    '81500000-0000-4000-8000-000000000003'
  ),
  'an active paid approved member passes the existing F1 eligibility helper'
);

INSERT INTO private.membership_pricing_versions (
  id,
  region_code,
  currency,
  term_months,
  annual_price_minor,
  enabled,
  effective_from,
  pricing_version,
  created_by
)
VALUES (
  '81800000-0000-4000-8000-000000000001',
  'US',
  'USD',
  12,
  12000,
  true,
  pg_catalog.statement_timestamp() - INTERVAL '1 hour',
  9001,
  '81500000-0000-4000-8000-000000000001'
);

INSERT INTO private.membership_price_quotes (
  id,
  user_id,
  pricing_version_id,
  country_code,
  pricing_region,
  currency,
  term_months,
  base_amount_minor,
  discount_amount_minor,
  payable_amount_minor,
  pricing_version,
  country_verified,
  created_at,
  expires_at
)
VALUES (
  '81900000-0000-4000-8000-000000000001',
  '81500000-0000-4000-8000-000000000004',
  '81800000-0000-4000-8000-000000000001',
  'US',
  'US',
  'USD',
  12,
  12000,
  0,
  12000,
  9001,
  false,
  pg_catalog.statement_timestamp(),
  pg_catalog.statement_timestamp() + INTERVAL '15 minutes'
);

INSERT INTO public.payments (
  id,
  user_id,
  provider,
  payment_type,
  amount_minor,
  currency,
  application_idempotency_key,
  provider_payment_id,
  status,
  paid_at,
  membership_price_quote_id,
  provider_billing_country,
  provider_billing_country_verified_at
)
VALUES (
  '81600000-0000-4000-8000-000000000002',
  '81500000-0000-4000-8000-000000000004',
  'test_provider',
  'membership',
  12000,
  'USD',
  'f3-mismatch-payment',
  'f3-mismatch-provider-reference',
  'paid',
  pg_catalog.statement_timestamp(),
  '81900000-0000-4000-8000-000000000001',
  'CA',
  pg_catalog.statement_timestamp()
);

SELECT ok(
  NOT pg_catalog.has_table_privilege('anon', 'private.platform_owner', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.platform_owner', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'private.platform_owner', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.admin_invitations', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'private.admin_invitations', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.admin_operation_history', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.member_admin_history', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.payment_country_mismatch_reviews', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'private.payment_country_mismatch_reviews', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.payments', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.payments', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.payments', 'DELETE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'public.payment_refunds', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.memberships', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.memberships', 'UPDATE'),
  'private F3 tables have no broad browser or service-role table grants'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM (VALUES
      ('anon'::text),
      ('authenticated'::text),
      ('service_role'::text)
    ) AS principal(role_name)
    CROSS JOIN (VALUES
      ('private.platform_owner'::text),
      ('private.admin_invitations'::text),
      ('private.admin_operation_history'::text),
      ('private.member_admin_history'::text),
      ('private.payment_country_mismatch_reviews'::text)
    ) AS protected_table(table_name)
    WHERE pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'SELECT'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'INSERT'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'UPDATE'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'DELETE'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'TRUNCATE'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'REFERENCES'
      )
       OR pg_catalog.has_table_privilege(
        principal.role_name, protected_table.table_name, 'TRIGGER'
      )
  ),
  'no browser or service-role principal has any direct F3 table privilege'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'service_role', 'public.bootstrap_platform_owner(uuid)', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.bootstrap_platform_owner(uuid)', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated', 'public.bootstrap_platform_owner(uuid)', 'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated', 'public.accept_admin_invitation(text,boolean)', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.accept_admin_invitation(text,boolean)', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.admin_list_payments(text,text,text,text,text,text,text,timestamptz,timestamptz,text,uuid,integer,integer)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.list_admin_invitations(integer,integer)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.list_admin_invitations(integer,integer)',
    'EXECUTE'
  )
  AND pg_catalog.pg_get_function_result(
    'public.admin_search_members(text,text,text,text,integer,integer)'::regprocedure
  ) !~* 'email'
  AND pg_catalog.pg_get_function_result(
    'public.admin_get_member_details(uuid)'::regprocedure
  ) !~* 'email'
  AND pg_catalog.pg_get_function_result(
    'public.admin_list_payments(text,text,text,text,text,text,text,timestamptz,timestamptz,text,uuid,integer,integer)'::regprocedure
  ) ~* 'checkout_session_id'
  AND pg_catalog.pg_get_function_result(
    'public.admin_list_payments(text,text,text,text,text,text,text,timestamptz,timestamptz,text,uuid,integer,integer)'::regprocedure
  ) ~* 'payment_intent_id'
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.admin_list_payments(text,text,text,text,text,text,text,timestamptz,timestamptz,text,uuid,integer,integer)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.admin_list_payments(text,text,text,text,text,text,text,timestamptz,timestamptz,text,uuid,integer,integer)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.admin_get_payment_history(uuid,integer,integer)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.admin_get_payment_history(uuid,integer,integer)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.admin_get_payment_history(uuid,integer,integer)',
    'EXECUTE'
  )
  AND pg_catalog.pg_get_function_result(
    'public.admin_get_payment_history(uuid,integer,integer)'::regprocedure
  ) !~* '(member_message|internal_notes)',
  'F3 RPC grants are explicit and bootstrap is service-role-only'
);

SELECT ok(
  pg_catalog.pg_get_function_result(
    'public.create_admin_invitation(text,bytea,timestamptz)'::regprocedure
  ) !~* 'token'
  AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_info
    WHERE column_info.table_schema = 'private'
      AND column_info.table_name = 'admin_invitations'
      AND column_info.column_name IN ('token', 'raw_token', 'invitation_token')
  ),
  'invitation creation neither returns nor stores a raw token'
);

SELECT pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims', '{"role":"service_role"}', true
);
SET LOCAL ROLE service_role;
SELECT public.bootstrap_platform_owner(
  '81500000-0000-4000-8000-000000000001'
);
SELECT throws_ok(
  $$SELECT public.bootstrap_platform_owner(
      '81500000-0000-4000-8000-000000000002'
    )$$,
  'P0001',
  'platform_owner_bootstrap_already_completed',
  'owner bootstrap cannot replace or add a second owner'
);
SELECT throws_ok(
  $$SELECT public.bootstrap_platform_owner(
      '81500000-0000-4000-8000-000000000003'
    )$$,
  '22023',
  'active_admin_required_for_owner_bootstrap',
  'owner bootstrap refuses an existing non-admin account'
);
RESET ROLE;

SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'platform_owner_bootstrapped'
      AND audit.target_id = '81500000-0000-4000-8000-000000000001'
  )
  AND EXISTS (
    SELECT 1
    FROM private.admin_operation_history AS history
    WHERE history.event_type = 'owner_bootstrapped'
      AND history.target_user_id = '81500000-0000-4000-8000-000000000001'
  ),
  'bootstrap creates both an append-only history entry and audit event'
);
SELECT throws_ok(
  $$DELETE FROM private.platform_owner
    WHERE owner_user_id = '81500000-0000-4000-8000-000000000001'$$,
  'P0001',
  'f3_history_is_append_only',
  'the owner singleton cannot be removed even by direct privileged SQL'
);

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.is_current_user_platform_owner(),
  true,
  'the active administrator recorded as owner passes the owner check'
);
SELECT ok(
  public.admin_suspend_member(
    '81500000-0000-4000-8000-000000000003',
    'Owner test suspension'
  ),
  'owner can use the administrator member-operation RPC'
);
SELECT ok(
  public.admin_reactivate_member(
    '81500000-0000-4000-8000-000000000003',
    'Owner test recovery'
  ),
  'owner can restore the member account through the reactivation RPC'
);
SELECT throws_ok(
  $$SELECT public.revoke_administrator(
      '81500000-0000-4000-8000-000000000001',
      'Cannot remove the owner'
    )$$,
  'P0001',
  'platform_owner_cannot_be_revoked',
  'the singleton owner cannot be revoked through administrator management'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.is_current_user_platform_owner(),
  false,
  'an active regular administrator is not the platform owner'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_list_administrators(NULL, 10, 0)$$,
  '42501',
  'owner_access_required',
  'regular administrators cannot list administrator identities'
);
SELECT throws_ok(
  $$SELECT public.revoke_administrator(
      '81500000-0000-4000-8000-000000000001',
      'Regular admin cannot revoke owner'
    )$$,
  '42501',
  'owner_access_required',
  'regular administrators cannot invoke owner-only revocation'
);
SELECT throws_ok(
  $$SELECT * FROM public.create_admin_invitation(
      'f3-owner-only@example.invalid',
      NULL,
      NULL
    )$$,
  '42501',
  'owner_access_required',
  'regular administrators cannot issue administrator invitations'
);
SELECT ok(
  (SELECT pg_catalog.count(*) > 0
   FROM public.admin_search_members(NULL, NULL, NULL, NULL, 1, 25)),
  'active regular administrators can use bounded member search'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_list_payments(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, 25
    )$$,
  '22023',
  'payment_page_invalid',
  'payment pagination rejects an invalid page'
);
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '', true);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'anon', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT public.is_current_user_platform_owner()$$,
  '42501',
  NULL,
  'anonymous callers have no executable owner-check RPC'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000003', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000003","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.is_current_user_platform_owner(),
  false,
  'an ordinary member cannot pass the owner check'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_search_members(NULL, NULL, NULL, NULL, 1, 25)$$,
  '42501',
  'admin_access_required',
  'ordinary members cannot search member records'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

SELECT pg_catalog.set_config(
  'f3.invitation_id',
  (
    SELECT invitation.invitation_id::text
    FROM public.create_admin_invitation(
      ' F3-Invitee@Example.Invalid ',
      extensions.digest(
        pg_catalog.convert_to(
          'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          'UTF8'
        ),
        'sha256'
      ),
      pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ) AS invitation
  ),
  true
);
SELECT throws_ok(
  $$SELECT public.accept_admin_invitation(
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      false
    )$$,
  'P0001',
  'existing_member_promotion_requires_explicit_confirmation',
  'an existing member is not silently promoted when invitation is accepted'
);
SELECT is(
  public.accept_admin_invitation(
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    true
  ),
  '81500000-0000-4000-8000-000000000004'::uuid,
  'confirmed email owner can explicitly accept a matching single-use invite'
);
SELECT throws_ok(
  $$SELECT public.accept_admin_invitation(
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      true
    )$$,
  'P0001',
  'admin_invitation_unavailable',
  'an accepted invitation cannot be used a second time'
);
SELECT pg_catalog.set_config(
  'f3.new_admin_token',
  'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  true
);
SELECT pg_catalog.set_config(
  'f3.new_admin_invitation_id',
  (
    SELECT invitation.invitation_id::text
    FROM public.create_admin_invitation(
      'f3-new-admin@example.invalid',
      extensions.digest(
        pg_catalog.convert_to(
          pg_catalog.current_setting('f3.new_admin_token'),
          'UTF8'
        ),
        'sha256'
      ),
      pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ) AS invitation
  ),
  true
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000007', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000007","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT is(
  public.accept_admin_invitation(
    pg_catalog.current_setting('f3.new_admin_token'),
    true
  ),
  '81500000-0000-4000-8000-000000000007'::uuid,
  'a newly registered pending account can explicitly accept a matching invite'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = '81500000-0000-4000-8000-000000000007'
      AND account.role = 'admin'::public.user_role
      AND account.account_status = 'active'::public.account_status
  ),
  'explicit invitation acceptance activates the invited administrator account'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.users AS account
    WHERE account.id = '81500000-0000-4000-8000-000000000004'
      AND account.role = 'admin'::public.user_role
      AND account.account_status = 'active'::public.account_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'admin_invitation_accepted'
      AND audit.target_id = '81500000-0000-4000-8000-000000000004'
  ),
  'accepted invitation updates role and writes an acceptance audit entry'
);

SELECT pg_catalog.set_config(
  'f3.revoked_invitation_id',
  (
    SELECT invitation.invitation_id::text
    FROM public.create_admin_invitation(
      'f3-revoked@example.invalid',
      extensions.digest(
        pg_catalog.convert_to(
          'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          'UTF8'
        ),
        'sha256'
      ),
      pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ) AS invitation
  ),
  true
);
SELECT ok(
  public.revoke_admin_invitation(
    pg_catalog.current_setting('f3.revoked_invitation_id')::uuid,
    'Invitation withdrawn by owner'
  ),
  'owner can revoke an outstanding invitation with a reason'
);

SELECT pg_catalog.set_config(
  'f3.expired_invitation_id',
  (
    SELECT invitation.invitation_id::text
    FROM public.create_admin_invitation(
      'f3-expired@example.invalid',
      extensions.digest(
        pg_catalog.convert_to(
          'ccccccccccccccccccccccccccccccccccccccccccc',
          'UTF8'
        ),
        'sha256'
      ),
      pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ) AS invitation
  ),
  true
);
SELECT pg_catalog.set_config(
  'f3.mismatched_invitation_id',
  (
    SELECT invitation.invitation_id::text
    FROM public.create_admin_invitation(
      'f3-member@example.invalid',
      extensions.digest(
        pg_catalog.convert_to(
          'ddddddddddddddddddddddddddddddddddddddddddd',
          'UTF8'
        ),
        'sha256'
      ),
      pg_catalog.statement_timestamp() + INTERVAL '1 day'
    ) AS invitation
  ),
  true
);
RESET ROLE;

UPDATE private.admin_invitations
SET expires_at = created_at + INTERVAL '1 microsecond'
WHERE id = pg_catalog.current_setting('f3.expired_invitation_id')::uuid;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000005', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000005","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.accept_admin_invitation(
      'ddddddddddddddddddddddddddddddddddddddddddd',
      true
    )$$,
  'P0001',
  'admin_invitation_unavailable',
  'a confirmed account with a different email cannot accept the invite'
);
SELECT throws_ok(
  $$SELECT public.accept_admin_invitation(
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      true
    )$$,
  'P0001',
  'admin_invitation_unavailable',
  'a revoked invitation cannot be accepted by the confirmed email owner'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000006', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000006","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.accept_admin_invitation(
      'ccccccccccccccccccccccccccccccccccccccccccc',
      true
    )$$,
  'P0001',
  'admin_invitation_unavailable',
  'an expired invitation cannot be accepted by the confirmed email owner'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000001', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_list_administrators(NULL, 100, 0) AS administrator
    WHERE administrator.admin_user_id = '81500000-0000-4000-8000-000000000004'
      AND administrator.last_sign_in_at IS NOT DISTINCT FROM (
        SELECT auth_account.last_sign_in_at
        FROM auth.users AS auth_account
        WHERE auth_account.id = administrator.admin_user_id
      )
  ),
  'owner sees administrator identities and narrowly selected last-login time'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_list_administrators(NULL, 100, 0) AS administrator
    WHERE administrator.admin_user_id = '81500000-0000-4000-8000-000000000007'
  ),
  'owner administrator search includes the newly accepted invitation'
);
SELECT ok(
  public.revoke_administrator(
    '81500000-0000-4000-8000-000000000004',
    'Administrator access ended'
  ),
  'owner can revoke an invited administrator'
);
SELECT ok(
  public.revoke_administrator(
    '81500000-0000-4000-8000-000000000007',
    'Test invitation cleanup'
  ),
  'owner can revoke a newly accepted administrator'
);
SELECT throws_ok(
  $$SELECT * FROM public.list_admin_history(NULL, 101, 0)$$,
  '22023',
  'admin_history_page_invalid',
  'administrator history enforces a bounded limit'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM private.admin_operation_history AS history
    WHERE history.event_type = 'administrator_revoked'
      AND history.target_user_id = '81500000-0000-4000-8000-000000000004'
      AND history.actor_user_id = '81500000-0000-4000-8000-000000000001'
  )
  AND EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'administrator_revoked'
      AND audit.target_id = '81500000-0000-4000-8000-000000000004'
  )
  AND EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'administrator_listed'
      AND audit.actor_user_id = '81500000-0000-4000-8000-000000000001'
  ),
  'administrator list and revocation are preserved in audit and history'
);
SELECT ok(
  (SELECT pg_catalog.count(*) > 0
   FROM public.list_admin_history(NULL, 100, 0)),
  'the owner can page through append-only administrator history'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.admin_suspend_member(
    '81500000-0000-4000-8000-000000000003',
    'Temporary policy review'
  ),
  'regular active administrator can suspend a member with a reason'
);
RESET ROLE;
SELECT is(
  (SELECT account.account_status::text
   FROM public.users AS account
   WHERE account.id = '81500000-0000-4000-8000-000000000003'),
  'suspended',
  'suspension reuses account_status suspended'
);
SELECT ok(
  NOT private.member_discovery_authorized(
    '81500000-0000-4000-8000-000000000003'
  )
  AND NOT private.is_active_paid_member(
    '81500000-0000-4000-8000-000000000003'
  ),
  'existing F1 membership and F2 eligibility helpers deny suspended accounts'
);
SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.admin_suspend_member(
      '81500000-0000-4000-8000-000000000002',
      'Cannot suspend an administrator'
    )$$,
  'P0001',
  'suspendable_member_not_found',
  'administrator accounts cannot be suspended as members'
);
SELECT throws_ok(
  $$SELECT public.admin_suspend_member(
      '81500000-0000-4000-8000-000000000003',
      '   '
    )$$,
  '22023',
  'member_suspension_invalid',
  'member suspension requires a non-empty reason'
);
SELECT ok(
  public.admin_reactivate_member(
    '81500000-0000-4000-8000-000000000003',
    'Review completed'
  ),
  'reactivation restores the prior account status with its own reason'
);
RESET ROLE;
SELECT ok(
  private.member_discovery_authorized(
    '81500000-0000-4000-8000-000000000003'
  )
  AND private.is_active_paid_member(
    '81500000-0000-4000-8000-000000000003'
  ),
  'existing member eligibility helpers become true again after recovery'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM private.member_admin_history AS history
    WHERE history.member_user_id = '81500000-0000-4000-8000-000000000003'
      AND history.action_type = 'member_suspended'
      AND history.previous_account_status = 'active'::public.account_status
      AND history.resulting_account_status = 'suspended'::public.account_status
  )
  AND EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'member_reactivated'
      AND audit.target_id = '81500000-0000-4000-8000-000000000003'
  ),
  'member status history is append-only and status actions are audited'
);
SELECT throws_ok(
  $$UPDATE private.member_admin_history
    SET reason = 'rewritten'
    WHERE member_user_id = '81500000-0000-4000-8000-000000000003'$$,
  'P0001',
  'f3_history_is_append_only',
  'member status history rejects direct mutation'
);
SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_search_members(NULL, 'active', NULL, NULL, 1, 25) AS member_row
    WHERE member_row.member_user_id = '81500000-0000-4000-8000-000000000003'
      AND member_row.deletion_requested = false
      AND member_row.membership_status = 'active'
  )
  AND EXISTS (
    SELECT 1
    FROM public.admin_get_member_details(
      '81500000-0000-4000-8000-000000000003'
    ) AS member_detail
    WHERE member_detail.member_user_id = '81500000-0000-4000-8000-000000000003'
      AND member_detail.membership_status = 'active'
  )
  AND EXISTS (
    SELECT 1
    FROM public.admin_search_members(
      NULL, 'deletion_requested', NULL, NULL, 1, 25
    ) AS requested_member
    WHERE requested_member.member_user_id =
      '81500000-0000-4000-8000-000000000006'
      AND requested_member.deletion_requested
      AND requested_member.account_status = 'deletion_requested'
  ),
  'member listing, details and deletion-request visibility use bounded allowlisted fields'
);
SELECT ok(
  (SELECT pg_catalog.count(*) > 0
   FROM public.admin_get_member_history(
     '81500000-0000-4000-8000-000000000003', 50, 0
   )),
  'active administrators can read bounded member suspension history'
);
RESET ROLE;

SELECT pg_catalog.set_config(
  'request.jwt.claim.sub', '81500000-0000-4000-8000-000000000002', true
);
SELECT pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
SELECT pg_catalog.set_config(
  'request.jwt.claims',
  '{"sub":"81500000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_list_payments(
      NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      NULL, NULL, NULL, NULL, 1, 25
    ) AS payment_row
    WHERE payment_row.payment_id = '81600000-0000-4000-8000-000000000001'
      AND payment_row.payment_status = 'paid'
      AND payment_row.provider = 'test_provider'
      AND payment_row.payment_intent_id = 'f3-member-payment-reference'
      AND payment_row.membership_status = 'active'
      AND payment_row.refunded_amount_minor = 0
  ),
  'payment list exposes bounded safe payment, refund and membership status fields'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_get_payment_history(
      '81600000-0000-4000-8000-000000000001', 50, 0
    ) AS event
    WHERE event.event_type = 'payment_status_changed'
      AND event.actor_kind = 'system'
      AND event.reason_code = 'paid'
  ),
  'payment history exposes the recorded payment lifecycle event to administrators'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.admin_list_country_mismatch_reviews(NULL, 1, 25) AS review_row
    WHERE review_row.payment_id = '81600000-0000-4000-8000-000000000002'
      AND review_row.quote_country_code = 'US'
      AND review_row.verified_country_code = 'CA'
      AND review_row.quote_amount_minor = 12000
      AND review_row.quote_currency = 'USD'
      AND review_row.provider_payment_reference =
        'f3-mismatch-provider-reference'
      AND review_row.review_status = 'pending'
  ),
  'country review queue preserves the original quote and verified evidence'
);
SELECT ok(
  public.admin_update_country_mismatch_review(
    '81600000-0000-4000-8000-000000000002',
    'additional_info_required',
    'Request supporting billing evidence'
  ),
  'administrator can update review status without changing payment state'
);
SELECT is(
  (
    SELECT pg_catalog.concat_ws(
      '|',
      payment.status,
      payment.provider_payment_id,
      payment.provider_billing_country,
      payment.provider_billing_country_verified_at::text,
      payment.membership_price_quote_id::text,
      payment.amount_minor::text,
      payment.currency
    )
    FROM public.payments AS payment
    WHERE payment.id = '81600000-0000-4000-8000-000000000002'
  ),
  (
    SELECT pg_catalog.concat_ws(
      '|',
      'paid',
      'f3-mismatch-provider-reference',
      'CA',
      payment.provider_billing_country_verified_at::text,
      '81900000-0000-4000-8000-000000000001',
      '12000',
      'USD'
    )
    FROM public.payments AS payment
    WHERE payment.id = '81600000-0000-4000-8000-000000000002'
  ),
  'country review leaves payment status, provider reference, evidence and quote untouched'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM private.payment_country_mismatch_reviews AS review
    WHERE review.payment_id = '81600000-0000-4000-8000-000000000002'
      AND review.membership_price_quote_id =
        '81900000-0000-4000-8000-000000000001'
      AND review.quote_country_code = 'US'
      AND review.verified_country_code = 'CA'
      AND review.provider_payment_reference =
        'f3-mismatch-provider-reference'
      AND review.review_status = 'additional_info_required'
      AND review.reviewer_user_id = '81500000-0000-4000-8000-000000000002'
      AND review.reviewed_at IS NOT NULL
      AND review.reason = 'Request supporting billing evidence'
  )
  AND EXISTS (
    SELECT 1
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'country_mismatch_review_updated'
      AND audit.target_id = '81600000-0000-4000-8000-000000000002'
  ),
  'review records immutable country evidence, reviewer, time, reason, and audit'
);
SELECT throws_ok(
  $$SELECT public.admin_update_country_mismatch_review(
      '81600000-0000-4000-8000-000000000002',
      'refund_recommended',
      '   '
    )$$,
  '22023',
  'country_review_update_invalid',
  'payment review requires an explicit reason'
);
RESET ROLE;
SELECT throws_ok(
  $$UPDATE private.payment_country_mismatch_reviews
    SET verified_country_code = 'US'
    WHERE payment_id = '81600000-0000-4000-8000-000000000002'$$,
  'P0001',
  'payment_country_review_evidence_is_immutable',
  'country-review evidence snapshots cannot be rewritten'
);

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated', 'public.is_current_user_admin()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.is_current_user_admin()', 'EXECUTE'
  )
  AND pg_catalog.to_regprocedure(
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)'
  ) IS NOT NULL
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'authenticated', 'private.member_discovery_authorized(uuid)', 'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.list_member_notifications(integer,timestamptz,uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon',
    'public.list_member_notifications(integer,timestamptz,uuid)',
    'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'service_role',
    'public.list_member_notifications(integer,timestamptz,uuid)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated', 'public.current_user_has_active_membership()', 'EXECUTE'
  )
  AND NOT pg_catalog.has_function_privilege(
    'anon', 'public.current_user_has_active_membership()', 'EXECUTE'
  )
  AND pg_catalog.pg_get_functiondef(
    'private.member_discovery_authorized(uuid)'::regprocedure
  ) LIKE '%account_status = ''active''%'
  AND pg_catalog.pg_get_functiondef(
    'private.member_communication_pair_authorized(uuid,uuid)'::regprocedure
  ) LIKE '%private.member_discovery_authorized(p_user_a)%',
  'F1/F2 lifecycle helper signatures and grants remain intact'
);

SELECT * FROM finish();
ROLLBACK;
