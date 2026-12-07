-- Phase 4B-2A phone-verification database security test plan.
-- Run only against an isolated disposable Supabase database after all Phase
-- A, Phase 4A, Phase 4B-1, and Phase 4B-2A migrations have been applied.
-- Do not run against hosted DEV.
-- The concurrent reservation cases at the end require two independent
-- sessions and are manual tests.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
VALUES
  ('4b2a0000-0000-0000-0000-000000000001', '4b2a-a@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000002', '4b2a-b@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000003', '4b2a-no-phone@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000004', '4b2a-verified@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000005', '4b2a-account-limit@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000006', '4b2a-shared-a@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000007', '4b2a-shared-b@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000008', '4b2a-shared-requester@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000009', '4b2a-phone-before@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000010', '4b2a-country-during@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000011', '4b2a-expired@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000012', '4b2a-attempts@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000013', '4b2a-stale-claim@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000014', '4b2a-db-failure@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000015', '4b2a-window-old@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('4b2a0000-0000-0000-0000-000000000016', '4b2a-window-boundary@example.invalid', pg_catalog.now(), '{}'::jsonb);

INSERT INTO public.profiles (user_id)
VALUES
  ('4b2a0000-0000-0000-0000-000000000001'),
  ('4b2a0000-0000-0000-0000-000000000002'),
  ('4b2a0000-0000-0000-0000-000000000003'),
  ('4b2a0000-0000-0000-0000-000000000004'),
  ('4b2a0000-0000-0000-0000-000000000005'),
  ('4b2a0000-0000-0000-0000-000000000006'),
  ('4b2a0000-0000-0000-0000-000000000007'),
  ('4b2a0000-0000-0000-0000-000000000008'),
  ('4b2a0000-0000-0000-0000-000000000009'),
  ('4b2a0000-0000-0000-0000-000000000010'),
  ('4b2a0000-0000-0000-0000-000000000011'),
  ('4b2a0000-0000-0000-0000-000000000012'),
  ('4b2a0000-0000-0000-0000-000000000013'),
  ('4b2a0000-0000-0000-0000-000000000014'),
  ('4b2a0000-0000-0000-0000-000000000015'),
  ('4b2a0000-0000-0000-0000-000000000016')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.private_contacts (
  user_id,
  phone_country_iso,
  phone_country_code,
  phone_number,
  phone_e164
)
VALUES
  ('4b2a0000-0000-0000-0000-000000000001', 'US', '+1', '4155550101', '+14155550101'),
  ('4b2a0000-0000-0000-0000-000000000002', 'US', '+1', '4155550102', '+14155550102'),
  ('4b2a0000-0000-0000-0000-000000000004', 'US', '+1', '4155550104', '+14155550104'),
  ('4b2a0000-0000-0000-0000-000000000005', 'US', '+1', '4155550105', '+14155550105'),
  ('4b2a0000-0000-0000-0000-000000000006', 'US', '+1', '4155550199', '+14155550199'),
  ('4b2a0000-0000-0000-0000-000000000007', 'US', '+1', '4155550199', '+14155550199'),
  ('4b2a0000-0000-0000-0000-000000000008', 'US', '+1', '4155550199', '+14155550199'),
  ('4b2a0000-0000-0000-0000-000000000009', 'US', '+1', '4155550109', '+14155550109'),
  ('4b2a0000-0000-0000-0000-000000000010', 'US', '+1', '4155550110', '+14155550110'),
  ('4b2a0000-0000-0000-0000-000000000011', 'US', '+1', '4155550111', '+14155550111'),
  ('4b2a0000-0000-0000-0000-000000000012', 'US', '+1', '4155550112', '+14155550112'),
  ('4b2a0000-0000-0000-0000-000000000013', 'US', '+1', '4155550113', '+14155550113'),
  ('4b2a0000-0000-0000-0000-000000000014', 'US', '+1', '4155550114', '+14155550114'),
  ('4b2a0000-0000-0000-0000-000000000015', 'US', '+1', '4155550115', '+14155550115'),
  ('4b2a0000-0000-0000-0000-000000000016', 'US', '+1', '4155550116', '+14155550116');

UPDATE public.private_contacts
SET
  verified_phone_e164 = phone_e164,
  phone_verified_at = pg_catalog.now()
WHERE user_id = '4b2a0000-0000-0000-0000-000000000004';

INSERT INTO private.phone_verification_challenges (
  id,
  user_id,
  phone_e164,
  status,
  created_at,
  updated_at
)
VALUES
  (
    '4b2a0000-0000-0000-0001-000000000005',
    '4b2a0000-0000-0000-0000-000000000005',
    '+14155550105',
    'failed',
    pg_catalog.now(),
    pg_catalog.now()
  ),
  (
    '4b2a0000-0000-0000-0001-000000000006',
    '4b2a0000-0000-0000-0000-000000000006',
    '+14155550199',
    'failed',
    pg_catalog.now(),
    pg_catalog.now()
  ),
  (
    '4b2a0000-0000-0000-0001-000000000007',
    '4b2a0000-0000-0000-0000-000000000007',
    '+14155550199',
    'failed',
    pg_catalog.now(),
    pg_catalog.now()
  );

INSERT INTO private.phone_verification_send_events (
  challenge_id,
  user_id,
  reserved_at
)
SELECT
  event.challenge_id,
  event.user_id,
  pg_catalog.clock_timestamp() - INTERVAL '2 minutes'
FROM (
  SELECT
    '4b2a0000-0000-0000-0001-000000000005'::uuid AS challenge_id,
    '4b2a0000-0000-0000-0000-000000000005'::uuid AS user_id
  FROM pg_catalog.generate_series(1, 5)
  UNION ALL
  SELECT
    '4b2a0000-0000-0000-0001-000000000006'::uuid,
    '4b2a0000-0000-0000-0000-000000000006'::uuid
  FROM pg_catalog.generate_series(1, 3)
  UNION ALL
  SELECT
    '4b2a0000-0000-0000-0001-000000000007'::uuid,
    '4b2a0000-0000-0000-0000-000000000007'::uuid
  FROM pg_catalog.generate_series(1, 2)
) AS event;

SELECT ok(
  pg_catalog.to_regprocedure(
    'public.record_phone_verification(uuid,text)'
  ) IS NULL,
  'the former two-argument verification bypass has been removed'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.reserve_phone_verification(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.reserve_phone_verification(uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.reserve_phone_verification(uuid)',
    'EXECUTE'
  ),
  'only service_role can execute challenge reservation'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.attach_phone_verification_provider(uuid,uuid,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.attach_phone_verification_provider(uuid,uuid,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.attach_phone_verification_provider(uuid,uuid,text)',
    'EXECUTE'
  ),
  'only service_role can attach provider verification identifiers'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.claim_phone_verification_check(uuid,uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.claim_phone_verification_check(uuid,uuid)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.claim_phone_verification_check(uuid,uuid)',
    'EXECUTE'
  ),
  'only service_role can execute verification claims'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.release_phone_verification_check(uuid,uuid,uuid,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.release_phone_verification_check(uuid,uuid,uuid,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.release_phone_verification_check(uuid,uuid,uuid,text)',
    'EXECUTE'
  ),
  'only service_role can release verification claims'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.record_phone_verification(uuid,uuid,uuid,text,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'authenticated',
    'public.record_phone_verification(uuid,uuid,uuid,text,text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.record_phone_verification(uuid,uuid,uuid,text,text)',
    'EXECUTE'
  ),
  'only service_role can execute trusted verification recording'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'private'
      AND relation.relname = 'phone_verification_challenges'
  )
  AND (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class AS relation
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'private'
      AND relation.relname = 'phone_verification_send_events'
  ),
  'challenge and send-rate tables both have RLS enabled'
);

SELECT ok(
  NOT has_table_privilege(
    'anon',
    'private.phone_verification_challenges',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'anon',
    'private.phone_verification_send_events',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_send_events',
    'SELECT'
  )
  AND NOT has_table_privilege(
    'anon',
    'private.phone_verification_challenges',
    'INSERT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_challenges',
    'UPDATE'
  )
  AND NOT has_table_privilege(
    'anon',
    'private.phone_verification_send_events',
    'INSERT'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'private.phone_verification_send_events',
    'DELETE'
  ),
  'anonymous and authenticated roles cannot read or mutate private challenge or ledger rows'
);

SELECT ok(
  (
    SELECT prosecdef
      AND proconfig @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.reserve_phone_verification(uuid)'::regprocedure
  )
  AND (
    SELECT prosecdef
      AND proconfig @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.attach_phone_verification_provider(uuid,uuid,text)'::regprocedure
  )
  AND (
    SELECT prosecdef
      AND proconfig @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.claim_phone_verification_check(uuid,uuid)'::regprocedure
  )
  AND (
    SELECT prosecdef
      AND proconfig @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.release_phone_verification_check(uuid,uuid,uuid,text)'::regprocedure
  )
  AND (
    SELECT prosecdef
      AND proconfig @> ARRAY['search_path=""']
    FROM pg_catalog.pg_proc
    WHERE oid = 'public.record_phone_verification(uuid,uuid,uuid,text,text)'::regprocedure
  ),
  'trusted SECURITY DEFINER RPCs use an empty search_path'
);

SET LOCAL ROLE anon;

SELECT throws_ok(
  $$SELECT * FROM private.phone_verification_challenges$$,
  '42501',
  NULL,
  'anonymous role cannot read challenge rows'
);

SELECT throws_ok(
  $$SELECT * FROM private.phone_verification_send_events$$,
  '42501',
  NULL,
  'anonymous role cannot read send-rate rows'
);

SELECT throws_ok(
  $$SELECT public.reserve_phone_verification('4b2a0000-0000-0000-0000-000000000001')$$,
  '42501',
  NULL,
  'anonymous role cannot reserve a challenge'
);

RESET ROLE;
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$SELECT * FROM private.phone_verification_challenges$$,
  '42501',
  NULL,
  'authenticated role cannot read challenge rows'
);

SELECT throws_ok(
  $$SELECT * FROM private.phone_verification_send_events$$,
  '42501',
  NULL,
  'authenticated role cannot read send-rate rows'
);

SELECT throws_ok(
  $$SELECT public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000001',
    '4b2a0000-0000-0000-0001-000000000005'
  )$$,
  '42501',
  NULL,
  'authenticated role cannot claim a challenge'
);

SELECT throws_ok(
  $$SELECT public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001',
    '4b2a0000-0000-0000-0001-000000000005',
    pg_catalog.gen_random_uuid(),
    'VEaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'approved'
  )$$,
  '42501',
  NULL,
  'authenticated role cannot record provider approval'
);

