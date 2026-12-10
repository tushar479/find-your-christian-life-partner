BEGIN;

-- Recovery: revoke authenticated EXECUTE on the F2-B public RPCs to pause
-- communication features. Keep communication records; no automatic retention
-- deletion is performed by this migration.

CREATE TABLE private.member_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  participant_b uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'open',
  last_message_number bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  closed_at timestamptz,
  close_reason text,
  CONSTRAINT member_conversations_canonical_pair
    CHECK (participant_a < participant_b),
  CONSTRAINT member_conversations_status_valid
    CHECK (status IN ('open', 'closed')),
  CONSTRAINT member_conversations_message_number_valid
    CHECK (last_message_number >= 0),
  CONSTRAINT member_conversations_close_state_valid
    CHECK (
      (status = 'open' AND closed_at IS NULL AND close_reason IS NULL)
      OR (
        status = 'closed'
        AND closed_at IS NOT NULL
        AND close_reason = 'blocked'
      )
    ),
  CONSTRAINT member_conversations_pair_unique
    UNIQUE (participant_a, participant_b)
);

CREATE INDEX member_conversations_a_updated_idx
  ON private.member_conversations (participant_a, updated_at DESC, id DESC)
  WHERE status = 'open';
CREATE INDEX member_conversations_b_updated_idx
  ON private.member_conversations (participant_b, updated_at DESC, id DESC)
  WHERE status = 'open';

CREATE TABLE private.member_conversation_participants (
  conversation_id uuid NOT NULL
    REFERENCES private.member_conversations(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  last_read_message_number bigint NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  PRIMARY KEY (conversation_id, user_id),
  CONSTRAINT member_conversation_participant_read_cursor_valid
    CHECK (last_read_message_number >= 0)
);

CREATE INDEX member_conversation_participants_user_idx
  ON private.member_conversation_participants (user_id, conversation_id);

CREATE TABLE private.member_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  sender_user_id uuid NOT NULL,
  message_number bigint NOT NULL,
  client_request_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  CONSTRAINT member_messages_participant_fk
    FOREIGN KEY (conversation_id, sender_user_id)
    REFERENCES private.member_conversation_participants(
      conversation_id,
      user_id
    )
    ON DELETE RESTRICT,
  CONSTRAINT member_messages_number_valid
    CHECK (message_number > 0),
  CONSTRAINT member_messages_body_valid
    CHECK (
      body = pg_catalog.btrim(body)
      AND body <> ''
      AND pg_catalog.char_length(body) <= 2000
    ),
  CONSTRAINT member_messages_conversation_number_unique
    UNIQUE (conversation_id, message_number),
  CONSTRAINT member_messages_sender_request_unique
    UNIQUE (sender_user_id, client_request_id)
);

CREATE INDEX member_messages_conversation_order_idx
  ON private.member_messages (conversation_id, message_number DESC);
CREATE INDEX member_messages_sender_rate_idx
  ON private.member_messages (sender_user_id, created_at DESC);

CREATE TABLE private.member_contact_sharing_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  requester_user_id uuid NOT NULL,
  recipient_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  accepted_at timestamptz,
  declined_at timestamptz,
  CONSTRAINT member_contact_sharing_requests_distinct_members
    CHECK (requester_user_id <> recipient_user_id),
  CONSTRAINT member_contact_sharing_requests_status_valid
    CHECK (status IN ('pending', 'accepted', 'declined')),
  CONSTRAINT member_contact_sharing_requests_state_valid
    CHECK (
      (status = 'pending' AND accepted_at IS NULL AND declined_at IS NULL)
      OR (status = 'accepted' AND accepted_at IS NOT NULL AND declined_at IS NULL)
      OR (status = 'declined' AND accepted_at IS NULL AND declined_at IS NOT NULL)
    ),
  CONSTRAINT member_contact_sharing_requester_fk
    FOREIGN KEY (conversation_id, requester_user_id)
    REFERENCES private.member_conversation_participants(
      conversation_id,
      user_id
    )
    ON DELETE RESTRICT,
  CONSTRAINT member_contact_sharing_recipient_fk
    FOREIGN KEY (conversation_id, recipient_user_id)
    REFERENCES private.member_conversation_participants(
      conversation_id,
      user_id
    )
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX member_contact_sharing_one_active_request
  ON private.member_contact_sharing_requests (
    conversation_id,
    requester_user_id,
    recipient_user_id
  )
  WHERE status IN ('pending', 'accepted');
CREATE INDEX member_contact_sharing_recipient_idx
  ON private.member_contact_sharing_requests (recipient_user_id, created_at DESC);

CREATE TABLE private.member_contact_sharing_consents (
  conversation_id uuid NOT NULL,
  owner_user_id uuid NOT NULL,
  recipient_user_id uuid NOT NULL,
  contact_type text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  revoked_at timestamptz,
  PRIMARY KEY (
    conversation_id,
    owner_user_id,
    recipient_user_id,
    contact_type
  ),
  CONSTRAINT member_contact_sharing_consents_distinct_members
    CHECK (owner_user_id <> recipient_user_id),
  CONSTRAINT member_contact_sharing_consents_type_valid
    CHECK (contact_type IN ('email', 'phone')),
  CONSTRAINT member_contact_sharing_consents_time_valid
    CHECK (revoked_at IS NULL OR revoked_at >= granted_at),
  CONSTRAINT member_contact_sharing_owner_fk
    FOREIGN KEY (conversation_id, owner_user_id)
    REFERENCES private.member_conversation_participants(
      conversation_id,
      user_id
    )
    ON DELETE RESTRICT,
  CONSTRAINT member_contact_sharing_recipient_fk
    FOREIGN KEY (conversation_id, recipient_user_id)
    REFERENCES private.member_conversation_participants(
      conversation_id,
      user_id
    )
    ON DELETE RESTRICT
);

CREATE INDEX member_contact_sharing_active_recipient_idx
  ON private.member_contact_sharing_consents (
    conversation_id,
    recipient_user_id,
    owner_user_id,
    contact_type
  )
  WHERE revoked_at IS NULL;

