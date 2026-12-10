-- F2-B private communications security tests.
-- Run only against an isolated disposable Supabase database after all
-- migrations and current consent documents are installed. Never run on hosted
-- DEV. Every synthetic row is rolled back at the end of this transaction.

BEGIN;

SELECT no_plan();

INSERT INTO auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
)
VALUES
  ('78000000-0000-4000-8000-000000000001', 'f2b-a@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000002', 'f2b-b@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000003', 'f2b-outsider@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000004', 'f2b-expiring@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000005', 'f2b-suspended@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000006', 'f2b-unapproved@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000007', 'f2b-unpaid@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('78000000-0000-4000-8000-000000000008', 'f2b-admin@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users
SET account_status = 'active'
WHERE id IN (
  '78000000-0000-4000-8000-000000000001',
  '78000000-0000-4000-8000-000000000002',
  '78000000-0000-4000-8000-000000000003',
  '78000000-0000-4000-8000-000000000004',
  '78000000-0000-4000-8000-000000000005',
  '78000000-0000-4000-8000-000000000006',
  '78000000-0000-4000-8000-000000000007',
  '78000000-0000-4000-8000-000000000008'
);

UPDATE public.users
SET role = 'admin'
WHERE id = '78000000-0000-4000-8000-000000000008';

UPDATE public.users
SET account_status = 'suspended'
WHERE id = '78000000-0000-4000-8000-000000000005';

INSERT INTO public.profiles (
  user_id,
  discovery_id,
  profile_status,
  display_first_name,
  date_of_birth,
  gender,
  country_code,
  state_province,
  city,
  denomination_code,
  baptized,
  education_level,
  occupation_category
)
VALUES
  ('78000000-0000-4000-8000-000000000001', '78400000-0000-4000-8000-000000000001', 'approved', 'F2B A', DATE '1990-01-01', 'female', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000002', '78400000-0000-4000-8000-000000000002', 'approved', 'F2B B', DATE '1991-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000003', '78400000-0000-4000-8000-000000000003', 'approved', 'F2B C', DATE '1992-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000004', '78400000-0000-4000-8000-000000000004', 'approved', 'F2B D', DATE '1993-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000005', '78400000-0000-4000-8000-000000000005', 'approved', 'F2B E', DATE '1994-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000006', '78400000-0000-4000-8000-000000000006', 'under_review', 'F2B F', DATE '1995-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering'),
  ('78000000-0000-4000-8000-000000000007', '78400000-0000-4000-8000-000000000007', 'approved', 'F2B G', DATE '1996-01-01', 'male', 'US', 'California', 'San Diego', 'baptist', true, 'bachelors', 'engineering');

UPDATE public.consent_documents
SET is_current = false
WHERE consent_type = 'approved_profile_visibility'
  AND is_current;

INSERT INTO public.consent_documents (
  id,
  consent_type,
  version,
  content_hash,
  document_url,
  effective_at,
  is_current
)
VALUES (
  '78500000-0000-4000-8000-000000000001',
  'approved_profile_visibility',
  'f2b-test-1',
  repeat('a', 64),
  'https://example.invalid/f2b-test-consent',
  pg_catalog.statement_timestamp() - INTERVAL '1 day',
  true
);

INSERT INTO public.consent_records (id, user_id, document_id)
VALUES
  ('78600000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000001', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000002', '78000000-0000-4000-8000-000000000002', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000003', '78000000-0000-4000-8000-000000000003', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000004', '78000000-0000-4000-8000-000000000004', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000005', '78000000-0000-4000-8000-000000000005', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000006', '78000000-0000-4000-8000-000000000006', '78500000-0000-4000-8000-000000000001'),
  ('78600000-0000-4000-8000-000000000007', '78000000-0000-4000-8000-000000000007', '78500000-0000-4000-8000-000000000001');

INSERT INTO private.consent_active_acceptances (
  user_id,
  document_id,
  consent_record_id
)
SELECT record.user_id, record.document_id, record.id
FROM public.consent_records AS record
WHERE record.document_id =
  '78500000-0000-4000-8000-000000000001';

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
VALUES
  ('78100000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000001', 'test_provider', 'membership', 10000, 'USD', 'f2b-a', 'f2b-payment-a', 'paid', pg_catalog.now()),
  ('78100000-0000-4000-8000-000000000002', '78000000-0000-4000-8000-000000000002', 'test_provider', 'membership', 10000, 'USD', 'f2b-b', 'f2b-payment-b', 'paid', pg_catalog.now()),
  ('78100000-0000-4000-8000-000000000003', '78000000-0000-4000-8000-000000000003', 'test_provider', 'membership', 10000, 'USD', 'f2b-c', 'f2b-payment-c', 'paid', pg_catalog.now()),
  ('78100000-0000-4000-8000-000000000004', '78000000-0000-4000-8000-000000000004', 'test_provider', 'membership', 10000, 'USD', 'f2b-d', 'f2b-payment-d', 'paid', pg_catalog.now()),
  ('78100000-0000-4000-8000-000000000005', '78000000-0000-4000-8000-000000000005', 'test_provider', 'membership', 10000, 'USD', 'f2b-e', 'f2b-payment-e', 'paid', pg_catalog.now()),
  ('78100000-0000-4000-8000-000000000006', '78000000-0000-4000-8000-000000000006', 'test_provider', 'membership', 10000, 'USD', 'f2b-f', 'f2b-payment-f', 'paid', pg_catalog.now());

INSERT INTO private.memberships (
  user_id,
  verified_payment_id,
  starts_at,
  expires_at
)
VALUES
  ('78000000-0000-4000-8000-000000000001', '78100000-0000-4000-8000-000000000001', pg_catalog.now() - INTERVAL '1 minute', pg_catalog.now() + INTERVAL '12 months'),
  ('78000000-0000-4000-8000-000000000002', '78100000-0000-4000-8000-000000000002', pg_catalog.now() - INTERVAL '1 minute', pg_catalog.now() + INTERVAL '12 months'),
  ('78000000-0000-4000-8000-000000000003', '78100000-0000-4000-8000-000000000003', pg_catalog.now() - INTERVAL '1 minute', pg_catalog.now() + INTERVAL '12 months'),
  ('78000000-0000-4000-8000-000000000004', '78100000-0000-4000-8000-000000000004', pg_catalog.now() - INTERVAL '13 months', pg_catalog.now() - INTERVAL '1 month'),
  ('78000000-0000-4000-8000-000000000005', '78100000-0000-4000-8000-000000000005', pg_catalog.now() - INTERVAL '1 minute', pg_catalog.now() + INTERVAL '12 months'),
  ('78000000-0000-4000-8000-000000000006', '78100000-0000-4000-8000-000000000006', pg_catalog.now() - INTERVAL '1 minute', pg_catalog.now() + INTERVAL '12 months');

INSERT INTO public.member_interests (
  sender_user_id,
  recipient_user_id,
  status,
  accepted_at,
  updated_at
)
VALUES
  ('78000000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000004', 'accepted', pg_catalog.now(), pg_catalog.now()),
  ('78000000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000005', 'accepted', pg_catalog.now(), pg_catalog.now()),
  ('78000000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000006', 'accepted', pg_catalog.now(), pg_catalog.now()),
  ('78000000-0000-4000-8000-000000000001', '78000000-0000-4000-8000-000000000007', 'accepted', pg_catalog.now(), pg_catalog.now()),
  ('78000000-0000-4000-8000-000000000004', '78000000-0000-4000-8000-000000000001', 'accepted', pg_catalog.now(), pg_catalog.now());

INSERT INTO public.photos (
  id,
  user_id,
  storage_path,
  is_primary,
  display_order,
  review_status,
  reviewed_at,
  reviewed_by
)
VALUES (
  '78300000-0000-4000-8000-000000000001',
  '78000000-0000-4000-8000-000000000002',
  '78000000-0000-4000-8000-000000000002/78300000-0000-4000-8000-000000000001.webp',
  true,
  1,
  'approved',
  pg_catalog.now(),
  '78000000-0000-4000-8000-000000000008'
);

INSERT INTO public.private_contacts (
  user_id,
  phone_country_code,
  phone_number,
  phone_e164
)
VALUES
  ('78000000-0000-4000-8000-000000000001', '+1', '5550101001', '+15550101001'),
  ('78000000-0000-4000-8000-000000000002', '+1', '5550101002', '+15550101002');

INSERT INTO public.member_reports (
  id,
  reporter_user_id,
  reported_user_id,
  category,
  description
)
VALUES (
  '78700000-0000-4000-8000-000000000001',
  '78000000-0000-4000-8000-000000000001',
  '78000000-0000-4000-8000-000000000002',
  'other',
  'F2-B message moderation fixture.'
);

SELECT ok(
  pg_catalog.to_regprocedure('public.open_member_conversation(uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.list_member_conversations(integer)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.get_member_conversation(uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.list_member_messages(uuid,bigint,bigint,integer)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.send_member_message(uuid,text,uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.mark_member_conversation_read(uuid,bigint)') IS NOT NULL,
  'messaging RPC signatures are installed'
);

SELECT ok(
  pg_catalog.to_regprocedure('public.request_member_contact_sharing(uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.respond_member_contact_sharing_request(uuid,text)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.set_member_contact_consent(uuid,text,boolean)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.get_member_shared_contacts(uuid)') IS NOT NULL,
  'contact-sharing RPC signatures are installed'
);

SELECT ok(
  pg_catalog.to_regprocedure('public.list_member_notifications(integer,timestamptz,uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.mark_member_notification_read(uuid)') IS NOT NULL
  AND pg_catalog.to_regprocedure('public.admin_list_reported_conversation_messages(uuid,bigint,integer)') IS NOT NULL,
  'notification and report-linked moderation RPC signatures are installed'
);

SELECT ok(
  pg_catalog.has_function_privilege('authenticated', 'public.send_member_message(uuid,text,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.send_member_message(uuid,text,uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.send_member_message(uuid,text,uuid)', 'EXECUTE')
  AND pg_catalog.has_function_privilege('authenticated', 'public.get_member_shared_contacts(uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('anon', 'public.get_member_shared_contacts(uuid)', 'EXECUTE')
  AND NOT pg_catalog.has_function_privilege('service_role', 'public.get_member_shared_contacts(uuid)', 'EXECUTE'),
  'communication RPCs are authenticated-only with no service_role execute grant'
);

SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'private.member_messages', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.member_messages', 'INSERT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'private.member_messages', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.member_notifications', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('service_role', 'private.member_notifications', 'SELECT'),
  'private message and notification tables have no direct browser or service_role grants'
);

SELECT ok(
  (
    SELECT bool_and(rowsecurity)
    FROM pg_catalog.pg_class AS class
    JOIN pg_catalog.pg_namespace AS namespace
      ON namespace.oid = class.relnamespace
    WHERE namespace.nspname = 'private'
      AND class.relname IN (
        'member_conversations',
        'member_conversation_participants',
        'member_messages',
        'member_contact_sharing_requests',
        'member_contact_sharing_consents',
        'member_notifications'
      )
  ),
  'all F2-B private tables have RLS enabled'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_info
    WHERE column_info.table_schema = 'private'
      AND column_info.table_name = 'member_notifications'
      AND column_info.column_name IN (
        'body',
        'email',
        'phone',
        'report_description',
        'payment_details',
        'payload'
      )
  )
  AND pg_catalog.pg_get_functiondef(
    'public.send_member_message(uuid,text,uuid)'::regprocedure
  ) LIKE '%member-message-rate:%'
  AND pg_catalog.pg_get_functiondef(
    'public.send_member_message(uuid,text,uuid)'::regprocedure
  ) LIKE '%pg_advisory_xact_lock%',
  'notifications contain no sensitive payload fields and message rate limiting uses a transaction lock'
);

SELECT ok(
  pg_catalog.pg_get_functiondef(
    'private.lock_member_communication_pair(uuid,uuid)'::regprocedure
  ) LIKE '%member-interest:%'
  AND pg_catalog.pg_get_functiondef(
    'public.block_member(uuid)'::regprocedure
  ) LIKE '%lock_member_communication_pair%'
  AND pg_catalog.pg_get_functiondef(
    'public.unblock_member(uuid)'::regprocedure
  ) LIKE '%lock_member_communication_pair%'
  AND pg_catalog.pg_get_functiondef(
    'public.send_member_message(uuid,text,uuid)'::regprocedure
  ) LIKE '%lock_member_communication_pair%',
  'message writes, blocking, and unblocking share the F2-A pair lock'
);

WITH read_functions AS (
  SELECT
    pg_catalog.pg_get_functiondef(
      'public.get_member_conversation(uuid)'::regprocedure
    ) AS conversation,
    pg_catalog.pg_get_functiondef(
      'public.list_member_messages(uuid,bigint,bigint,integer)'::regprocedure
    ) AS messages,
    pg_catalog.pg_get_functiondef(
      'public.get_member_shared_contacts(uuid)'::regprocedure
    ) AS contacts,
    pg_catalog.pg_get_functiondef(
      'public.list_member_conversations(integer)'::regprocedure
    ) AS conversations,
    pg_catalog.pg_get_functiondef(
      'public.list_member_contact_sharing_requests()'::regprocedure
    ) AS contact_requests
)
SELECT ok(
  pg_catalog.strpos(
    conversation,
    'PERFORM private.lock_member_communication_pair'
  ) > 0
  AND pg_catalog.strpos(
    conversation,
    'PERFORM private.lock_member_communication_pair'
  ) < pg_catalog.strpos(
    conversation,
    'IF NOT private.member_conversation_authorized'
  )
  AND pg_catalog.strpos(
    messages,
    'PERFORM private.lock_member_communication_pair'
  ) > 0
  AND pg_catalog.strpos(
    messages,
    'PERFORM private.lock_member_communication_pair'
  ) < pg_catalog.strpos(
    messages,
    'IF NOT private.member_conversation_authorized'
  )
  AND pg_catalog.strpos(
    contacts,
    'PERFORM private.lock_member_communication_pair'
  ) > 0
  AND pg_catalog.strpos(
    contacts,
    'PERFORM private.lock_member_communication_pair'
  ) < pg_catalog.strpos(
    contacts,
    'IF NOT private.member_conversation_authorized'
  )
  AND conversations LIKE '%peer_profile.user_id = ANY(v_locked_peer_user_ids)%'
  AND pg_catalog.strpos(
    conversations,
    'PERFORM private.lock_member_communication_pair'
  ) > 0
  AND pg_catalog.strpos(
    conversations,
    'PERFORM private.lock_member_communication_pair'
  ) < pg_catalog.strpos(conversations, 'RETURN QUERY')
  AND pg_catalog.substr(
    conversations,
    pg_catalog.strpos(conversations, 'RETURN QUERY')
  ) LIKE '%private.member_communication_pair_authorized%'
  AND contact_requests LIKE '%peer_profile.user_id = ANY(v_locked_peer_user_ids)%'
  AND pg_catalog.strpos(
    contact_requests,
    'PERFORM private.lock_member_communication_pair'
  ) > 0
  AND pg_catalog.strpos(
    contact_requests,
    'PERFORM private.lock_member_communication_pair'
  ) < pg_catalog.strpos(contact_requests, 'RETURN QUERY')
  AND pg_catalog.substr(
    contact_requests,
    pg_catalog.strpos(contact_requests, 'RETURN QUERY')
  ) LIKE '%private.member_communication_pair_authorized%'
  AND (
    SELECT pg_catalog.bool_and(proc.provolatile = 'v')
    FROM pg_catalog.pg_proc AS proc
    WHERE proc.oid IN (
      'public.get_member_conversation(uuid)'::regprocedure,
      'public.list_member_messages(uuid,bigint,bigint,integer)'::regprocedure,
      'public.get_member_shared_contacts(uuid)'::regprocedure,
      'public.list_member_conversations(integer)'::regprocedure,
      'public.list_member_contact_sharing_requests()'::regprocedure
    )
  ),
  'private read RPCs lock candidate pairs and recheck current authorization'
)
FROM read_functions;

SELECT ok(
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.search_discoverable_members(text,integer,integer,smallint,smallint,text,text,text,text,text,boolean)',
    'EXECUTE'
  )
  AND pg_catalog.has_function_privilege(
    'authenticated',
    'public.list_own_accepted_connections()',
    'EXECUTE'
  )
  AND pg_catalog.pg_get_functiondef(
    'public.accept_member_interest(uuid)'::regprocedure
  ) LIKE '%member_discovery_authorized%'
  AND pg_catalog.pg_get_functiondef(
    'public.accept_member_interest(uuid)'::regprocedure
  ) LIKE '%member_discovery_target_eligible%',
  'existing F1-A/F2-A discovery and accepted-interest authorization remains intact'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT ok(
  public.send_member_interest('78400000-0000-4000-8000-000000000002'),
  'F2-A interest send succeeds and creates a recipient notification'
);
SELECT ok(
  public.send_member_interest('78400000-0000-4000-8000-000000000002'),
  'duplicate pending interest remains idempotent'
);

RESET ROLE;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_notifications
    WHERE recipient_user_id = '78000000-0000-4000-8000-000000000002'
      AND event_type = 'interest_received'
  ),
  1,
  'duplicate pending interest does not duplicate its notification'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.accept_member_interest('78400000-0000-4000-8000-000000000001'),
  'F2-A interest acceptance succeeds and creates an acceptance notification'
);
SELECT ok(
  public.accept_member_interest('78400000-0000-4000-8000-000000000001'),
  'duplicate accepted-interest action is idempotent'
);