RESET ROLE;
SELECT pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_a',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001'
  )->>'challenge_id',
  true
);

SELECT ok(
  current_setting('phase4b2a.challenge_a', true) IS NOT NULL
  AND (
    SELECT pg_catalog.count(*) = 1
    FROM private.phone_verification_send_events AS event
    WHERE event.user_id = '4b2a0000-0000-0000-0000-000000000001'
  ),
  'reservation creates one challenge and one send-ledger event'
);

SELECT ok(
  (
    SELECT challenge.expires_at =
        event.reserved_at + INTERVAL '5 minutes'
      AND challenge.resend_available_at =
        event.reserved_at + INTERVAL '60 seconds'
      AND challenge.send_count = 1
    FROM private.phone_verification_challenges AS challenge
    JOIN private.phone_verification_send_events AS event
      ON event.challenge_id = challenge.id
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_a', true)::uuid
  ),
  'first reservation sets a five-minute expiry and sixty-second cooldown'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001'
  )->>'code',
  'resend_cooldown',
  'immediate resend is rejected by the database cooldown'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000003'
  )->>'code',
  'phone_not_available',
  'reservation rejects a member without a saved phone'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000004'
  )->>'code',
  'phone_already_verified',
  'reservation rejects an already-verified current phone'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000005'
  )->>'code',
  'account_send_limit',
  'five reserved sends by one member block another send in the rolling window'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000008'
  )->>'code',
  'phone_send_limit',
  'five reserved sends across accounts block the shared phone'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_b',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000002'
  )->>'challenge_id',
  true
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_b', true)::uuid
  )->>'code',
  'provider_not_ready',
  'a challenge cannot be checked before its trusted provider binding'
);

