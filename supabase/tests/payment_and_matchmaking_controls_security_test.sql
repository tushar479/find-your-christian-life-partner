-- Run only against an isolated disposable database with the pending migration applied.
-- Do not run against hosted environments. All synthetic records are rolled back.
BEGIN;
SELECT no_plan();

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  ('79000000-0000-4000-8000-000000000001', 'auto-a@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('79000000-0000-4000-8000-000000000002', 'auto-b@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('79000000-0000-4000-8000-000000000003', 'auto-other@example.invalid', pg_catalog.now(), '{}'::jsonb),
  ('79000000-0000-4000-8000-000000000004', 'auto-admin@example.invalid', pg_catalog.now(), '{}'::jsonb);

UPDATE public.users SET role = 'admin', account_status = 'active'
WHERE id = '79000000-0000-4000-8000-000000000004';
INSERT INTO public.profiles (user_id, discovery_id, profile_status, display_first_name)
VALUES
  ('79000000-0000-4000-8000-000000000001', '79400000-0000-4000-8000-000000000001', 'approved', 'A'),
  ('79000000-0000-4000-8000-000000000002', '79400000-0000-4000-8000-000000000002', 'approved', 'B'),
  ('79000000-0000-4000-8000-000000000003', '79400000-0000-4000-8000-000000000003', 'under_review', 'C');

UPDATE public.consent_documents SET is_current = false WHERE is_current;
INSERT INTO public.consent_documents (consent_type, version, content_hash, document_url, effective_at, is_current)
SELECT item.type, 'matchmaking-control-test', pg_catalog.repeat('a', 64),
       'https://example.invalid/consent', pg_catalog.now() - INTERVAL '1 day', true
FROM pg_catalog.unnest(ARRAY[
  'terms', 'privacy', 'matrimonial_data_processing', 'approved_profile_visibility', 'final_declaration'
]::text[]) AS item(type);
INSERT INTO public.consent_records (user_id, document_id)
SELECT account.id, document.id
FROM public.users AS account CROSS JOIN public.consent_documents AS document
WHERE account.id IN (
  '79000000-0000-4000-8000-000000000001',
  '79000000-0000-4000-8000-000000000002',
  '79000000-0000-4000-8000-000000000003'
) AND document.version = 'matchmaking-control-test';
INSERT INTO private.consent_active_acceptances (user_id, document_id, consent_record_id)
SELECT record.user_id, record.document_id, record.id
FROM public.consent_records AS record
JOIN public.consent_documents AS document ON document.id = record.document_id
WHERE document.version = 'matchmaking-control-test';

INSERT INTO public.private_contacts (user_id, phone_country_code, phone_number, phone_e164)
VALUES ('79000000-0000-4000-8000-000000000002', '+1', '5550101002', '+15550101002');
UPDATE public.private_contacts
SET verified_phone_e164 = phone_e164, phone_verified_at = pg_catalog.now()
WHERE user_id = '79000000-0000-4000-8000-000000000002';

SELECT ok(
  (SELECT NOT payments_enabled AND temporary_free_access_enabled
   FROM private.matchmaking_settings WHERE singleton_id),
  'launch defaults disable payments and enable temporary free access'
);
SELECT ok(
  private.member_discovery_authorized('79000000-0000-4000-8000-000000000001'),
  'an eligible approved unpaid member has temporary access by default'
);
SELECT ok(
  NOT pg_catalog.has_table_privilege('authenticated', 'private.matchmaking_settings', 'UPDATE')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.member_automatic_contact_preferences', 'SELECT')
  AND NOT pg_catalog.has_table_privilege('authenticated', 'private.member_automatic_contact_preferences', 'UPDATE'),
  'settings and automatic contact choices cannot be accessed directly'
);

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.admin_set_matchmaking_setting('payments_enabled', false)$$,
  '42501', 'admin_required', 'a member cannot change payment settings'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(public.admin_set_matchmaking_setting('payments_enabled', true), 'payments can also be enabled with free access');
SELECT ok(
  (SELECT payments_enabled AND temporary_free_access_enabled FROM public.get_matchmaking_settings()),
  'both settings can be enabled independently'
);
SELECT ok(public.admin_set_matchmaking_setting('temporary_free_access_enabled', false), 'admin independently disables free access');
SELECT ok(
  (SELECT payments_enabled AND NOT temporary_free_access_enabled FROM public.get_matchmaking_settings()),
  'normal paid operation can be restored independently'
);
SELECT ok(public.admin_set_matchmaking_setting('payments_enabled', false), 'payments can be disabled without free access');
SELECT ok(
  (SELECT NOT payments_enabled AND NOT temporary_free_access_enabled FROM public.get_matchmaking_settings()),
  'both settings can be disabled independently'
);
SELECT ok(public.admin_set_matchmaking_setting('temporary_free_access_enabled', true), 'restore free access for subsequent checks');
RESET ROLE;
SELECT ok(
  (SELECT NOT payments_enabled AND temporary_free_access_enabled
   FROM private.matchmaking_settings WHERE singleton_id),
  'payments off and free access on are retained independently'
);
SELECT ok(
  private.member_discovery_authorized('79000000-0000-4000-8000-000000000001')
  AND NOT private.member_discovery_authorized('79000000-0000-4000-8000-000000000003'),
  'free access permits an approved pending member but not an unapproved profile'
);

INSERT INTO public.member_interests (sender_user_id, recipient_user_id, status)
VALUES ('79000000-0000-4000-8000-000000000001', '79000000-0000-4000-8000-000000000002', 'pending');
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.open_member_conversation('79400000-0000-4000-8000-000000000002')$$,
  '42501', 'member_communication_forbidden', 'pending interests cannot reveal contacts'
);
RESET ROLE;

