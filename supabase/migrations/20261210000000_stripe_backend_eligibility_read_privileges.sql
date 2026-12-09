BEGIN;

GRANT SELECT (id, role, account_status)
  ON TABLE public.users
  TO service_role;

GRANT SELECT (user_id, profile_status)
  ON TABLE public.profiles
  TO service_role;

COMMIT;
