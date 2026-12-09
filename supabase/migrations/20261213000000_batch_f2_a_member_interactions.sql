BEGIN;

-- Recovery: revoke authenticated EXECUTE on the F2-A public RPCs to pause
-- interaction features. Restore the original F1-A target helper from its
-- migration only if discovery must be re-enabled while blocks are unavailable.
-- Do not drop interaction tables; they contain safety and moderation history.

CREATE TABLE public.member_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  recipient_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  accepted_at timestamptz,
  declined_at timestamptz,
  withdrawn_at timestamptz,
  CONSTRAINT member_interests_distinct_members
    CHECK (sender_user_id <> recipient_user_id),
  CONSTRAINT member_interests_status_valid
    CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
  CONSTRAINT member_interests_terminal_timestamp_valid
    CHECK (
      (status = 'pending'
        AND accepted_at IS NULL
        AND declined_at IS NULL
        AND withdrawn_at IS NULL)
      OR (status = 'accepted'
        AND accepted_at IS NOT NULL
        AND declined_at IS NULL
        AND withdrawn_at IS NULL)
      OR (status = 'declined'
        AND accepted_at IS NULL
        AND declined_at IS NOT NULL
        AND withdrawn_at IS NULL)
      OR (status = 'withdrawn'
        AND accepted_at IS NULL
        AND declined_at IS NULL
        AND withdrawn_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX member_interests_one_pending_per_direction
  ON public.member_interests (sender_user_id, recipient_user_id)
  WHERE status = 'pending';
CREATE INDEX member_interests_sender_history_idx
  ON public.member_interests (sender_user_id, created_at DESC);
CREATE INDEX member_interests_recipient_history_idx
  ON public.member_interests (recipient_user_id, created_at DESC);

CREATE TABLE public.member_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  blocked_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  unblocked_at timestamptz,
  CONSTRAINT member_blocks_distinct_members
    CHECK (blocker_user_id <> blocked_user_id)
);

CREATE UNIQUE INDEX member_blocks_one_active_direction
  ON public.member_blocks (blocker_user_id, blocked_user_id)
  WHERE unblocked_at IS NULL;
CREATE INDEX member_blocks_blocked_active_idx
  ON public.member_blocks (blocked_user_id, blocker_user_id)
  WHERE unblocked_at IS NULL;

CREATE TABLE public.member_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  reported_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  category text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  closed_at timestamptz,
  closed_by uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  internal_notes text,
  CONSTRAINT member_reports_distinct_members
    CHECK (reporter_user_id <> reported_user_id),
  CONSTRAINT member_reports_category_valid
    CHECK (
      category IN (
        'fake_profile',
        'suspicious_behavior',
        'harassment',
        'inappropriate_content',
        'misleading_information',
        'other'
      )
    ),
  CONSTRAINT member_reports_description_valid
    CHECK (
      description = pg_catalog.btrim(description)
      AND description <> ''
      AND pg_catalog.char_length(description) <= 2000
    ),
  CONSTRAINT member_reports_status_valid
    CHECK (status IN ('pending', 'reviewed', 'closed')),
  CONSTRAINT member_reports_review_state_valid
    CHECK (
      (status = 'pending'
        AND reviewed_at IS NULL
        AND reviewed_by IS NULL
        AND closed_at IS NULL
        AND closed_by IS NULL)
      OR (status = 'reviewed'
        AND reviewed_at IS NOT NULL
        AND reviewed_by IS NOT NULL
        AND closed_at IS NULL
        AND closed_by IS NULL)
      OR (status = 'closed'
        AND reviewed_at IS NOT NULL
        AND reviewed_by IS NOT NULL
        AND closed_at IS NOT NULL
        AND closed_by IS NOT NULL)
    ),
  CONSTRAINT member_reports_internal_notes_valid
    CHECK (
      internal_notes IS NULL
      OR pg_catalog.char_length(internal_notes) <= 4000
    )
);

CREATE INDEX member_reports_pending_queue_idx
  ON public.member_reports (created_at, id)
  WHERE status = 'pending';
CREATE INDEX member_reports_reporter_rate_limit_idx
  ON public.member_reports (reporter_user_id, created_at DESC);