UPDATE public.member_interests SET status = 'accepted', accepted_at = pg_catalog.now()
WHERE sender_user_id = '79000000-0000-4000-8000-000000000001'
  AND recipient_user_id = '79000000-0000-4000-8000-000000000002';
SELECT set_config('matchmaking.test_conversation_id', private.ensure_member_conversation(
  '79000000-0000-4000-8000-000000000001',
  '79000000-0000-4000-8000-000000000002'
)::text, true);

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(
  (SELECT NOT share_email AND NOT share_phone AND contact_email IS NULL
   FROM public.get_own_automatic_contact_preferences()),
  'automatic sharing has no fields selected before opt-in'
);
SELECT is((SELECT count(*) FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)), 0::bigint,
  'existing members share no fields automatically without explicit opt-in');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.set_own_automatic_contact_preferences(true, 'contact-b@example.invalid', false, NULL)$$,
  '22023', 'automatic_contact_acknowledgement_required', 'direct RPC cannot enable email without acknowledging the consent version'
);
SELECT throws_ok(
  $$SELECT public.set_own_automatic_contact_preferences(false, NULL, true, 'outdated')$$,
  '22023', 'automatic_contact_acknowledgement_required', 'direct RPC cannot enable phone with a different consent version'
);
SELECT ok(
  (SELECT NOT share_email AND NOT share_phone FROM public.get_own_automatic_contact_preferences()),
  'rejected direct RPC calls leave both fields unshared'
);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT count(*) FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)),
  0::bigint, 'rejected direct RPC calls do not disclose the peer''s contact details'
);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$SELECT public.set_own_automatic_contact_preferences(true, 'auto-b@example.invalid', false, 'automatic-contact-v1')$$,
  '22023', 'automatic_contact_email_invalid', 'new automatic sharing cannot designate the login email'
);
SELECT ok(public.set_own_automatic_contact_preferences(true, 'contact-b@example.invalid', true, 'automatic-contact-v1'),
  'member explicitly authorizes a designated email and verified phone');
RESET ROLE;
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.member_automatic_contact_preferences
    WHERE user_id = '79000000-0000-4000-8000-000000000002'
      AND share_email AND share_phone AND consent_version = 'automatic-contact-v1'
  )
  AND EXISTS (
    SELECT 1 FROM public.audit_log
    WHERE actor_user_id = '79000000-0000-4000-8000-000000000002'
      AND action_type = 'automatic_contact_preferences_changed'
      AND reason_code = 'automatic-contact-v1:true:true'
  ),
  'affirmative field selections and their consent version are recorded and audited'
);

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)), 2::bigint,
  'accepted connection can view both specifically authorized fields');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'a third member cannot access a different conversation'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(public.set_own_automatic_contact_preferences(true, 'contact-b@example.invalid', false, 'automatic-contact-v1'), 'member selects email only');
SELECT throws_ok(
  $$SELECT public.set_own_automatic_contact_preferences(true, 'contact-b@example.invalid', true, NULL)$$,
  '22023', 'automatic_contact_acknowledgement_required', 'an unacknowledged RPC cannot add a phone to an existing email grant'
);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT contact_type FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)),
  'email'::text, 'email-only selection does not reveal the phone'
);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(public.set_own_automatic_contact_preferences(false, NULL, true, 'automatic-contact-v1'), 'member withdraws automatic email sharing');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)), 1::bigint,
  'withdrawn email is hidden while authorized phone remains available');
RESET ROLE;

INSERT INTO private.member_contact_sharing_requests (
  conversation_id, requester_user_id, recipient_user_id, status, accepted_at
) VALUES (
  pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid,
  '79000000-0000-4000-8000-000000000001',
  '79000000-0000-4000-8000-000000000002', 'accepted', pg_catalog.now()
);
INSERT INTO private.member_contact_sharing_consents (
  conversation_id, owner_user_id, recipient_user_id, contact_type
) VALUES (
  pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid,
  '79000000-0000-4000-8000-000000000002',
  '79000000-0000-4000-8000-000000000001', 'email'
);
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(public.set_own_automatic_contact_preferences(false, NULL, false, NULL),
  'all automatic sharing can be withdrawn without acknowledgement');
