import Stripe from "stripe";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadMatchmakingSettings } from "@/lib/member/matchmaking-settings";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_REQUEST_BYTES = 4096;

type CheckoutQuote = {
  quote_id: string;
  user_id: string;
  country_code: string;
  pricing_region: string;
  currency: string;
  term_months: number;
  payable_amount_minor: number;
  pricing_version: number;
  country_verified: boolean;
  expires_at: string;
};

type PaymentRecord = {
  id: string;
  user_id: string;
  amount_minor: number;
  currency: string;
  status: string;
  membership_price_quote_id: string;
  provider_checkout_session_id: string | null;
};

type AdminClient = Extract<
  ReturnType<typeof createAdminClient>,
  { ok: true }
>["client"];

function jsonResponse(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeDatabaseCode(code: unknown): string {
  return typeof code === "string" && /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/i.test(code)
    ? code.toUpperCase()
    : "unknown";
}

async function parseQuoteId(request: Request): Promise<string | null> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType?.toLowerCase() !== "application/json") {
    return null;
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return null;
  }

  const body = await request.text();
  if (body.length > MAX_REQUEST_BYTES) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }

  if (
    !isRecord(parsed)
    || Object.keys(parsed).some((key) => key !== "quoteId")
    || typeof parsed.quoteId !== "string"
    || !UUID_PATTERN.test(parsed.quoteId)
  ) {
    return null;
  }

  return parsed.quoteId;
}

function toPositiveSafeInteger(value: unknown): number | null {
  const numberValue =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;

  return Number.isSafeInteger(numberValue) && numberValue > 0
    ? numberValue
    : null;
}

function parseQuote(value: unknown): CheckoutQuote | null {
  if (!isRecord(value)) {
    return null;
  }

  const amount = toPositiveSafeInteger(value.payable_amount_minor);
  const termMonths = toPositiveSafeInteger(value.term_months);
  const pricingVersion = toPositiveSafeInteger(value.pricing_version);

  if (
    typeof value.quote_id !== "string"
    || !UUID_PATTERN.test(value.quote_id)
    || typeof value.user_id !== "string"
    || !UUID_PATTERN.test(value.user_id)
    || typeof value.country_code !== "string"
    || typeof value.pricing_region !== "string"
    || typeof value.currency !== "string"
    || typeof value.country_verified !== "boolean"
    || typeof value.expires_at !== "string"
    || amount === null
    || termMonths === null
    || pricingVersion === null
  ) {
    return null;
  }

  return {
    quote_id: value.quote_id,
    user_id: value.user_id,
    country_code: value.country_code,
    pricing_region: value.pricing_region,
    currency: value.currency,
    term_months: termMonths,
    payable_amount_minor: amount,
    pricing_version: pricingVersion,
    country_verified: value.country_verified,
    expires_at: value.expires_at,
  };
}

function isCountryEligibleForCheckout(quote: CheckoutQuote): boolean {
  if (!/^[A-Z]{2}$/.test(quote.country_code)) {
    return false;
  }

  const currency =
    quote.country_code === "IN"
      ? "INR"
      : quote.country_code === "CA"
        ? "CAD"
        : "USD";

  if (quote.currency !== currency) {
    return false;
  }

  if (quote.pricing_region === "DEFAULT") {
    return !["IN", "CA", "US"].includes(quote.country_code);
  }

  return quote.pricing_region === quote.country_code;
}

function checkoutResponse(
  session: Stripe.Checkout.Session,
  code: "checkout_created" | "checkout_reused",
  status: number,
) {
  if (!session.url) {
    return jsonResponse({ ok: false, code: "checkout_unavailable" }, 503);
  }

  return jsonResponse(
    {
      ok: true,
      code,
      checkoutUrl: session.url,
      checkoutSessionId: session.id,
    },
    status,
  );
}

