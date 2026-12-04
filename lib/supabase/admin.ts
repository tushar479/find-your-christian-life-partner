import "server-only";

import { createClient } from "@supabase/supabase-js";

const apiKeyOnlyFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  headers.delete("Authorization");

  return globalThis.fetch(input, { ...init, headers });
};

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return { ok: false as const };
  }

  return {
    ok: true as const,
    client: createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        fetch: apiKeyOnlyFetch,
      },
    }),
  };
}
