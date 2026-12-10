import "server-only";

export type EnvironmentValues = Readonly<Record<string, string | undefined>>;

export type IntegrationStatus = {
  name: string;
  status: "Configured — verification pending" | "Not configured";
  details: string[];
};

function isConfigured(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function maskIdentifier(value: string | undefined): string | null {
  const identifier = value?.trim();
  if (!identifier) return null;
  if (identifier.length <= 8) return `${identifier.slice(0, 2)}••••`;
  return `${identifier.slice(0, 2)}••••${identifier.slice(-4)}`;
}

function configuredStatus(configured: boolean): IntegrationStatus["status"] {
  return configured
    ? "Configured — verification pending"
    : "Not configured";
}

export function getIntegrationStatuses(
  env: EnvironmentValues,
): IntegrationStatus[] {
  const stripeKey = env.STRIPE_SECRET_KEY?.trim() ?? "";
  const stripeMode = stripeKey.startsWith("sk_test_")
    ? "Sandbox key prefix detected"
    : stripeKey.startsWith("sk_live_")
      ? "Live key prefix detected"
      : stripeKey
        ? "Mode cannot be inferred from key prefix"
        : "No Stripe key configured";

  const twilioConfigured = [
    env.TWILIO_ACCOUNT_SID,
    env.TWILIO_API_KEY_SID,
    env.TWILIO_API_KEY_SECRET,
    env.TWILIO_VERIFY_SERVICE_SID,
  ].every(isConfigured);
  const supabaseConfigured = [
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ].every(isConfigured);

  return [
    {
      name: "Stripe",
      status: configuredStatus(isConfigured(stripeKey)),
      details: [
        stripeMode,
        `Account ID: ${maskIdentifier(env.STRIPE_ACCOUNT_ID) ?? "not recorded"}`,
        `Webhook secret: ${isConfigured(env.STRIPE_WEBHOOK_SECRET) ? "present" : "not configured"}`,
        "Last successful verification: not recorded.",
        "Implemented payment paths: Checkout and verified webhook processing; provider connectivity is not verified.",
      ],
    },
    {
      name: "Twilio Verify",
      status: configuredStatus(twilioConfigured),
      details: [
        `Account SID: ${maskIdentifier(env.TWILIO_ACCOUNT_SID) ?? "not configured"}`,
        `API key SID: ${maskIdentifier(env.TWILIO_API_KEY_SID) ?? "not configured"}`,
        `Verify service SID: ${maskIdentifier(env.TWILIO_VERIFY_SERVICE_SID) ?? "not configured"}`,
        "OTP verification only; SMS notification delivery is not configured.",
      ],
    },
    {
      name: "Email delivery",
      status: "Not configured",
      details: [
        "No email delivery provider is implemented in this application.",
        "Administrator invitation and email notifications are disabled.",
      ],
    },
    {
      name: "Supabase",
      status: configuredStatus(supabaseConfigured),
      details: [
        `Application credentials: ${supabaseConfigured ? "present" : "not configured"}`,
        "Connection and access have not been independently verified here.",
      ],
    },
    {
      name: "Profile photo storage",
      status: configuredStatus(supabaseConfigured),
      details: [
        "Profile photo storage bucket: profile-photos",
        "Bucket access and object operations have not been independently verified here.",
      ],
    },
  ];
}