SELECT is(
  public.attach_phone_verification_provider(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_b', true)::uuid,
    'provider-b'
  )->>'code',
  'provider_attached',
  'trusted provider identifier is bound to the current challenge'
);

SELECT pg_catalog.set_config(
  'phase4b2a.claim_b',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_b', true)::uuid
  )->>'claim_id',
  true
);

SELECT is(
  public.release_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_b', true)::uuid,
    current_setting('phase4b2a.claim_b', true)::uuid,
    'provider_unavailable'
  )->>'code',
  'provider_unavailable',
  'a transient provider failure releases the claim without failing the challenge'
);

SELECT is(
  (
    SELECT attempt_count
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_b', true)::uuid
  ),
  0,
  'provider_unavailable clamps the attempt count at zero'
);

SELECT is(
  (
    SELECT status
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_b', true)::uuid
  ),
  'pending',
  'provider_unavailable leaves the challenge pending'
);

SELECT is(
  (
    SELECT verification_check_count
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_b', true)::uuid
  ),
  1,
  'a transient provider failure consumes a bounded provider-check slot'
);

DO $test$
DECLARE
  v_result jsonb;
  v_claim_id uuid;
  v_attempt integer;
  v_challenge_id uuid :=
    pg_catalog.current_setting('phase4b2a.challenge_b', true)::uuid;
