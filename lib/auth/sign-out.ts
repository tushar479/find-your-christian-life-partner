import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function signOutCurrentSession() {
  const supabase = await createClient();
  return supabase.auth.signOut();
}