RESET ROLE;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_notifications
    WHERE recipient_user_id = '78000000-0000-4000-8000-000000000001'
      AND event_type = 'interest_accepted'
  ),
  1,
  'idempotent acceptance does not duplicate its notification'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.open_member_conversation('78400000-0000-4000-8000-000000000002'),
  public.open_member_conversation('78400000-0000-4000-8000-000000000002'),
  'duplicate conversation opens return the same canonical conversation'
);

SELECT throws_ok(
  $$SELECT public.open_member_conversation('78400000-0000-4000-8000-000000000003')$$,
  '42501',
  'member_communication_forbidden',
  'an unaccepted interest cannot open a conversation'
);

SELECT throws_ok(
  $$SELECT public.open_member_conversation('78400000-0000-4000-8000-000000000005')$$,
  '42501',
  'member_communication_forbidden',
  'a suspended member cannot open a conversation'
);

SELECT throws_ok(
  $$SELECT public.open_member_conversation('78400000-0000-4000-8000-000000000006')$$,
  '42501',
  'member_communication_forbidden',
  'an unapproved profile cannot open a conversation'
);

SELECT throws_ok(
  $$SELECT public.open_member_conversation('78400000-0000-4000-8000-000000000007')$$,
  '42501',
  'member_communication_forbidden',
  'an unpaid member cannot open a conversation'
);