CREATE TABLE private.member_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  event_type text NOT NULL,
  reference_id uuid NOT NULL,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  read_at timestamptz,
  CONSTRAINT member_notifications_type_valid
    CHECK (
      event_type IN (
        'interest_received',
        'interest_accepted',
        'new_message',
        'contact_sharing_request',
        'contact_sharing_accepted'
      )
    ),
  CONSTRAINT member_notifications_dedupe_key_valid
    CHECK (
      dedupe_key = pg_catalog.btrim(dedupe_key)
      AND dedupe_key <> ''
      AND pg_catalog.char_length(dedupe_key) <= 200
    ),
  CONSTRAINT member_notifications_read_time_valid
    CHECK (read_at IS NULL OR read_at >= created_at),
  CONSTRAINT member_notifications_recipient_dedupe_unique
    UNIQUE (recipient_user_id, dedupe_key)
);

CREATE INDEX member_notifications_recipient_page_idx
  ON private.member_notifications (recipient_user_id, created_at DESC, id DESC);
CREATE INDEX member_notifications_recipient_unread_idx
  ON private.member_notifications (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE private.member_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_contact_sharing_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_contact_sharing_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.member_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  private.member_conversations,
  private.member_conversation_participants,
  private.member_messages,
  private.member_contact_sharing_requests,
  private.member_contact_sharing_consents,
  private.member_notifications
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.member_communication_pair_authorized(
  p_user_a uuid,
  p_user_b uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_a IS NOT NULL
    AND p_user_b IS NOT NULL
    AND p_user_a <> p_user_b
    AND private.member_discovery_authorized(p_user_a)
    AND private.member_discovery_authorized(p_user_b)
    AND private.member_has_current_visibility_consent(p_user_a)
    AND private.member_has_current_visibility_consent(p_user_b)
    AND EXISTS (
      SELECT 1
      FROM public.member_interests AS interest
      WHERE interest.status = 'accepted'
        AND (
          (interest.sender_user_id = p_user_a
            AND interest.recipient_user_id = p_user_b)
          OR (interest.sender_user_id = p_user_b
            AND interest.recipient_user_id = p_user_a)
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.member_blocks AS block
      WHERE block.unblocked_at IS NULL
        AND (
          (block.blocker_user_id = p_user_a
            AND block.blocked_user_id = p_user_b)
          OR (block.blocker_user_id = p_user_b
            AND block.blocked_user_id = p_user_a)
        )
    );
$function$;

CREATE FUNCTION private.member_conversation_authorized(
  p_conversation_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user_id IS NOT NULL
    AND p_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM private.member_conversations AS conversation
      JOIN private.member_conversation_participants AS participant
        ON participant.conversation_id = conversation.id
       AND participant.user_id = p_user_id
      WHERE conversation.id = p_conversation_id
        AND conversation.status = 'open'
        AND private.member_communication_pair_authorized(
          conversation.participant_a,
          conversation.participant_b
        )
    );
$function$;

CREATE FUNCTION private.lock_member_communication_pair(
  p_user_a uuid,
  p_user_b uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_user_a IS NULL OR p_user_b IS NULL OR p_user_a = p_user_b THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_communication_pair_invalid';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-interest:'
        || LEAST(p_user_a::text, p_user_b::text)
        || ':'
        || GREATEST(p_user_a::text, p_user_b::text),
      0
    )
  );
END;
$function$;

CREATE FUNCTION private.ensure_member_conversation(
  p_user_a uuid,
  p_user_b uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_low_user_id uuid := LEAST(p_user_a, p_user_b);
  v_high_user_id uuid := GREATEST(p_user_a, p_user_b);
  v_conversation_id uuid;
  v_status text;
BEGIN
  INSERT INTO private.member_conversations (
    participant_a,
    participant_b
  )
  VALUES (v_low_user_id, v_high_user_id)
  ON CONFLICT (participant_a, participant_b) DO NOTHING;

  SELECT conversation.id, conversation.status
  INTO v_conversation_id, v_status
  FROM private.member_conversations AS conversation
  WHERE conversation.participant_a = v_low_user_id
    AND conversation.participant_b = v_high_user_id
  FOR UPDATE;

  IF v_conversation_id IS NULL OR v_status <> 'open' THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  INSERT INTO private.member_conversation_participants (
    conversation_id,
    user_id
  )
  VALUES
    (v_conversation_id, v_low_user_id),
    (v_conversation_id, v_high_user_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  RETURN v_conversation_id;
END;
$function$;

REVOKE ALL ON FUNCTION private.member_communication_pair_authorized(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.member_conversation_authorized(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.lock_member_communication_pair(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.ensure_member_conversation(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.open_member_conversation(p_peer_profile_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_conversation_id uuid;
BEGIN
  IF v_user_id IS NULL OR p_peer_profile_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_communication_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_peer_user_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_peer_profile_id;

  IF v_peer_user_id IS NULL OR v_peer_user_id = v_user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_communication_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(v_user_id, v_peer_user_id);

  IF NOT private.member_communication_pair_authorized(
    v_user_id,
    v_peer_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_communication_forbidden';
  END IF;

  v_conversation_id := private.ensure_member_conversation(
    v_user_id,
    v_peer_user_id
  );
  RETURN v_conversation_id;
END;
$function$;

CREATE FUNCTION public.list_member_conversations(
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  conversation_id uuid,
  profile_id uuid,
  display_first_name text,
  primary_photo_id uuid,
  created_at timestamptz,
  last_message_number text,
  unread_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_locked_peer_user_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_user_id IS NULL
     OR NOT private.member_discovery_authorized(v_user_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_communication_forbidden';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_communication_page_invalid';
  END IF;

  FOR v_peer_user_id IN
    SELECT candidate.peer_user_id
    FROM (
      SELECT
        CASE
          WHEN conversation.participant_a = v_user_id
            THEN conversation.participant_b
          ELSE conversation.participant_a
        END AS peer_user_id
      FROM private.member_conversations AS conversation
      WHERE conversation.status = 'open'
        AND (
          conversation.participant_a = v_user_id
          OR conversation.participant_b = v_user_id
        )
        AND private.member_communication_pair_authorized(
          conversation.participant_a,
          conversation.participant_b
        )
      ORDER BY conversation.updated_at DESC, conversation.id DESC
      LIMIT p_limit
    ) AS candidate
    ORDER BY candidate.peer_user_id
  LOOP
    PERFORM private.lock_member_communication_pair(
      v_user_id,
      v_peer_user_id
    );
    v_locked_peer_user_ids := pg_catalog.array_append(
      v_locked_peer_user_ids,
      v_peer_user_id
    );
  END LOOP;

  RETURN QUERY
  SELECT
    conversation.id,
    peer_profile.discovery_id,
    peer_profile.display_first_name,
    primary_photo.id,
    conversation.created_at,
    conversation.last_message_number::text,
    (
      SELECT pg_catalog.count(*)::integer
      FROM private.member_messages AS message
      JOIN private.member_conversation_participants AS own_participant
        ON own_participant.conversation_id = message.conversation_id
       AND own_participant.user_id = v_user_id
      WHERE message.conversation_id = conversation.id
        AND message.sender_user_id <> v_user_id
        AND message.message_number >
          own_participant.last_read_message_number
    )
  FROM private.member_conversations AS conversation
  JOIN public.profiles AS peer_profile
    ON peer_profile.user_id = CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  JOIN private.member_conversation_participants AS own_participant
    ON own_participant.conversation_id = conversation.id
   AND own_participant.user_id = v_user_id
  LEFT JOIN LATERAL (
    SELECT photo.id
    FROM public.photos AS photo
    WHERE photo.user_id = peer_profile.user_id
      AND photo.is_primary
      AND photo.review_status = 'approved'
      AND photo.removed_at IS NULL
      AND photo.storage_deleted_at IS NULL
    ORDER BY photo.id
    LIMIT 1
  ) AS primary_photo ON true
  WHERE conversation.status = 'open'
    AND (
      conversation.participant_a = v_user_id
      OR conversation.participant_b = v_user_id
    )
    AND peer_profile.user_id = ANY(v_locked_peer_user_ids)
    AND private.member_communication_pair_authorized(
      conversation.participant_a,
      conversation.participant_b
    )
  ORDER BY conversation.updated_at DESC, conversation.id DESC
  LIMIT p_limit;
END;
$function$;

CREATE FUNCTION public.get_member_conversation(p_conversation_id uuid)
RETURNS TABLE (
  conversation_id uuid,
  profile_id uuid,
  display_first_name text,
  primary_photo_id uuid,
  last_message_number text,
  last_read_message_number text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
BEGIN
  IF p_conversation_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  SELECT CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  INTO v_peer_user_id
  FROM private.member_conversations AS conversation
  WHERE conversation.id = p_conversation_id
    AND (
      conversation.participant_a = v_user_id
      OR conversation.participant_b = v_user_id
    );

  IF v_peer_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_user_id,
    v_peer_user_id
  );

  IF NOT private.member_conversation_authorized(
    p_conversation_id,
    v_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  RETURN QUERY
  SELECT
    conversation.id,
    peer_profile.discovery_id,
    peer_profile.display_first_name,
    primary_photo.id,
    conversation.last_message_number::text,
    own_participant.last_read_message_number::text
  FROM private.member_conversations AS conversation
  JOIN public.profiles AS peer_profile
    ON peer_profile.user_id = CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  JOIN private.member_conversation_participants AS own_participant
    ON own_participant.conversation_id = conversation.id
   AND own_participant.user_id = v_user_id
  LEFT JOIN LATERAL (
    SELECT photo.id
    FROM public.photos AS photo
    WHERE photo.user_id = peer_profile.user_id
      AND photo.is_primary
      AND photo.review_status = 'approved'
      AND photo.removed_at IS NULL
      AND photo.storage_deleted_at IS NULL
    ORDER BY photo.id
    LIMIT 1
  ) AS primary_photo ON true
  WHERE conversation.id = p_conversation_id;
END;
$function$;

CREATE FUNCTION public.list_member_messages(
  p_conversation_id uuid,
  p_before_message_number bigint DEFAULT NULL,
  p_after_message_number bigint DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  message_id uuid,
  message_number text,
  sender_user_id uuid,
  body text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
BEGIN
  IF p_conversation_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  SELECT CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  INTO v_peer_user_id
  FROM private.member_conversations AS conversation
  WHERE conversation.id = p_conversation_id
    AND (
      conversation.participant_a = v_user_id
      OR conversation.participant_b = v_user_id
    );

  IF v_peer_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_user_id,
    v_peer_user_id
  );

  IF NOT private.member_conversation_authorized(
    p_conversation_id,
    v_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  IF p_limit IS NULL
     OR p_limit NOT BETWEEN 1 AND 50
     OR (
       p_before_message_number IS NOT NULL
       AND p_after_message_number IS NOT NULL
     )
     OR COALESCE(p_before_message_number, 1) <= 0
     OR COALESCE(p_after_message_number, 1) < 0
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_message_page_invalid';
  END IF;

  IF p_after_message_number IS NOT NULL THEN
    RETURN QUERY
    SELECT
      message.id,
      message.message_number::text,
      message.sender_user_id,
      message.body,
      message.created_at
    FROM private.member_messages AS message
    WHERE message.conversation_id = p_conversation_id
      AND message.message_number > p_after_message_number
    ORDER BY message.message_number
    LIMIT p_limit;
  ELSE
    RETURN QUERY
    SELECT
      selected.id,
      selected.message_number::text,
      selected.sender_user_id,
      selected.body,
      selected.created_at
    FROM (
      SELECT
        message.id,
        message.message_number,
        message.sender_user_id,
        message.body,
        message.created_at
      FROM private.member_messages AS message
      WHERE message.conversation_id = p_conversation_id
        AND (
          p_before_message_number IS NULL
          OR message.message_number < p_before_message_number
        )
      ORDER BY message.message_number DESC
      LIMIT p_limit
    ) AS selected
    ORDER BY selected.message_number;
  END IF;
END;
$function$;

CREATE FUNCTION public.send_member_message(
  p_conversation_id uuid,
  p_body text,
  p_client_request_id uuid
)
RETURNS TABLE (
  message_id uuid,
  message_number text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_low_user_id uuid;
  v_high_user_id uuid;
  v_message_id uuid;
  v_message_number bigint;
  v_existing_body text;
  v_existing_conversation_id uuid;
BEGIN
  IF v_user_id IS NULL
     OR p_conversation_id IS NULL
     OR p_client_request_id IS NULL
     OR p_body IS NULL
     OR p_body <> pg_catalog.btrim(p_body)
     OR p_body = ''
     OR pg_catalog.char_length(p_body) > 2000
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_message_invalid';
  END IF;

  SELECT conversation.participant_a, conversation.participant_b
  INTO v_low_user_id, v_high_user_id
  FROM private.member_conversations AS conversation
  JOIN private.member_conversation_participants AS participant
    ON participant.conversation_id = conversation.id
   AND participant.user_id = v_user_id
  WHERE conversation.id = p_conversation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  v_peer_user_id := CASE
    WHEN v_low_user_id = v_user_id THEN v_high_user_id
    ELSE v_low_user_id
  END;

  PERFORM private.lock_member_communication_pair(
    v_low_user_id,
    v_high_user_id
  );

  IF NOT private.member_conversation_authorized(
    p_conversation_id,
    v_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-message-request:'
        || v_user_id::text
        || ':'
        || p_client_request_id::text,
      0
    )
  );

  SELECT message.id, message.message_number, message.body,
    message.conversation_id
  INTO v_message_id, v_message_number, v_existing_body,
    v_existing_conversation_id
  FROM private.member_messages AS message
  WHERE message.sender_user_id = v_user_id
    AND message.client_request_id = p_client_request_id;

  IF FOUND THEN
    IF v_existing_conversation_id <> p_conversation_id
       OR v_existing_body <> p_body
    THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'member_message_idempotency_conflict';
    END IF;

    RETURN QUERY SELECT v_message_id, v_message_number::text;
    RETURN;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-message-rate:' || v_user_id::text,
      0
    )
  );

  IF (
    SELECT pg_catalog.count(*)
    FROM private.member_messages AS recent_message
    WHERE recent_message.sender_user_id = v_user_id
      AND recent_message.created_at >=
        pg_catalog.statement_timestamp() - INTERVAL '60 minutes'
  ) >= 30 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_message_rate_limited';
  END IF;

  UPDATE private.member_conversations AS conversation
  SET last_message_number = conversation.last_message_number + 1,
      updated_at = pg_catalog.statement_timestamp()
  WHERE conversation.id = p_conversation_id
    AND conversation.status = 'open'
  RETURNING conversation.last_message_number
  INTO v_message_number;

  IF v_message_number IS NULL
     OR NOT private.member_conversation_authorized(
       p_conversation_id,
       v_user_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  INSERT INTO private.member_messages (
    conversation_id,
    sender_user_id,
    message_number,
    client_request_id,
    body
  )
  VALUES (
    p_conversation_id,
    v_user_id,
    v_message_number,
    p_client_request_id,
    p_body
  )
  RETURNING id INTO v_message_id;

  INSERT INTO private.member_notifications (
    recipient_user_id,
    event_type,
    reference_id,
    dedupe_key
  )
  VALUES (
    v_peer_user_id,
    'new_message',
    v_message_id,
    'new_message:' || v_message_id::text
  )
  ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;

  RETURN QUERY SELECT v_message_id, v_message_number::text;
END;
$function$;

CREATE FUNCTION public.mark_member_conversation_read(
  p_conversation_id uuid,
  p_message_number bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF p_message_number IS NULL OR p_message_number < 0 THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_message_read_position_invalid';
  END IF;

  IF p_conversation_id IS NULL
     OR NOT private.member_conversation_authorized(
       p_conversation_id,
       v_user_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_conversation_unavailable';
  END IF;

  IF p_message_number > 0
     AND NOT EXISTS (
       SELECT 1
       FROM private.member_messages AS message
       WHERE message.conversation_id = p_conversation_id
         AND message.message_number = p_message_number
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_message_read_position_invalid';
  END IF;

  UPDATE private.member_conversation_participants AS participant
  SET last_read_message_number = GREATEST(
    participant.last_read_message_number,
    p_message_number
  )
  WHERE participant.conversation_id = p_conversation_id
    AND participant.user_id = v_user_id;

  RETURN FOUND;
END;
$function$;

CREATE FUNCTION public.request_member_contact_sharing(
  p_peer_profile_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_conversation_id uuid;
  v_request_id uuid;
BEGIN
  IF v_user_id IS NULL OR p_peer_profile_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_peer_user_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_peer_profile_id;

  IF v_peer_user_id IS NULL OR v_peer_user_id = v_user_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(v_user_id, v_peer_user_id);

  IF NOT private.member_communication_pair_authorized(
    v_user_id,
    v_peer_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  v_conversation_id := private.ensure_member_conversation(
    v_user_id,
    v_peer_user_id
  );

  SELECT request.id
  INTO v_request_id
  FROM private.member_contact_sharing_requests AS request
  WHERE request.conversation_id = v_conversation_id
    AND request.requester_user_id = v_user_id
    AND request.recipient_user_id = v_peer_user_id
    AND request.status IN ('pending', 'accepted')
  FOR UPDATE;

  IF FOUND THEN
    RETURN v_request_id;
  END IF;

  INSERT INTO private.member_contact_sharing_requests (
    conversation_id,
    requester_user_id,
    recipient_user_id
  )
  VALUES (
    v_conversation_id,
    v_user_id,
    v_peer_user_id
  )
  RETURNING id INTO v_request_id;

  INSERT INTO private.member_notifications (
    recipient_user_id,
    event_type,
    reference_id,
    dedupe_key
  )
  VALUES (
    v_peer_user_id,
    'contact_sharing_request',
    v_request_id,
    'contact_sharing_request:' || v_request_id::text
  )
  ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;

  RETURN v_request_id;
END;
$function$;

CREATE FUNCTION public.respond_member_contact_sharing_request(
  p_request_id uuid,
  p_decision text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_requester_user_id uuid;
  v_conversation_id uuid;
  v_status text;
BEGIN
  IF v_user_id IS NULL
     OR p_request_id IS NULL
     OR p_decision IS NULL
     OR p_decision NOT IN ('accepted', 'declined')
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_contact_sharing_request_invalid';
  END IF;

  SELECT request.requester_user_id, request.conversation_id
  INTO v_requester_user_id, v_conversation_id
  FROM private.member_contact_sharing_requests AS request
  WHERE request.id = p_request_id
    AND request.recipient_user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_user_id,
    v_requester_user_id
  );

  IF NOT private.member_conversation_authorized(
    v_conversation_id,
    v_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  SELECT request.status
  INTO v_status
  FROM private.member_contact_sharing_requests AS request
  WHERE request.id = p_request_id
    AND request.recipient_user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  IF v_status = p_decision THEN
    RETURN true;
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_contact_sharing_request_final';
  END IF;

  UPDATE private.member_contact_sharing_requests AS request
  SET status = p_decision,
      updated_at = pg_catalog.statement_timestamp(),
      accepted_at = CASE
        WHEN p_decision = 'accepted'
          THEN pg_catalog.statement_timestamp()
        ELSE NULL
      END,
      declined_at = CASE
        WHEN p_decision = 'declined'
          THEN pg_catalog.statement_timestamp()
        ELSE NULL
      END
  WHERE request.id = p_request_id;

  IF p_decision = 'accepted' THEN
    INSERT INTO private.member_notifications (
      recipient_user_id,
      event_type,
      reference_id,
      dedupe_key
    )
    VALUES (
      v_requester_user_id,
      'contact_sharing_accepted',
      p_request_id,
      'contact_sharing_accepted:' || p_request_id::text
    )
    ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;
  END IF;

  RETURN true;
END;
$function$;

CREATE FUNCTION public.set_member_contact_consent(
  p_conversation_id uuid,
  p_contact_type text,
  p_granted boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
BEGIN
  IF v_user_id IS NULL
     OR p_conversation_id IS NULL
     OR p_contact_type IS NULL
     OR p_contact_type NOT IN ('email', 'phone')
     OR p_granted IS NULL
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_contact_consent_invalid';
  END IF;

  SELECT CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  INTO v_peer_user_id
  FROM private.member_conversations AS conversation
  WHERE conversation.id = p_conversation_id
    AND (
      conversation.participant_a = v_user_id
      OR conversation.participant_b = v_user_id
    );

  IF v_peer_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(v_user_id, v_peer_user_id);

  IF NOT private.member_conversation_authorized(
    p_conversation_id,
    v_user_id
  )
     OR NOT EXISTS (
       SELECT 1
       FROM private.member_contact_sharing_requests AS request
       WHERE request.conversation_id = p_conversation_id
         AND request.status = 'accepted'
         AND (
           (request.requester_user_id = v_user_id
             AND request.recipient_user_id = v_peer_user_id)
           OR (request.requester_user_id = v_peer_user_id
             AND request.recipient_user_id = v_user_id)
         )
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  IF p_granted AND p_contact_type = 'email'
     AND NOT EXISTS (
       SELECT 1
       FROM auth.users AS auth_user
       WHERE auth_user.id = v_user_id
         AND auth_user.email IS NOT NULL
         AND auth_user.email_confirmed_at IS NOT NULL
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_contact_email_unavailable';
  END IF;

  IF p_granted AND p_contact_type = 'phone'
     AND NOT EXISTS (
       SELECT 1
       FROM public.private_contacts AS contact
       WHERE contact.user_id = v_user_id
         AND contact.verified_phone_e164 IS NOT NULL
         AND contact.verified_phone_e164 = contact.phone_e164
         AND contact.phone_verified_at IS NOT NULL
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_contact_phone_unverified';
  END IF;

  IF p_granted THEN
    INSERT INTO private.member_contact_sharing_consents (
      conversation_id,
      owner_user_id,
      recipient_user_id,
      contact_type
    )
    VALUES (
      p_conversation_id,
      v_user_id,
      v_peer_user_id,
      p_contact_type
    )
    ON CONFLICT (
      conversation_id,
      owner_user_id,
      recipient_user_id,
      contact_type
    )
    DO UPDATE SET
      granted_at = pg_catalog.statement_timestamp(),
      revoked_at = NULL;
  ELSE
    UPDATE private.member_contact_sharing_consents AS consent
    SET revoked_at = pg_catalog.statement_timestamp()
    WHERE consent.conversation_id = p_conversation_id
      AND consent.owner_user_id = v_user_id
      AND consent.recipient_user_id = v_peer_user_id
      AND consent.contact_type = p_contact_type
      AND consent.revoked_at IS NULL;
  END IF;

  RETURN true;
END;
$function$;

CREATE FUNCTION public.list_member_contact_sharing_requests()
RETURNS TABLE (
  request_id uuid,
  conversation_id uuid,
  peer_profile_id uuid,
  peer_display_name text,
  direction text,
  status text,
  created_at timestamptz,
  my_email_granted boolean,
  my_phone_granted boolean,
  peer_email_granted boolean,
  peer_phone_granted boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
  v_locked_peer_user_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_user_id IS NULL
     OR NOT private.member_discovery_authorized(v_user_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  FOR v_peer_user_id IN
    SELECT candidate.peer_user_id
    FROM (
      SELECT DISTINCT candidate_request.peer_user_id
      FROM (
        SELECT
          CASE
            WHEN request.requester_user_id = v_user_id
              THEN request.recipient_user_id
            ELSE request.requester_user_id
          END AS peer_user_id
        FROM private.member_contact_sharing_requests AS request
        JOIN private.member_conversations AS conversation
          ON conversation.id = request.conversation_id
        WHERE (
          request.requester_user_id = v_user_id
          OR request.recipient_user_id = v_user_id
        )
          AND conversation.status = 'open'
          AND private.member_communication_pair_authorized(
            conversation.participant_a,
            conversation.participant_b
          )
        ORDER BY request.created_at DESC, request.id DESC
        LIMIT 100
      ) AS candidate_request
    ) AS candidate
    ORDER BY candidate.peer_user_id
  LOOP
    PERFORM private.lock_member_communication_pair(
      v_user_id,
      v_peer_user_id
    );
    v_locked_peer_user_ids := pg_catalog.array_append(
      v_locked_peer_user_ids,
      v_peer_user_id
    );
  END LOOP;

  RETURN QUERY
  SELECT
    request.id,
    request.conversation_id,
    peer_profile.discovery_id,
    peer_profile.display_first_name,
    CASE
      WHEN request.requester_user_id = v_user_id THEN 'outgoing'
      ELSE 'incoming'
    END,
    request.status,
    request.created_at,
    EXISTS (
      SELECT 1
      FROM private.member_contact_sharing_consents AS consent
      WHERE consent.conversation_id = request.conversation_id
        AND consent.owner_user_id = v_user_id
        AND consent.recipient_user_id = peer_profile.user_id
        AND consent.contact_type = 'email'
        AND consent.revoked_at IS NULL
    ),
    EXISTS (
      SELECT 1
      FROM private.member_contact_sharing_consents AS consent
      WHERE consent.conversation_id = request.conversation_id
        AND consent.owner_user_id = v_user_id
        AND consent.recipient_user_id = peer_profile.user_id
        AND consent.contact_type = 'phone'
        AND consent.revoked_at IS NULL
    ),
    EXISTS (
      SELECT 1
      FROM private.member_contact_sharing_consents AS consent
      WHERE consent.conversation_id = request.conversation_id
        AND consent.owner_user_id = peer_profile.user_id
        AND consent.recipient_user_id = v_user_id
        AND consent.contact_type = 'email'
        AND consent.revoked_at IS NULL
    ),
    EXISTS (
      SELECT 1
      FROM private.member_contact_sharing_consents AS consent
      WHERE consent.conversation_id = request.conversation_id
        AND consent.owner_user_id = peer_profile.user_id
        AND consent.recipient_user_id = v_user_id
        AND consent.contact_type = 'phone'
        AND consent.revoked_at IS NULL
    )
  FROM private.member_contact_sharing_requests AS request
  JOIN private.member_conversations AS conversation
    ON conversation.id = request.conversation_id
  JOIN public.profiles AS peer_profile
    ON peer_profile.user_id = CASE
      WHEN request.requester_user_id = v_user_id
        THEN request.recipient_user_id
      ELSE request.requester_user_id
    END
  WHERE (request.requester_user_id = v_user_id
      OR request.recipient_user_id = v_user_id)
    AND conversation.status = 'open'
    AND peer_profile.user_id = ANY(v_locked_peer_user_ids)
    AND private.member_communication_pair_authorized(
      conversation.participant_a,
      conversation.participant_b
    )
  ORDER BY request.created_at DESC, request.id DESC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.get_member_shared_contacts(
  p_conversation_id uuid
)
RETURNS TABLE (
  contact_type text,
  contact_value text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_peer_user_id uuid;
BEGIN
  IF p_conversation_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  SELECT CASE
      WHEN conversation.participant_a = v_user_id
        THEN conversation.participant_b
      ELSE conversation.participant_a
    END
  INTO v_peer_user_id
  FROM private.member_conversations AS conversation
  WHERE conversation.id = p_conversation_id
    AND (
      conversation.participant_a = v_user_id
      OR conversation.participant_b = v_user_id
    );

  IF v_peer_user_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_user_id,
    v_peer_user_id
  );

  IF NOT private.member_conversation_authorized(
    p_conversation_id,
    v_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_contact_sharing_forbidden';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM private.member_contact_sharing_requests AS request
    WHERE request.conversation_id = p_conversation_id
      AND request.status = 'accepted'
      AND (
        (request.requester_user_id = v_user_id
          AND request.recipient_user_id = v_peer_user_id)
        OR (request.requester_user_id = v_peer_user_id
          AND request.recipient_user_id = v_user_id)
      )
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 'email'::text, auth_user.email::text
  FROM private.member_contact_sharing_consents AS consent
  JOIN auth.users AS auth_user
    ON auth_user.id = consent.owner_user_id
  WHERE consent.conversation_id = p_conversation_id
    AND consent.owner_user_id = v_peer_user_id
    AND consent.recipient_user_id = v_user_id
    AND consent.contact_type = 'email'
    AND consent.revoked_at IS NULL
    AND auth_user.email IS NOT NULL
    AND auth_user.email_confirmed_at IS NOT NULL
  UNION ALL
  SELECT 'phone'::text, contact.verified_phone_e164
  FROM private.member_contact_sharing_consents AS consent
  JOIN public.private_contacts AS contact
    ON contact.user_id = consent.owner_user_id
  WHERE consent.conversation_id = p_conversation_id
    AND consent.owner_user_id = v_peer_user_id
    AND consent.recipient_user_id = v_user_id
    AND consent.contact_type = 'phone'
    AND consent.revoked_at IS NULL
    AND contact.verified_phone_e164 IS NOT NULL
    AND contact.verified_phone_e164 = contact.phone_e164
    AND contact.phone_verified_at IS NOT NULL;
END;
$function$;

CREATE FUNCTION public.list_member_notifications(
  p_limit integer DEFAULT 30,
  p_before_created_at timestamptz DEFAULT NULL,
  p_before_id uuid DEFAULT NULL
)
RETURNS TABLE (
  notification_id uuid,
  event_type text,
  reference_id uuid,
  created_at timestamptz,
  read_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL
     OR NOT private.member_interaction_account_authorized(v_user_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_notifications_forbidden';
  END IF;

  IF p_limit IS NULL
     OR p_limit NOT BETWEEN 1 AND 50
     OR ((p_before_created_at IS NULL) <> (p_before_id IS NULL))
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_notifications_page_invalid';
  END IF;

  RETURN QUERY
  SELECT
    notification.id,
    notification.event_type,
    notification.reference_id,
    notification.created_at,
    notification.read_at
  FROM private.member_notifications AS notification
  WHERE notification.recipient_user_id = v_user_id
    AND (
      p_before_created_at IS NULL
      OR (notification.created_at, notification.id)
        < (p_before_created_at, p_before_id)
    )
  ORDER BY notification.created_at DESC, notification.id DESC
  LIMIT p_limit;
END;
$function$;

CREATE FUNCTION public.mark_member_notification_read(
  p_notification_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL
     OR p_notification_id IS NULL
     OR NOT private.member_interaction_account_authorized(v_user_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_notifications_forbidden';
  END IF;

  UPDATE private.member_notifications AS notification
  SET read_at = COALESCE(
    notification.read_at,
    pg_catalog.statement_timestamp()
  )
  WHERE notification.id = p_notification_id
    AND notification.recipient_user_id = v_user_id;

  RETURN FOUND;
END;
$function$;

CREATE FUNCTION public.admin_list_reported_conversation_messages(
  p_report_id uuid,
  p_before_message_number bigint DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  conversation_id uuid,
  message_id uuid,
  message_number text,
  sender_user_id uuid,
  body text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin_id uuid := auth.uid();
  v_reporter_id uuid;
  v_reported_id uuid;
BEGIN
  IF v_admin_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_access_required';
  END IF;

  IF p_report_id IS NULL
     OR p_limit IS NULL
     OR p_limit NOT BETWEEN 1 AND 100
     OR (p_before_message_number IS NOT NULL
       AND p_before_message_number <= 0)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_report_message_page_invalid';
  END IF;

  SELECT report.reporter_user_id, report.reported_user_id
  INTO v_reporter_id, v_reported_id
  FROM public.member_reports AS report
  WHERE report.id = p_report_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_report_not_found';
  END IF;

  RETURN QUERY
  SELECT
    conversation.id,
    message.id,
    message.message_number::text,
    message.sender_user_id,
    message.body,
    message.created_at
  FROM private.member_conversations AS conversation
  JOIN private.member_messages AS message
    ON message.conversation_id = conversation.id
  WHERE (
      (conversation.participant_a = v_reporter_id
        AND conversation.participant_b = v_reported_id)
      OR (conversation.participant_a = v_reported_id
        AND conversation.participant_b = v_reporter_id)
    )
    AND (
      p_before_message_number IS NULL
      OR message.message_number < p_before_message_number
    )
  ORDER BY message.message_number DESC
  LIMIT p_limit;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code
  )
  VALUES (
    v_admin_id,
    'admin',
    'view_reported_conversation_messages',
    'member_report',
    p_report_id,
    'moderation_review'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.send_member_interest(
  p_recipient_profile_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sender_id uuid := auth.uid();
  v_recipient_id uuid;
  v_interest_id uuid;
  v_interest_status text;
BEGIN
  IF v_sender_id IS NULL
     OR p_recipient_profile_id IS NULL
     OR NOT private.member_discovery_authorized(v_sender_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_recipient_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_recipient_profile_id;

  IF v_recipient_id IS NULL
     OR NOT private.member_discovery_target_eligible(
       v_recipient_id,
       v_sender_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_sender_id,
    v_recipient_id
  );

  IF NOT private.member_discovery_target_eligible(
    v_recipient_id,
    v_sender_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT interest.id, interest.status
  INTO v_interest_id, v_interest_status
  FROM public.member_interests AS interest
  WHERE interest.sender_user_id = v_sender_id
    AND interest.recipient_user_id = v_recipient_id
    AND interest.status = 'pending'
  FOR UPDATE;

  IF FOUND THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.member_interests AS interest
    WHERE interest.sender_user_id = v_sender_id
      AND interest.recipient_user_id = v_recipient_id
      AND interest.status IN ('accepted', 'declined')
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_interest_not_reopenable';
  END IF;

  INSERT INTO public.member_interests (
    sender_user_id,
    recipient_user_id
  )
  VALUES (v_sender_id, v_recipient_id)
  RETURNING id INTO v_interest_id;

  INSERT INTO private.member_notifications (
    recipient_user_id,
    event_type,
    reference_id,
    dedupe_key
  )
  VALUES (
    v_recipient_id,
    'interest_received',
    v_interest_id,
    'interest_received:' || v_interest_id::text
  )
  ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_member_interest(
  p_sender_profile_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_recipient_id uuid := auth.uid();
  v_sender_id uuid;
  v_interest_id uuid;
  v_interest_status text;
BEGIN
  IF v_recipient_id IS NULL
     OR p_sender_profile_id IS NULL
     OR NOT private.member_discovery_authorized(v_recipient_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT interest.sender_user_id
  INTO v_sender_id
  FROM public.member_interests AS interest
  JOIN public.profiles AS sender_profile
    ON sender_profile.user_id = interest.sender_user_id
  WHERE interest.recipient_user_id = v_recipient_id
    AND sender_profile.discovery_id = p_sender_profile_id
    AND interest.status IN ('pending', 'accepted');

  IF v_sender_id IS NULL
     OR NOT private.member_discovery_target_eligible(
       v_sender_id,
       v_recipient_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_recipient_id,
    v_sender_id
  );

  SELECT interest.id, interest.status
  INTO v_interest_id, v_interest_status
  FROM public.member_interests AS interest
  JOIN public.profiles AS sender_profile
    ON sender_profile.user_id = interest.sender_user_id
  WHERE interest.recipient_user_id = v_recipient_id
    AND sender_profile.discovery_id = p_sender_profile_id
    AND interest.status IN ('pending', 'accepted')
  FOR UPDATE OF interest;

  IF NOT FOUND
     OR NOT private.member_discovery_target_eligible(
       v_sender_id,
       v_recipient_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  IF v_interest_status = 'accepted' THEN
    RETURN true;
  END IF;

  UPDATE public.member_interests
  SET status = 'accepted',
      accepted_at = pg_catalog.statement_timestamp(),
      updated_at = pg_catalog.statement_timestamp()
  WHERE id = v_interest_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  INSERT INTO private.member_notifications (
    recipient_user_id,
    event_type,
    reference_id,
    dedupe_key
  )
  VALUES (
    v_sender_id,
    'interest_accepted',
    v_interest_id,
    'interest_accepted:' || v_interest_id::text
  )
  ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING;

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.block_member(p_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_blocker_id uuid := auth.uid();
  v_blocked_id uuid;
BEGIN
  IF v_blocker_id IS NULL
     OR p_profile_id IS NULL
     OR NOT private.member_interaction_account_authorized(v_blocker_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_blocked_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_profile_id;

  IF v_blocked_id IS NULL
     OR v_blocked_id = v_blocker_id
     OR NOT private.member_discovery_authorized(v_blocked_id)
     OR NOT private.member_has_current_visibility_consent(v_blocked_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_blocker_id,
    v_blocked_id
  );

  INSERT INTO public.member_blocks (blocker_user_id, blocked_user_id)
  VALUES (v_blocker_id, v_blocked_id)
  ON CONFLICT (blocker_user_id, blocked_user_id)
    WHERE unblocked_at IS NULL
  DO NOTHING;

  UPDATE public.member_interests
  SET status = 'withdrawn',
      withdrawn_at = pg_catalog.statement_timestamp(),
      updated_at = pg_catalog.statement_timestamp()
  WHERE status = 'pending'
    AND (
      (sender_user_id = v_blocker_id AND recipient_user_id = v_blocked_id)
      OR (sender_user_id = v_blocked_id AND recipient_user_id = v_blocker_id)
    );

  UPDATE private.member_conversations AS conversation
  SET status = 'closed',
      closed_at = pg_catalog.statement_timestamp(),
      close_reason = 'blocked',
      updated_at = pg_catalog.statement_timestamp()
  WHERE conversation.status = 'open'
    AND conversation.participant_a = LEAST(v_blocker_id, v_blocked_id)
    AND conversation.participant_b = GREATEST(v_blocker_id, v_blocked_id);

  UPDATE private.member_contact_sharing_consents AS consent
  SET revoked_at = pg_catalog.statement_timestamp()
  WHERE consent.revoked_at IS NULL
    AND consent.conversation_id IN (
      SELECT conversation.id
      FROM private.member_conversations AS conversation
      WHERE conversation.participant_a = LEAST(v_blocker_id, v_blocked_id)
        AND conversation.participant_b = GREATEST(v_blocker_id, v_blocked_id)
    );

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.unblock_member(p_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_blocker_id uuid := auth.uid();
  v_blocked_id uuid;
BEGIN
  IF v_blocker_id IS NULL
     OR p_profile_id IS NULL
     OR NOT private.member_interaction_account_authorized(v_blocker_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_blocked_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_profile_id;

  IF v_blocked_id IS NULL OR v_blocked_id = v_blocker_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  PERFORM private.lock_member_communication_pair(
    v_blocker_id,
    v_blocked_id
  );

  IF EXISTS (
    SELECT 1
    FROM public.member_blocks AS block
    WHERE block.blocker_user_id = v_blocked_id
      AND block.blocked_user_id = v_blocker_id
      AND block.unblocked_at IS NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  UPDATE public.member_blocks
  SET unblocked_at = pg_catalog.statement_timestamp()
  WHERE blocker_user_id = v_blocker_id
    AND blocked_user_id = v_blocked_id
    AND unblocked_at IS NULL;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.open_member_conversation(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_member_conversations(integer)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_member_conversation(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_member_messages(uuid, bigint, bigint, integer)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.send_member_message(uuid, text, uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.mark_member_conversation_read(uuid, bigint)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.request_member_contact_sharing(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.respond_member_contact_sharing_request(uuid, text)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.set_member_contact_consent(uuid, text, boolean)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_member_contact_sharing_requests()
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_member_shared_contacts(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_member_notifications(integer, timestamptz, uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.mark_member_notification_read(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.admin_list_reported_conversation_messages(uuid, bigint, integer)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.open_member_conversation(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_member_conversations(integer)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_member_conversation(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_member_messages(uuid, bigint, bigint, integer)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_member_message(uuid, text, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_member_conversation_read(uuid, bigint)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_member_contact_sharing(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_member_contact_sharing_request(uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_contact_consent(uuid, text, boolean)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_member_contact_sharing_requests()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_member_shared_contacts(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_member_notifications(integer, timestamptz, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_member_notification_read(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_reported_conversation_messages(uuid, bigint, integer)
  TO authenticated;

REVOKE ALL ON FUNCTION public.send_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.accept_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.block_member(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.unblock_member(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.send_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.block_member(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.unblock_member(uuid)
  TO authenticated;

COMMENT ON TABLE private.member_conversations IS
  'One retained conversation per canonical member pair. Blocked conversations remain closed and are never reopened automatically.';
COMMENT ON TABLE private.member_messages IS
  'Text-only private message history. No automated retention deletion is performed; members access messages only while current communication authorization passes, and report-linked moderation uses an audited administrator RPC.';
COMMENT ON TABLE private.member_contact_sharing_consents IS
  'Revocable, field-specific consent to disclose a member''s own contact value to one accepted connection.';
COMMENT ON TABLE private.member_notifications IS
  'Recipient-owned in-app events containing no message bodies, contact details, reports, or payment data.';
COMMENT ON FUNCTION public.admin_list_reported_conversation_messages(uuid, bigint, integer) IS
  'Returns bounded message history only for an existing report involving the conversation participants; every read is recorded in audit_log.';

COMMIT;
