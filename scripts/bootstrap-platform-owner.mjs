import { createClient } from "@supabase/supabase-js";
import { validateBootstrapConfig } from "./bootstrap-platform-owner-config.mjs";

const { supabaseUrl, serviceRoleKey, ownerUserId } =
  validateBootstrapConfig(process.env);

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const { data, error } = await supabase.rpc("bootstrap_platform_owner", {
  p_owner_user_id: ownerUserId,
});

if (error || data !== true) {
  const code =
    error && typeof error.code === "string" && /^[0-9A-Z]{5}$/i.test(error.code)
      ? error.code.toUpperCase()
      : "unknown";
  console.error("Platform owner bootstrap failed.", { code });
  process.exitCode = 1;
} else {
  console.log("Platform owner bootstrap completed.");
}