async function loadPayment(
  adminClient: AdminClient,
  idempotencyKey: string,
) {
  return adminClient
    .from("payments")
    .select(
      "id,user_id,amount_minor,currency,status,membership_price_quote_id,provider_checkout_session_id",
    )
    .eq("application_idempotency_key", idempotencyKey)
    .maybeSingle();
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, code: "forbidden" }, 403);
  }

  let access: Awaited<ReturnType<typeof getOnboardingAccess>>;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Stripe checkout authorization was unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (access.status === "unauthenticated") {
    return jsonResponse({ ok: false, code: "unauthenticated" }, 401);
  }
  if (access.status === "email-unconfirmed") {
    return jsonResponse({ ok: false, code: "email_unconfirmed" }, 403);
  }
  if (access.status !== "authenticated") {
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  let settings: Awaited<ReturnType<typeof loadMatchmakingSettings>>;
  try {
    settings = await loadMatchmakingSettings(access.supabase);
  } catch {
    console.error("Stripe checkout settings lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
  if (!settings) {
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
  if (!settings.paymentsEnabled) {
    return jsonResponse({ ok: false, code: "payments_disabled" }, 503);
  }

  let quoteId: string | null;
  try {
    quoteId = await parseQuoteId(request);
  } catch {
    return jsonResponse({ ok: false, code: "invalid_input" }, 400);
  }
  if (!quoteId) {
    return jsonResponse({ ok: false, code: "invalid_input" }, 400);
  }

  const admin = createAdminClient();
  if (!admin.ok) {
    console.error("Stripe checkout database configuration is unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  let accountResult;
  let profileResult;
  try {
    [accountResult, profileResult] = await Promise.all([
      admin.client
        .from("users")
        .select("role,account_status")
        .eq("id", access.userId)
        .maybeSingle(),
      admin.client
        .from("profiles")
        .select("profile_status")
        .eq("user_id", access.userId)
        .maybeSingle(),
    ]);
  } catch {
    console.error("Stripe checkout eligibility lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (accountResult.error || profileResult.error) {
    if (accountResult.error) {
      console.error("Stripe checkout account eligibility lookup failed.", {
        code: safeDatabaseCode(accountResult.error.code),
      });
    }
    if (profileResult.error) {
      console.error("Stripe checkout profile eligibility lookup failed.", {
        code: safeDatabaseCode(profileResult.error.code),
      });
    }
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }
  if (
    accountResult.data?.role !== "member"
    || accountResult.data?.account_status !== "pending"
    || profileResult.data?.profile_status !== "approved"
  ) {
    return jsonResponse({ ok: false, code: "ineligible" }, 403);
  }

  let quoteResult;
  try {
    quoteResult = await access.supabase.rpc(
      "get_own_membership_price_quote",
      { p_quote_id: quoteId },
    );
  } catch {
    console.error("Stripe checkout quote lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (quoteResult.error) {
    console.error("Stripe checkout quote lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  const quoteRows = Array.isArray(quoteResult.data)
    ? quoteResult.data
    : quoteResult.data === null
      ? []
      : [quoteResult.data];
  if (quoteRows.length !== 1) {
    return jsonResponse({ ok: false, code: "quote_not_found" }, 404);
  }

  const quote = parseQuote(quoteRows[0]);
  if (!quote || quote.quote_id !== quoteId || quote.user_id !== access.userId) {
    return jsonResponse({ ok: false, code: "quote_invalid" }, 400);
  }

  const expiryTime = Date.parse(quote.expires_at);
  if (!Number.isFinite(expiryTime)) {
    return jsonResponse({ ok: false, code: "quote_invalid" }, 400);
  }
  if (expiryTime <= Date.now()) {
    return jsonResponse({ ok: false, code: "quote_expired" }, 409);
  }
  if (
    quote.term_months !== 12
    || quote.country_verified
    || !isCountryEligibleForCheckout(quote)
  ) {
    return jsonResponse({ ok: false, code: "country_not_eligible" }, 422);
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (
    !secretKey?.startsWith("sk_test_")
    || !publishableKey?.startsWith("pk_test_")
  ) {
    console.error("Stripe sandbox configuration is unavailable.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  let stripe: Stripe;
  try {
    stripe = new Stripe(secretKey);
  } catch {
    console.error("Stripe sandbox client initialization failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  const applicationIdempotencyKey =
    `membership-checkout:${access.userId}:${quote.quote_id}`;
  let paymentResult;
  try {
    paymentResult = await loadPayment(
      admin.client,
      applicationIdempotencyKey,
    );
  } catch {
    console.error("Stripe checkout payment lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (paymentResult.error) {
    console.error("Stripe checkout payment lookup failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  let payment = paymentResult.data as PaymentRecord | null;
  if (!payment) {
    let insertResult;
    try {
      insertResult = await admin.client
        .from("payments")
        .insert({
          user_id: access.userId,
          provider: "stripe",
          payment_type: "membership",
          amount_minor: quote.payable_amount_minor,
          currency: quote.currency,
          application_idempotency_key: applicationIdempotencyKey,
          membership_price_quote_id: quote.quote_id,
          status: "created",
        })
        .select(
          "id,user_id,amount_minor,currency,status,membership_price_quote_id,provider_checkout_session_id",
        )
        .single();
    } catch {
      console.error("Stripe checkout payment creation failed.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    if (insertResult.error) {
      if (insertResult.error.code !== "23505") {
        console.error("Stripe checkout payment creation failed.");
        return jsonResponse({ ok: false, code: "unavailable" }, 503);
      }

      try {
        paymentResult = await loadPayment(
          admin.client,
          applicationIdempotencyKey,
        );
      } catch {
        console.error("Stripe checkout payment recovery failed.");
        return jsonResponse({ ok: false, code: "unavailable" }, 503);
      }

      if (paymentResult.error || !paymentResult.data) {
        console.error("Stripe checkout payment recovery failed.");
        return jsonResponse({ ok: false, code: "unavailable" }, 503);
      }
      payment = paymentResult.data as PaymentRecord;
    } else {
      payment = insertResult.data as PaymentRecord;
    }
  }

  if (
    payment.user_id !== access.userId
    || payment.amount_minor !== quote.payable_amount_minor
    || payment.currency !== quote.currency
    || payment.membership_price_quote_id !== quote.quote_id
  ) {
    return jsonResponse({ ok: false, code: "idempotency_conflict" }, 409);
  }
  if (payment.status !== "created" && payment.status !== "pending") {
    return jsonResponse({ ok: false, code: "payment_not_checkoutable" }, 409);
  }

  const origin = new URL(request.url).origin;
  if (payment.provider_checkout_session_id) {
    let existingSession: Stripe.Checkout.Session;
    try {
      existingSession = await stripe.checkout.sessions.retrieve(
        payment.provider_checkout_session_id,
      );
    } catch {
      console.error("Stripe checkout session recovery failed.");
      return jsonResponse({ ok: false, code: "unavailable" }, 503);
    }

    if (existingSession.status !== "open") {
      return jsonResponse({ ok: false, code: "checkout_session_not_open" }, 409);
    }
    return checkoutResponse(existingSession, "checkout_reused", 200);
  }

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        managed_payments: {
        enabled: false,
        },
        client_reference_id: payment.id,
        customer_creation: "always",
        billing_address_collection: "required",
        line_items: [
          {
            price_data: {
              currency: quote.currency.toLowerCase(),
              product_data: {
                name: "Annual Membership",
                description: "12-month membership",
              },
              unit_amount: quote.payable_amount_minor,
            },
            quantity: 1,
          },
        ],
        metadata: {
          payment_id: payment.id,
          quote_id: quote.quote_id,
          pricing_version: String(quote.pricing_version),
        },
        payment_intent_data: {
          metadata: {
            payment_id: payment.id,
            quote_id: quote.quote_id,
            pricing_version: String(quote.pricing_version),
          },
        },
        success_url:
          `${origin}/membership/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/membership/cancel`,
      },
      { idempotencyKey: applicationIdempotencyKey },
    );
  }  catch (error) {
  if (error instanceof Stripe.errors.StripeError) {
    console.error("Stripe Checkout session creation failed.", {
      type: error.type,
      code: error.code ?? null,
      param: error.param ?? null,
      requestId: error.requestId ?? null,
    });
  } else {
    console.error("Stripe Checkout session creation failed.", {
      type: "unexpected_error",
    });
  }

  return jsonResponse({ ok: false, code: "checkout_unavailable" }, 502);
}

  let updateResult;
  try {
    updateResult = await admin.client
      .from("payments")
      .update({
        provider_checkout_session_id: session.id,
        status: "pending",
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id)
      .eq("user_id", access.userId);
  } catch {
    console.error("Stripe checkout payment update failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  if (updateResult.error) {
    console.error("Stripe checkout payment update failed.");
    return jsonResponse({ ok: false, code: "unavailable" }, 503);
  }

  return checkoutResponse(session, "checkout_created", 201);
}
