const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT_REF_PATTERN = /^[a-z0-9]{20}$/;
const SUPABASE_HOST_SUFFIX = ".supabase.co";

export function validateBootstrapConfig(env) {
  if (env.F3_BOOTSTRAP_CONFIRM_TARGET !== "dev") {
    throw new Error(
      "Set F3_BOOTSTRAP_CONFIRM_TARGET=dev after verifying the target project.",
    );
  }

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SECRET_KEY;
  const ownerUserId = env.F3_PLATFORM_OWNER_USER_ID;
  const expectedProjectRef = env.F3_EXPECTED_SUPABASE_PROJECT_REF;

  if (!supabaseUrl || !serviceRoleKey || !ownerUserId || !expectedProjectRef) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, F3_EXPECTED_SUPABASE_PROJECT_REF, and F3_PLATFORM_OWNER_USER_ID.",
    );
  }

  if (!PROJECT_REF_PATTERN.test(expectedProjectRef)) {
    throw new Error("F3_EXPECTED_SUPABASE_PROJECT_REF is malformed.");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase project URL.");
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.port ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash ||
    !parsedUrl.hostname.endsWith(SUPABASE_HOST_SUFFIX)
  ) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must use a hosted Supabase project URL.");
  }

  const actualProjectRef = parsedUrl.hostname.slice(
    0,
    -SUPABASE_HOST_SUFFIX.length,
  );
  if (!PROJECT_REF_PATTERN.test(actualProjectRef)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL has an invalid Supabase project reference.");
  }
  if (actualProjectRef !== expectedProjectRef) {
    throw new Error("Supabase project reference does not match the expected project.");
  }

  if (!UUID_PATTERN.test(ownerUserId)) {
    throw new Error("F3_PLATFORM_OWNER_USER_ID must be an existing administrator UUID.");
  }

  return { supabaseUrl, serviceRoleKey, ownerUserId };
}