BEGIN
  FOR v_attempt IN 2..5 LOOP
    v_result := public.claim_phone_verification_check(
      '4b2a0000-0000-0000-0000-000000000002',
      v_challenge_id
    );

    IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'transient provider check test setup failed';
    END IF;

    v_claim_id := (v_result->>'claim_id')::uuid;
    v_result := public.release_phone_verification_check(
      '4b2a0000-0000-0000-0000-000000000002',
      v_challenge_id,
      v_claim_id,
      'provider_unavailable'
    );

    IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'transient provider release test setup failed';
    END IF;
  END LOOP;
END;
$test$;

SELECT is(
  (
    SELECT verification_check_count
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_b', true)::uuid
  ),
  5,
  'five transient provider failures consume the challenge provider-check budget'
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_b', true)::uuid
  )->>'code',
  'verification_check_limit',
  'repeated transient provider failures cannot create unlimited checks'
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_a', true)::uuid
  )->>'code',
  'challenge_not_found',
  'Member B cannot claim Member A challenge'
);

SELECT is(
  public.attach_phone_verification_provider(
    '4b2a0000-0000-0000-0000-000000000001',
    current_setting('phase4b2a.challenge_a', true)::uuid,
    'VEaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
  )->>'code',
  'provider_attached',
  'trusted server can bind a provider identifier to the reserved challenge'
);

SELECT pg_catalog.set_config(
  'phase4b2a.claim_a',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000001',
    current_setting('phase4b2a.challenge_a', true)::uuid
  )->>'claim_id',
  true
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000001',
    current_setting('phase4b2a.challenge_a', true)::uuid
  )->>'code',
  'verification_check_in_progress',
  'a second simultaneous claim is rejected'
);

SELECT is(
  (
    SELECT attempt_count
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_a', true)::uuid
  ),
  1,
  'a rejected duplicate claim does not increment the attempt counter'
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000002',
    current_setting('phase4b2a.challenge_a', true)::uuid,
    current_setting('phase4b2a.claim_a', true)::uuid,
    'VEaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'approved'
  )->>'code',
  'challenge_not_found',
  'Member A challenge cannot be recorded for Member B'
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001',
    current_setting('phase4b2a.challenge_a', true)::uuid,
    current_setting('phase4b2a.claim_a', true)::uuid,
    'VEaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'approved'
  )->>'code',
  'verified',
  'trusted completion verifies only the current challenge phone'
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001',
    current_setting('phase4b2a.challenge_a', true)::uuid,
    current_setting('phase4b2a.claim_a', true)::uuid,
    'VEaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'approved'
  )->>'code',
  'already_verified',
  'completion retry is idempotent for the same challenge, claim, and provider SID'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'phone_verification_succeeded'
      AND audit.target_type = 'phone_verification_challenge'
      AND audit.target_id =
        current_setting('phase4b2a.challenge_a', true)::uuid
  ),
  1::bigint,
  'idempotent completion appends exactly one audit event'
);