ALTER TABLE public.member_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
  public.member_interests,
  public.member_blocks,
  public.member_reports
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.member_interaction_account_authorized(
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
      FROM public.users AS account
      WHERE account.id = p_user_id
        AND account.role = 'member'::public.user_role
        AND account.account_status IN (
          'pending'::public.account_status,
          'active'::public.account_status,
          'deletion_requested'::public.account_status
        )
        AND account.deleted_at IS NULL
    );
$function$;

REVOKE ALL ON FUNCTION private.member_interaction_account_authorized(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.member_discovery_target_eligible(
  p_target_user_id uuid,
  p_requester_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_target_user_id IS NOT NULL
    AND p_requester_user_id IS NOT NULL
    AND p_target_user_id <> p_requester_user_id
    AND private.member_discovery_authorized(p_target_user_id)
    AND private.member_has_current_visibility_consent(p_target_user_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.member_blocks AS block
      WHERE block.unblocked_at IS NULL
        AND (
          (block.blocker_user_id = p_target_user_id
            AND block.blocked_user_id = p_requester_user_id)
          OR (block.blocker_user_id = p_requester_user_id
            AND block.blocked_user_id = p_target_user_id)
        )
    );
$function$;

REVOKE ALL ON FUNCTION private.member_discovery_target_eligible(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.send_member_interest(p_recipient_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sender_id uuid := auth.uid();
  v_recipient_id uuid;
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

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-interest:'
        || LEAST(v_sender_id::text, v_recipient_id::text)
        || ':'
        || GREATEST(v_sender_id::text, v_recipient_id::text),
      0
    )
  );

  IF NOT private.member_discovery_target_eligible(
    v_recipient_id,
    v_sender_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT interest.status
  INTO v_interest_status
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
  VALUES (v_sender_id, v_recipient_id);

  RETURN true;
END;
$function$;

CREATE FUNCTION public.accept_member_interest(p_sender_profile_id uuid)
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

  SELECT interest.id, interest.sender_user_id, interest.status
  INTO v_interest_id, v_sender_id, v_interest_status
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

  RETURN true;
END;
$function$;

CREATE FUNCTION public.decline_member_interest(p_sender_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_recipient_id uuid := auth.uid();
  v_sender_id uuid;
  v_interest_id uuid;
BEGIN
  IF v_recipient_id IS NULL
     OR p_sender_profile_id IS NULL
     OR NOT private.member_discovery_authorized(v_recipient_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT interest.id, interest.sender_user_id
  INTO v_interest_id, v_sender_id
  FROM public.member_interests AS interest
  JOIN public.profiles AS sender_profile
    ON sender_profile.user_id = interest.sender_user_id
  WHERE interest.recipient_user_id = v_recipient_id
    AND sender_profile.discovery_id = p_sender_profile_id
    AND interest.status = 'pending'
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

  UPDATE public.member_interests
  SET status = 'declined',
      declined_at = pg_catalog.statement_timestamp(),
      updated_at = pg_catalog.statement_timestamp()
  WHERE id = v_interest_id
    AND status = 'pending';

  RETURN true;
END;
$function$;

CREATE FUNCTION public.withdraw_member_interest(p_recipient_profile_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sender_id uuid := auth.uid();
  v_recipient_id uuid;
  v_interest_id uuid;
BEGIN
  IF v_sender_id IS NULL
     OR p_recipient_profile_id IS NULL
     OR NOT private.member_discovery_authorized(v_sender_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT interest.id, interest.recipient_user_id
  INTO v_interest_id, v_recipient_id
  FROM public.member_interests AS interest
  JOIN public.profiles AS recipient_profile
    ON recipient_profile.user_id = interest.recipient_user_id
  WHERE interest.sender_user_id = v_sender_id
    AND recipient_profile.discovery_id = p_recipient_profile_id
    AND interest.status = 'pending'
  FOR UPDATE OF interest;

  IF NOT FOUND
     OR NOT private.member_discovery_target_eligible(
       v_recipient_id,
       v_sender_id
     )
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  UPDATE public.member_interests
  SET status = 'withdrawn',
      withdrawn_at = pg_catalog.statement_timestamp(),
      updated_at = pg_catalog.statement_timestamp()
  WHERE id = v_interest_id
    AND status = 'pending';

  RETURN true;
END;
$function$;

CREATE FUNCTION public.block_member(p_profile_id uuid)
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

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-interest:'
        || LEAST(v_blocker_id::text, v_blocked_id::text)
        || ':'
        || GREATEST(v_blocker_id::text, v_blocked_id::text),
      0
    )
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

  RETURN true;
END;
$function$;

CREATE FUNCTION public.unblock_member(p_profile_id uuid)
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

CREATE FUNCTION public.report_member(
  p_profile_id uuid,
  p_category text,
  p_description text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_reporter_id uuid := auth.uid();
  v_reported_id uuid;
BEGIN
  IF v_reporter_id IS NULL
     OR p_profile_id IS NULL
     OR NOT private.member_interaction_account_authorized(v_reporter_id)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  SELECT profile.user_id
  INTO v_reported_id
  FROM public.profiles AS profile
  WHERE profile.discovery_id = p_profile_id;

  IF v_reported_id IS NULL OR v_reported_id = v_reporter_id THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'member_interaction_forbidden';
  END IF;

  IF p_category IS NULL
     OR p_category NOT IN (
       'fake_profile',
       'suspicious_behavior',
       'harassment',
       'inappropriate_content',
       'misleading_information',
       'other'
     )
     OR p_description IS NULL
     OR p_description <> pg_catalog.btrim(p_description)
     OR p_description = ''
     OR pg_catalog.char_length(p_description) > 2000
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_report_invalid';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'member-report:' || v_reporter_id::text,
      0
    )
  );

  IF (
    SELECT pg_catalog.count(*)
    FROM public.member_reports AS report
    WHERE report.reporter_user_id = v_reporter_id
      AND report.created_at >=
        pg_catalog.statement_timestamp() - INTERVAL '24 hours'
  ) >= 5 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_report_rate_limited';
  END IF;

  INSERT INTO public.member_reports (
    reporter_user_id,
    reported_user_id,
    category,
    description
  )
  VALUES (
    v_reporter_id,
    v_reported_id,
    p_category,
    p_description
  );

  RETURN true;
END;
$function$;

CREATE FUNCTION public.list_own_sent_interests()
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  status text,
  created_at timestamptz,
  accepted_at timestamptz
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
     OR NOT private.member_discovery_authorized(v_user_id)
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    interest.status,
    interest.created_at,
    interest.accepted_at
  FROM public.member_interests AS interest
  JOIN public.profiles AS profile
    ON profile.user_id = interest.recipient_user_id
  WHERE interest.sender_user_id = v_user_id
    AND private.member_discovery_target_eligible(
      profile.user_id,
      v_user_id
    )
  ORDER BY interest.created_at DESC, interest.id DESC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.list_own_received_interests()
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  status text,
  created_at timestamptz,
  accepted_at timestamptz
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
     OR NOT private.member_discovery_authorized(v_user_id)
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    interest.status,
    interest.created_at,
    interest.accepted_at
  FROM public.member_interests AS interest
  JOIN public.profiles AS profile
    ON profile.user_id = interest.sender_user_id
  WHERE interest.recipient_user_id = v_user_id
    AND private.member_discovery_target_eligible(
      profile.user_id,
      v_user_id
    )
  ORDER BY interest.created_at DESC, interest.id DESC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.list_own_accepted_connections()
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  accepted_at timestamptz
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
     OR NOT private.member_discovery_authorized(v_user_id)
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    interest.accepted_at
  FROM public.member_interests AS interest
  JOIN public.profiles AS profile
    ON profile.user_id = CASE
      WHEN interest.sender_user_id = v_user_id
        THEN interest.recipient_user_id
      ELSE interest.sender_user_id
    END
  WHERE interest.status = 'accepted'
    AND (
      interest.sender_user_id = v_user_id
      OR interest.recipient_user_id = v_user_id
    )
    AND private.member_discovery_target_eligible(
      profile.user_id,
      v_user_id
    )
  ORDER BY interest.accepted_at DESC, interest.id DESC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.list_own_blocked_members()
RETURNS TABLE (
  profile_id uuid,
  display_first_name text,
  blocked_at timestamptz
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
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.discovery_id,
    profile.display_first_name,
    block.created_at
  FROM public.member_blocks AS block
  JOIN public.profiles AS profile
    ON profile.user_id = block.blocked_user_id
  WHERE block.blocker_user_id = v_user_id
    AND block.unblocked_at IS NULL
  ORDER BY block.created_at DESC, block.id DESC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.admin_list_member_reports(
  p_status text DEFAULT 'pending'
)
RETURNS TABLE (
  report_id uuid,
  reported_profile_id uuid,
  reported_display_name text,
  category text,
  description text,
  status text,
  created_at timestamptz,
  reviewed_at timestamptz,
  internal_notes text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_access_required';
  END IF;

  IF p_status IS NULL
     OR p_status NOT IN ('pending', 'reviewed', 'closed')
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_report_status_invalid';
  END IF;

  RETURN QUERY
  SELECT
    report.id,
    profile.discovery_id,
    profile.display_first_name,
    report.category,
    report.description,
    report.status,
    report.created_at,
    report.reviewed_at,
    report.internal_notes
  FROM public.member_reports AS report
  JOIN public.profiles AS profile
    ON profile.user_id = report.reported_user_id
  WHERE report.status = p_status
  ORDER BY report.created_at ASC, report.id ASC
  LIMIT 100;
END;
$function$;

CREATE FUNCTION public.admin_review_member_report(
  p_report_id uuid,
  p_decision text,
  p_internal_notes text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin_id uuid := auth.uid();
  v_status text;
  v_now timestamptz := pg_catalog.statement_timestamp();
  v_notes text;
BEGIN
  IF v_admin_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'admin_access_required';
  END IF;

  IF p_report_id IS NULL
     OR p_decision IS NULL
     OR p_decision NOT IN ('reviewed', 'closed')
     OR (p_internal_notes IS NOT NULL
       AND pg_catalog.char_length(p_internal_notes) > 4000)
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'member_report_review_invalid';
  END IF;

  SELECT report.status
  INTO v_status
  FROM public.member_reports AS report
  WHERE report.id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_report_not_found';
  END IF;

  IF v_status = p_decision THEN
    RETURN true;
  END IF;

  IF v_status = 'closed'
     OR (v_status = 'reviewed' AND p_decision = 'reviewed')
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'member_report_transition_invalid';
  END IF;

  v_notes := NULLIF(pg_catalog.btrim(p_internal_notes), '');

  UPDATE public.member_reports
  SET status = p_decision,
      updated_at = v_now,
      reviewed_at = COALESCE(reviewed_at, v_now),
      reviewed_by = COALESCE(reviewed_by, v_admin_id),
      closed_at = CASE
        WHEN p_decision = 'closed' THEN v_now
        ELSE closed_at
      END,
      closed_by = CASE
        WHEN p_decision = 'closed' THEN v_admin_id
        ELSE closed_by
      END,
      internal_notes = COALESCE(v_notes, internal_notes)
  WHERE id = p_report_id;

  INSERT INTO public.audit_log (
    actor_user_id,
    actor_kind,
    action_type,
    target_type,
    target_id,
    reason_code,
    internal_notes
  )
  VALUES (
    v_admin_id,
    'admin',
    CASE
      WHEN p_decision = 'closed' THEN 'closed_member_report'
      ELSE 'reviewed_member_report'
    END,
    'member_report',
    p_report_id,
    p_decision,
    v_notes
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.send_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.accept_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.decline_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.withdraw_member_interest(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.block_member(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.unblock_member(uuid)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.report_member(uuid, text, text)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_own_sent_interests()
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_own_received_interests()
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_own_accepted_connections()
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.list_own_blocked_members()
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.admin_list_member_reports(text)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.admin_review_member_report(uuid, text, text)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.send_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_member_interest(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.block_member(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.unblock_member(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_member(uuid, text, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_own_sent_interests()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_own_received_interests()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_own_accepted_connections()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_own_blocked_members()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_member_reports(text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_member_report(uuid, text, text)
  TO authenticated;

COMMENT ON TABLE public.member_interests IS
  'Private directed member interest history. Access and transitions are restricted to SECURITY DEFINER RPCs.';
COMMENT ON TABLE public.member_blocks IS
  'Private directional member blocks. An active block excludes both members from discovery and interaction.';
COMMENT ON TABLE public.member_reports IS
  'Private member safety reports. Reporters may submit at most five reports per rolling 24-hour window.';

COMMIT;