RESET ROLE;
SELECT set_config(
  'f2b.conversation_id',
  (
    SELECT id::text
    FROM private.member_conversations
    WHERE participant_a = '78000000-0000-4000-8000-000000000001'
      AND participant_b = '78000000-0000-4000-8000-000000000002'
  ),
  true
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_conversations
    WHERE participant_a = '78000000-0000-4000-8000-000000000001'
      AND participant_b = '78000000-0000-4000-8000-000000000002'
      AND status = 'open'
  ),
  1,
  'only one active canonical conversation exists for the pair'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.get_member_conversation(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )$$,
  '42501',
  'member_conversation_unavailable',
  'a nonparticipant cannot access conversation metadata'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT message_id
    FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'First private message',
      '78800000-0000-4000-8000-000000000001'
    )
  ),
  (
    SELECT message_id
    FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'First private message',
      '78800000-0000-4000-8000-000000000001'
    )
  ),
  'duplicate client message request IDs return the original message'
);

SELECT throws_ok(
  $$SELECT * FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      pg_catalog.repeat('x', 2001),
      '78800000-0000-4000-8000-000000000002'
    )$$,
  '22023',
  'member_message_invalid',
  'message length cannot exceed 2,000 characters'
);

SELECT throws_ok(
  $$SELECT * FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      '   ',
      '78800000-0000-4000-8000-000000000003'
    )$$,
  '22023',
  'member_message_invalid',
  'whitespace-only messages are rejected'
);
SELECT throws_ok(
  $$SELECT * FROM public.list_member_messages(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      NULL,
      NULL,
      51
    )$$,
  '22023',
  'member_message_page_invalid',
  'message pagination is capped at fifty rows'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_messages
    WHERE sender_user_id = '78000000-0000-4000-8000-000000000001'
      AND client_request_id = '78800000-0000-4000-8000-000000000001'
  ),
  1,
  'message retries create only one database row'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.mark_member_conversation_read(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    1
  ),
  'a participant can advance their own read cursor to an existing message'
);
SELECT ok(
  public.mark_member_conversation_read(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    0
  ),
  'read cursor updates accept an older cursor without moving backward'
);
SELECT throws_ok(
  $$SELECT public.mark_member_conversation_read(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      999
    )$$,
  '22023',
  'member_message_read_position_invalid',
  'a read cursor cannot advance beyond an existing message'
);
SELECT throws_ok(
  $$UPDATE private.member_conversation_participants
    SET last_read_message_number = 0
    WHERE conversation_id =
      pg_catalog.current_setting('f2b.conversation_id')::uuid
      AND user_id = '78000000-0000-4000-8000-000000000001'$$,
  '42501',
  NULL,
  'a member cannot update another participant read cursor directly'
);
RESET ROLE;