SELECT ok(
  (
    SELECT contact.verified_phone_e164 = contact.phone_e164
      AND contact.phone_verified_at IS NOT NULL
      AND challenge.status = 'verified'
      AND challenge.verified_at IS NOT NULL
      AND challenge.provider_approved_at IS NOT NULL
    FROM public.private_contacts AS contact
    JOIN private.phone_verification_challenges AS challenge
      ON challenge.user_id = contact.user_id
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_a', true)::uuid
  ),
  'completion atomically persists verified contact and challenge state'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_phone_before',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000009'
  )->>'challenge_id',
  true
);

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b2a0000-0000-0000-0000-000000000009',
    'set',
    'US',
    '+1',
    '4155550190',
    '+14155550190'
  )$$,
  'trusted phone update succeeds before a verification claim'
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000009',
    current_setting('phase4b2a.challenge_phone_before', true)::uuid
  )->>'code',
  'challenge_not_active',
  'a phone change before verification invalidates the old challenge'
);

SELECT is(
  (
    SELECT challenge.status
    FROM private.phone_verification_challenges AS challenge
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_phone_before', true)::uuid
  ),
  'invalidated',
  'phone change persists the invalidated challenge state'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_country_during',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000010'
  )->>'challenge_id',
  true
);

SELECT public.attach_phone_verification_provider(
  '4b2a0000-0000-0000-0000-000000000010',
  current_setting('phase4b2a.challenge_country_during', true)::uuid,
  'VEbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
);

SELECT pg_catalog.set_config(
  'phase4b2a.claim_country_during',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000010',
    current_setting('phase4b2a.challenge_country_during', true)::uuid
  )->>'claim_id',
  true
);

SELECT lives_ok(
  $$SELECT public.update_member_phone(
    '4b2a0000-0000-0000-0000-000000000010',
    'set',
    'CA',
    '+1',
    '4155550110',
    '+14155550110'
  )$$,
  'country-context change is accepted by the existing trusted phone operation'
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000010',
    current_setting('phase4b2a.challenge_country_during', true)::uuid,
    current_setting('phase4b2a.claim_country_during', true)::uuid,
    'VEbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    'approved'
  )->>'code',
  'challenge_not_active',
  'country-context change during a claim prevents completion'
);

SELECT ok(
  (
    SELECT challenge.status = 'invalidated'
      AND challenge.verification_claim_id IS NULL
      AND challenge.verification_claim_expires_at IS NULL
      AND contact.verified_phone_e164 IS NULL
      AND contact.phone_verified_at IS NULL
    FROM private.phone_verification_challenges AS challenge
    JOIN public.private_contacts AS contact
      ON contact.user_id = challenge.user_id
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_country_during', true)::uuid
  ),
  'country-context change clears the claim and preserves the new phone as unverified'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_expired',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000011'
  )->>'challenge_id',
  true
);

UPDATE private.phone_verification_challenges
SET expires_at = pg_catalog.clock_timestamp() - INTERVAL '1 second'
WHERE id = current_setting('phase4b2a.challenge_expired', true)::uuid;

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000011',
    current_setting('phase4b2a.challenge_expired', true)::uuid
  )->>'code',
  'challenge_expired',
  'expired challenge cannot receive a verification claim'
);

SELECT is(
  (
    SELECT status
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_expired', true)::uuid
  ),
  'expired',
  'claim attempt persists the expired challenge status'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_attempts',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000012'
  )->>'challenge_id',
  true
);

SELECT public.attach_phone_verification_provider(
  '4b2a0000-0000-0000-0000-000000000012',
  current_setting('phase4b2a.challenge_attempts', true)::uuid,
  'VEffffffffffffffffffffffffffffffff'
);

DO $test$
DECLARE
  v_challenge_id uuid :=
    pg_catalog.current_setting('phase4b2a.challenge_attempts', true)::uuid;
  v_result jsonb;
  v_claim_id uuid;
  v_attempt integer;
BEGIN
  FOR v_attempt IN 1..5 LOOP
    v_result := public.claim_phone_verification_check(
      '4b2a0000-0000-0000-0000-000000000012',
      v_challenge_id
    );

    IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'claim attempt test setup failed';
    END IF;

    v_claim_id := (v_result->>'claim_id')::uuid;
    v_result := public.release_phone_verification_check(
      '4b2a0000-0000-0000-0000-000000000012',
      v_challenge_id,
      v_claim_id,
      'invalid_code'
    );

    IF v_result->>'ok' IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'claim release test setup failed';
    END IF;
  END LOOP;
END;
$test$;