RESET ROLE;
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.member_automatic_contact_preferences
    WHERE user_id = '79000000-0000-4000-8000-000000000002'
      AND NOT share_email AND NOT share_phone AND consent_version IS NULL
  )
  AND EXISTS (
    SELECT 1 FROM public.audit_log
    WHERE actor_user_id = '79000000-0000-4000-8000-000000000002'
      AND action_type = 'automatic_contact_preferences_changed'
      AND reason_code = 'withdrawn:false:false'
  ),
  'full withdrawal clears the active consent version and is audited separately'
);
SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT contact_value FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)
   WHERE contact_type = 'email'),
  'auto-b@example.invalid'::text,
  'a separately granted sign-in email survives automatic sharing withdrawal'
);
SELECT is(
  (SELECT count(*) FROM public.get_member_shared_contacts(pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid)),
  1::bigint, 'full automatic withdrawal leaves only the separate per-connection grant'
);
RESET ROLE;
UPDATE private.member_contact_sharing_consents SET revoked_at = pg_catalog.now()
WHERE conversation_id = pg_catalog.current_setting('matchmaking.test_conversation_id')::uuid
  AND contact_type = 'email';

DELETE FROM private.consent_active_acceptances AS active
USING public.consent_documents AS document
WHERE active.document_id = document.id AND document.consent_type = 'matrimonial_data_processing'
  AND active.user_id = '79000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'missing required consent suppresses automatic disclosure'
);
RESET ROLE;
INSERT INTO private.consent_active_acceptances (user_id, document_id, consent_record_id)
SELECT record.user_id, record.document_id, record.id
FROM public.consent_records AS record
JOIN public.consent_documents AS document ON document.id = record.document_id
WHERE record.user_id = '79000000-0000-4000-8000-000000000001'
  AND document.consent_type = 'matrimonial_data_processing' AND document.version = 'matchmaking-control-test';

UPDATE public.member_interests
SET status = 'declined', accepted_at = NULL, declined_at = pg_catalog.now()
WHERE sender_user_id = '79000000-0000-4000-8000-000000000001'
  AND recipient_user_id = '79000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'a rejected interest cannot disclose contacts'
);
RESET ROLE;
UPDATE public.member_interests
SET status = 'accepted', accepted_at = pg_catalog.now(), declined_at = NULL
WHERE sender_user_id = '79000000-0000-4000-8000-000000000001'
  AND recipient_user_id = '79000000-0000-4000-8000-000000000002';

INSERT INTO public.member_blocks (blocker_user_id, blocked_user_id)
VALUES ('79000000-0000-4000-8000-000000000001', '79000000-0000-4000-8000-000000000002');
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'blocking prevents all contact disclosure'
);
RESET ROLE;

UPDATE public.member_blocks SET unblocked_at = pg_catalog.now()
WHERE blocker_user_id = '79000000-0000-4000-8000-000000000001'
  AND blocked_user_id = '79000000-0000-4000-8000-000000000002';
UPDATE public.users SET account_status = 'suspended'
WHERE id = '79000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'suspension prevents contact disclosure'
);
RESET ROLE;
UPDATE public.users SET account_status = 'deletion_requested'
WHERE id = '79000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'deletion-requested accounts cannot share contacts'
);
RESET ROLE;
UPDATE public.users SET account_status = 'deleted', deleted_at = pg_catalog.now()
WHERE id = '79000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  pg_catalog.format('SELECT * FROM public.get_member_shared_contacts(%L)', pg_catalog.current_setting('matchmaking.test_conversation_id')),
  '42501', 'member_contact_sharing_forbidden', 'deleted accounts cannot share contacts'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '79000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"79000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT ok(public.admin_set_matchmaking_setting('temporary_free_access_enabled', false), 'admin disables temporary access');
RESET ROLE;
SELECT ok(
  NOT private.member_discovery_authorized('79000000-0000-4000-8000-000000000001'),
  'an unpaid member loses temporary access when it is disabled'
);
UPDATE public.users SET account_status = 'active'
WHERE id = '79000000-0000-4000-8000-000000000001';
INSERT INTO public.payments (
  id, user_id, provider, payment_type, amount_minor, currency,
  application_idempotency_key, provider_payment_id, status, paid_at
) VALUES (
  '79100000-0000-4000-8000-000000000001',
  '79000000-0000-4000-8000-000000000001', 'test_provider', 'membership', 10000, 'USD',
  'matchmaking-paid-test', 'matchmaking-paid-test', 'paid', pg_catalog.now()
);
INSERT INTO private.memberships (user_id, verified_payment_id, starts_at, expires_at)
VALUES (
  '79000000-0000-4000-8000-000000000001', '79100000-0000-4000-8000-000000000001',
  pg_catalog.now() - INTERVAL '1 minute',
  pg_catalog.now() - INTERVAL '1 minute' + INTERVAL '12 months'
);
SELECT ok(
  private.member_discovery_authorized('79000000-0000-4000-8000-000000000001'),
  'a paid member retains access when temporary access and payments are disabled'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.audit_log WHERE action_type = 'matchmaking_setting_changed')
  AND EXISTS (SELECT 1 FROM public.audit_log WHERE action_type = 'automatic_contact_preferences_changed'),
  'setting changes and affirmative contact choices are audited'
);

SELECT * FROM finish();
ROLLBACK;