SELECT is(
  (
    SELECT last_read_message_number
    FROM private.member_conversation_participants
    WHERE conversation_id = (
      SELECT id
      FROM private.member_conversations
      WHERE participant_a = '78000000-0000-4000-8000-000000000001'
        AND participant_b = '78000000-0000-4000-8000-000000000002'
    )
      AND user_id = '78000000-0000-4000-8000-000000000002'
  ),
  1::bigint,
  'read cursor is monotonic'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $block$
DECLARE
  v_index integer;
BEGIN
  FOR v_index IN 1..29 LOOP
    PERFORM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'Rate limit test ' || v_index::text,
      pg_catalog.gen_random_uuid()
    );
  END LOOP;
END;
$block$;

SELECT throws_ok(
  $$SELECT * FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'The 31st message',
      '78800000-0000-4000-8000-000000000004'
    )$$,
  'P0001',
  'member_message_rate_limited',
  'the 31st message in a rolling hour is rejected'
);

SELECT is(
  (
    SELECT message_id
    FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'First private message',
      '78800000-0000-4000-8000-000000000001'
    )
  ),
  (
    SELECT id
    FROM private.member_messages
    WHERE sender_user_id = '78000000-0000-4000-8000-000000000001'
      AND client_request_id = '78800000-0000-4000-8000-000000000001'
  ),
  'a retry at the rate limit is not treated as a new message'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_messages
    WHERE sender_user_id = '78000000-0000-4000-8000-000000000001'
      AND created_at >= pg_catalog.statement_timestamp() - INTERVAL '60 minutes'
  ),
  30,
  'the sender has exactly thirty messages in the rolling test window'
);
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_notifications
    WHERE event_type = 'new_message'
      AND recipient_user_id = '78000000-0000-4000-8000-000000000002'
  ),
  30,
  'message retry does not duplicate its notification'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.open_member_conversation(
      '78400000-0000-4000-8000-000000000001'
    )$$,
  '42501',
  'member_communication_forbidden',
  'an expired member cannot open or send messages'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  public.request_member_contact_sharing('78400000-0000-4000-8000-000000000002'),
  public.request_member_contact_sharing('78400000-0000-4000-8000-000000000002'),
  'duplicate contact-sharing requests return the existing request'
);
RESET ROLE;
SELECT set_config(
  'f2b.contact_request_id',
  (
    SELECT id::text
    FROM private.member_contact_sharing_requests
    WHERE requester_user_id = '78000000-0000-4000-8000-000000000001'
      AND recipient_user_id = '78000000-0000-4000-8000-000000000002'
  ),
  true
);

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_notifications
    WHERE recipient_user_id = '78000000-0000-4000-8000-000000000002'
      AND event_type = 'contact_sharing_request'
  ),
  1,
  'duplicate contact-sharing request does not duplicate its notification'
);
SELECT set_config(
  'f2b.b_notification_id',
  (
    SELECT id::text
    FROM private.member_notifications
    WHERE recipient_user_id = '78000000-0000-4000-8000-000000000002'
      AND event_type = 'contact_sharing_request'
  ),
  true
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  public.mark_member_notification_read(
    pg_catalog.current_setting('f2b.b_notification_id')::uuid
  ),
  false,
  'a member cannot mark another recipient notification as read'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.respond_member_contact_sharing_request(
    pg_catalog.current_setting('f2b.contact_request_id')::uuid,
    'accepted'
  ),
  'recipient can accept a contact-sharing request'
);
SELECT ok(
  public.respond_member_contact_sharing_request(
    pg_catalog.current_setting('f2b.contact_request_id')::uuid,
    'accepted'
  ),
  'repeated acceptance is idempotent'
);
SELECT ok(
  public.mark_member_notification_read(
    pg_catalog.current_setting('f2b.b_notification_id')::uuid
  ),
  'a recipient can mark their own notification as read'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_contact_sharing_consents
  ),
  0,
  'accepting a request does not create field-sharing consent'
);
SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_member_shared_contacts(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )
  ),
  0,
  'accepted contact-sharing request reveals no fields before separate consent'
);
RESET ROLE;

SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM private.member_notifications
    WHERE recipient_user_id = '78000000-0000-4000-8000-000000000001'
      AND event_type = 'contact_sharing_accepted'
  ),
  1,
  'repeated acceptance does not duplicate its notification'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.set_member_contact_consent(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'phone',
      true
    )$$,
  'P0001',
  'member_contact_phone_unverified',
  'unverified phone numbers cannot be authorized for sharing'
);
SELECT ok(
  public.set_member_contact_consent(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    'email',
    true
  ),
  'a member can explicitly authorize their own email field'
);
RESET ROLE;

UPDATE public.private_contacts
SET verified_phone_e164 = phone_e164,
    phone_verified_at = pg_catalog.statement_timestamp()
WHERE user_id IN (
  '78000000-0000-4000-8000-000000000001',
  '78000000-0000-4000-8000-000000000002'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.set_member_contact_consent(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    'email',
    true
  ),
  'the second member separately consents to sharing their own email'
);
SELECT ok(
  public.set_member_contact_consent(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    'phone',
    true
  ),
  'a member can share a verified phone field after explicit consent'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_member_shared_contacts(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )
  ),
  1,
  'only the specifically consented email field is disclosed to the recipient'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.set_member_contact_consent(
    pg_catalog.current_setting('f2b.conversation_id')::uuid,
    'email',
    false
  ),
  'a member can revoke their own field-specific consent'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_member_shared_contacts(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )
  ),
  0,
  'revoked consent immediately prevents subsequent disclosure'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT pg_catalog.count(*)::integer FROM public.list_member_notifications(50, NULL, NULL)),
  2,
  'notification listing is bound to the authenticated recipient'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (
    SELECT pg_catalog.count(*)::integer
    FROM public.get_member_shared_contacts(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )
  ),
  2,
  'a member can receive only the peer fields they explicitly authorized'
);
SELECT throws_ok(
  $$SELECT * FROM public.admin_list_reported_conversation_messages(
      '78700000-0000-4000-8000-000000000001',
      NULL,
      10
    )$$,
  '42501',
  'admin_access_required',
  'ordinary members cannot access report-linked message history'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000008', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000008","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  (
    SELECT pg_catalog.count(*) > 0
    FROM public.admin_list_reported_conversation_messages(
      '78700000-0000-4000-8000-000000000001',
      NULL,
      100
    )
  ),
  'authorized administrators can review bounded report-linked message history'
);
RESET ROLE;

SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.audit_log AS log
    WHERE log.actor_user_id = '78000000-0000-4000-8000-000000000008'
      AND log.action_type = 'view_reported_conversation_messages'
      AND log.target_id = '78700000-0000-4000-8000-000000000001'
      AND log.member_message IS NULL
  ),
  'moderation message reads are audited without copying message content into the audit log'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.block_member('78400000-0000-4000-8000-000000000002'),
  'blocking a connection succeeds'
);
SELECT throws_ok(
  $$SELECT * FROM public.list_member_messages(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      NULL,
      NULL,
      10
    )$$,
  '42501',
  'member_conversation_unavailable',
  'blocking immediately denies subsequent conversation reads'
);
SELECT throws_ok(
  $$SELECT * FROM public.send_member_message(
      pg_catalog.current_setting('f2b.conversation_id')::uuid,
      'Blocked send',
      '78800000-0000-4000-8000-000000000005'
    )$$,
  '42501',
  'member_conversation_unavailable',
  'blocking immediately denies new messages'
);
SELECT throws_ok(
  $$SELECT * FROM public.get_member_shared_contacts(
      pg_catalog.current_setting('f2b.conversation_id')::uuid
    )$$,
  '42501',
  'member_contact_sharing_forbidden',
  'blocking immediately denies contact disclosure'
);
RESET ROLE;

SELECT is(
  (
    SELECT status
    FROM private.member_conversations
    WHERE participant_a = '78000000-0000-4000-8000-000000000001'
      AND participant_b = '78000000-0000-4000-8000-000000000002'
  ),
  'closed',
  'blocking closes the conversation while retaining message history'
);

SELECT set_config('request.jwt.claim.sub', '78000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"78000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  public.unblock_member('78400000-0000-4000-8000-000000000002'),
  'unblocking removes the directional block'
);
SELECT throws_ok(
  $$SELECT public.open_member_conversation(
      '78400000-0000-4000-8000-000000000002'
    )$$,
  '42501',
  'member_conversation_unavailable',
  'unblocking does not reopen a closed conversation'
);
RESET ROLE;

SELECT ok(
  (
    SELECT pg_catalog.count(*) > 0
    FROM private.member_messages AS message
    JOIN private.member_conversations AS conversation
      ON conversation.id = message.conversation_id
    WHERE conversation.participant_a = '78000000-0000-4000-8000-000000000001'
      AND conversation.participant_b = '78000000-0000-4000-8000-000000000002'
  ),
  'message history remains stored after block and unblock for audited moderation'
);

SELECT * FROM finish();
ROLLBACK;