SELECT is(
  (
    SELECT attempt_count
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_attempts', true)::uuid
  ),
  5,
  'five incorrect verification attempts are counted'
);

SELECT is(
  (
    SELECT status
    FROM private.phone_verification_challenges
    WHERE id = current_setting('phase4b2a.challenge_attempts', true)::uuid
  ),
  'failed',
  'fifth incorrect attempt fails the challenge'
);

SELECT is(
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000012',
    current_setting('phase4b2a.challenge_attempts', true)::uuid
  )->>'code',
  'challenge_not_active',
  'a failed challenge cannot be claimed again'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_stale',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000013'
  )->>'challenge_id',
  true
);

SELECT public.attach_phone_verification_provider(
  '4b2a0000-0000-0000-0000-000000000013',
  current_setting('phase4b2a.challenge_stale', true)::uuid,
  'VEcccccccccccccccccccccccccccccccc'
);

SELECT pg_catalog.set_config(
  'phase4b2a.claim_stale_old',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000013',
    current_setting('phase4b2a.challenge_stale', true)::uuid
  )->>'claim_id',
  true
);

UPDATE private.phone_verification_challenges
SET verification_claim_expires_at =
  pg_catalog.clock_timestamp() - INTERVAL '1 second'
WHERE id = current_setting('phase4b2a.challenge_stale', true)::uuid;

SELECT pg_catalog.set_config(
  'phase4b2a.claim_stale_new',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000013',
    current_setting('phase4b2a.challenge_stale', true)::uuid
  )->>'claim_id',
  true
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000013',
    current_setting('phase4b2a.challenge_stale', true)::uuid,
    current_setting('phase4b2a.claim_stale_old', true)::uuid,
    'VEcccccccccccccccccccccccccccccccc',
    'approved'
  )->>'code',
  'stale_claim',
  'an expired and superseded claim cannot finalize verification'
);

SELECT is(
  public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000013',
    current_setting('phase4b2a.challenge_stale', true)::uuid,
    current_setting('phase4b2a.claim_stale_new', true)::uuid,
    'VEcccccccccccccccccccccccccccccccc',
    'approved'
  )->>'code',
  'verified',
  'the current unexpired claim can finalize after a stale claim is replaced'
);

SELECT ok(
  (
    SELECT contact.verified_phone_e164 = contact.phone_e164
      AND challenge.status = 'verified'
      AND challenge.verification_claim_id =
        current_setting('phase4b2a.claim_stale_new', true)::uuid
    FROM private.phone_verification_challenges AS challenge
    JOIN public.private_contacts AS contact
      ON contact.user_id = challenge.user_id
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_stale', true)::uuid
  ),
  'stale-claim completion did not overwrite the current claim result'
);

SELECT pg_catalog.set_config(
  'phase4b2a.challenge_db_failure',
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000014'
  )->>'challenge_id',
  true
);

SELECT public.attach_phone_verification_provider(
  '4b2a0000-0000-0000-0000-000000000014',
  current_setting('phase4b2a.challenge_db_failure', true)::uuid,
  'VEdddddddddddddddddddddddddddddddd'
);

SELECT pg_catalog.set_config(
  'phase4b2a.claim_db_failure',
  public.claim_phone_verification_check(
    '4b2a0000-0000-0000-0000-000000000014',
    current_setting('phase4b2a.challenge_db_failure', true)::uuid
  )->>'claim_id',
  true
);

RESET ROLE;

CREATE FUNCTION private.test_fail_phone_verification_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.action_type = 'phone_verification_succeeded' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'injected_phone_audit_failure';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER test_fail_phone_verification_audit
BEFORE INSERT ON public.audit_log
FOR EACH ROW
EXECUTE FUNCTION private.test_fail_phone_verification_audit();

SELECT pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
SET LOCAL ROLE service_role;

SELECT throws_ok(
  $$SELECT public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000014',
    current_setting('phase4b2a.challenge_db_failure', true)::uuid,
    current_setting('phase4b2a.claim_db_failure', true)::uuid,
    'VEdddddddddddddddddddddddddddddddd',
    'approved'
  )$$,
  'P0001',
  NULL,
  'audit insertion failure aborts trusted completion'
);

