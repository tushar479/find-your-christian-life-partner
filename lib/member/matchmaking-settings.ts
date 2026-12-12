import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export async function loadMatchmakingSettings(supabase: SupabaseClient) {
  let result;
  try {
    result = await supabase.rpc("get_matchmaking_settings");
  } catch {
    console.error("Unable to load matchmaking settings.");
    return null;
  }
  const { data, error } = result;
  if (error || !Array.isArray(data) || data.length !== 1) {
    console.error("Unable to load matchmaking settings.", { code: error?.code });
    return null;
  }
  const row: unknown = data[0];
  if (
    typeof row !== "object" || row === null ||
    !("payments_enabled" in row) || typeof row.payments_enabled !== "boolean" ||
    !("temporary_free_access_enabled" in row) ||
    typeof row.temporary_free_access_enabled !== "boolean"
  ) {
    console.error("Matchmaking settings returned invalid data.");
    return null;
  }
  return {
    paymentsEnabled: row.payments_enabled,
    temporaryFreeAccessEnabled: row.temporary_free_access_enabled,
  };
}