SELECT ok(
  (
    SELECT contact.verified_phone_e164 IS NULL
      AND contact.phone_verified_at IS NULL
      AND challenge.status = 'pending'
      AND challenge.verified_at IS NULL
      AND challenge.verification_claim_id =
        current_setting('phase4b2a.claim_db_failure', true)::uuid
    FROM private.phone_verification_challenges AS challenge
    JOIN public.private_contacts AS contact
      ON contact.user_id = challenge.user_id
    WHERE challenge.id =
      current_setting('phase4b2a.challenge_db_failure', true)::uuid
  ),
  'database failure leaves the phone and challenge unverified'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM public.audit_log AS audit
    WHERE audit.action_type = 'phone_verification_succeeded'
      AND audit.target_id =
        current_setting('phase4b2a.challenge_db_failure', true)::uuid
  ),
  0::bigint,
  'database failure leaves no success audit event'
);

RESET ROLE;
DROP TRIGGER test_fail_phone_verification_audit ON public.audit_log;
DROP FUNCTION private.test_fail_phone_verification_audit();

SET LOCAL ROLE service_role;

INSERT INTO private.phone_verification_challenges (
  id,
  user_id,
  phone_e164,
  status,
  created_at,
  updated_at
)
VALUES
  (
    '4b2a0000-0000-0000-0001-000000000015',
    '4b2a0000-0000-0000-0000-000000000015',
    '+14155550115',
    'failed',
    pg_catalog.now(),
    pg_catalog.now()
  ),
  (
    '4b2a0000-0000-0000-0001-000000000016',
    '4b2a0000-0000-0000-0000-000000000016',
    '+14155550116',
    'failed',
    pg_catalog.now(),
    pg_catalog.now()
  );

INSERT INTO private.phone_verification_send_events (
  challenge_id,
  user_id,
  reserved_at
)
SELECT
  '4b2a0000-0000-0000-0001-000000000015',
  '4b2a0000-0000-0000-0000-000000000015',
  pg_catalog.clock_timestamp() - INTERVAL '16 minutes'
FROM pg_catalog.generate_series(1, 5);

INSERT INTO private.phone_verification_send_events (
  challenge_id,
  user_id,
  reserved_at
)
SELECT
  '4b2a0000-0000-0000-0001-000000000016',
  '4b2a0000-0000-0000-0000-000000000016',
  pg_catalog.clock_timestamp() - INTERVAL '14 minutes 59 seconds'
FROM pg_catalog.generate_series(1, 4)
UNION ALL
SELECT
  '4b2a0000-0000-0000-0001-000000000016',
  '4b2a0000-0000-0000-0000-000000000016',
  pg_catalog.clock_timestamp() - INTERVAL '15 minutes';

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000015'
  )->>'code',
  'reserved',
  'events older than the rolling fifteen-minute window no longer count'
);

SELECT is(
  public.reserve_phone_verification(
    '4b2a0000-0000-0000-0000-000000000016'
  )->>'code',
  'reserved',
  'an event at the exact fifteen-minute boundary is excluded'
);

SELECT is(
  (
    SELECT pg_catalog.count(*)
    FROM private.phone_verification_send_events AS event
    WHERE event.user_id = '4b2a0000-0000-0000-0000-000000000016'
      AND event.reserved_at > pg_catalog.clock_timestamp() - INTERVAL '15 minutes'
  ),
  5::bigint,
  'the four in-window events plus the new reservation count toward the limit'
);

RESET ROLE;

SELECT throws_ok(
  $$SELECT public.record_phone_verification(
    '4b2a0000-0000-0000-0000-000000000001',
    '4b2a0000-0000-0000-0001-000000000001'
  )$$,
  '42883',
  NULL,
  'the former two-argument verification function cannot be called'
);

-- Manual concurrent send test, two independent sessions:
-- 1. Reserve twice simultaneously for one member. Exactly one call may
--    reserve; the other must receive resend_cooldown or
--    verification_check_in_progress. Confirm one ledger row was added.
-- 2. Repeat with different members sharing a phone. Under the phone advisory
--    lock, no more than five reservations may be accepted in a rolling window.
-- 3. Concurrently claim the same challenge. Exactly one claim succeeds.
-- 4. Change the phone in one session while another holds a claim. Finalization
--    with the old claim must not verify the new phone.

SELECT * FROM finish();
ROLLBACK;
