import { createHash } from "node:crypto";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 1_048_576;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUPPORTED_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
]);
const PAYMENT_STATUSES = new Set([
  "created",
  "pending",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
  "disputed",
]);
const MAX_REFUND_PAGES = 10;

type CheckoutEventType =
  | "checkout.session.completed"
  | "checkout.session.async_payment_succeeded"
  | "checkout.session.async_payment_failed"
  | "checkout.session.expired";

type PaymentRecord = {
  id: string;
  user_id: string;
  provider: string;
  payment_type: string;
  amount_minor: number;
  currency: string;
  status: string;
  membership_price_quote_id: string;
  checkout_initiated_at: string;
  provider_checkout_session_id: string;
  provider_payment_id: string | null;
};

type RefundSnapshot = {
  id: string;
  amount: number;
  status: "created" | "pending" | "succeeded" | "failed" | "cancelled";
  reason: string | null;
};

type ProcessorArgs = {
  p_event_id: string;
  p_payload_sha256: string;
  p_event_type: string;
  p_event_created_at: string;
  p_payment_id: string;
  p_checkout_session_id: string;
  p_payment_intent_id: string | null;
  p_payment_status: "paid" | "unpaid";
  p_amount_minor: number;
  p_currency: string;
  p_billing_country: string | null;
  p_dispute_id: string | null;
  p_dispute_status: string | null;
  p_refunds: RefundSnapshot[];
};

type ProcessorResult = {
  status: string;
  code: string;
};

type AdminClient = Extract<
  ReturnType<typeof createAdminClient>,
  { ok: true }
>["client"];

class WebhookProcessingError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  retryable = false,
) {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (retryable) {
    headers["Retry-After"] = "30";
  }

  return Response.json(body, { status, headers });
}

function retryResponse(code: string) {
  return jsonResponse({ ok: false, code }, 503, true);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveSafeInteger(value: unknown): number | null {
  return typeof value === "number"
    && Number.isSafeInteger(value)
    && value > 0
    ? value
    : null;
}

function parsePaymentRecord(value: unknown): PaymentRecord | null {
  if (!isRecord(value)) {
    return null;
  }

  const amount = positiveSafeInteger(value.amount_minor);
  if (
    typeof value.id !== "string"
    || !UUID_PATTERN.test(value.id)
    || typeof value.user_id !== "string"
    || !UUID_PATTERN.test(value.user_id)
    || value.provider !== "stripe"
    || value.payment_type !== "membership"
    || amount === null
    || typeof value.currency !== "string"
    || !/^[A-Z]{3}$/.test(value.currency)
    || typeof value.status !== "string"
    || !PAYMENT_STATUSES.has(value.status)
    || typeof value.membership_price_quote_id !== "string"
    || !UUID_PATTERN.test(value.membership_price_quote_id)
    || typeof value.checkout_initiated_at !== "string"
    || !Number.isFinite(Date.parse(value.checkout_initiated_at))
    || typeof value.provider_checkout_session_id !== "string"
    || !/^cs_[A-Za-z0-9_]+$/.test(value.provider_checkout_session_id)
    || (
      value.provider_payment_id !== null
      && (
        typeof value.provider_payment_id !== "string"
        || !/^pi_[A-Za-z0-9]+$/.test(value.provider_payment_id)
      )
    )
  ) {
    return null;
  }

  return {
    id: value.id,
    user_id: value.user_id,
    provider: value.provider,
    payment_type: value.payment_type,
    amount_minor: amount,
    currency: value.currency,
    status: value.status,
    membership_price_quote_id: value.membership_price_quote_id,
    checkout_initiated_at: value.checkout_initiated_at,
    provider_checkout_session_id: value.provider_checkout_session_id,
    provider_payment_id: value.provider_payment_id,
  };
}

async function readRawBody(
  request: Request,
): Promise<
  | { ok: true; body: Uint8Array }
  | { ok: false; status: 400 | 413 | 503; code: string }
> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      return { ok: false, status: 400, code: "invalid_content_length" };
    }
    if (Number(contentLength) > MAX_BODY_BYTES) {
      return { ok: false, status: 413, code: "payload_too_large" };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return { ok: true, body: new Uint8Array() };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413, code: "payload_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 503, code: "request_body_unavailable" };
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, body };
}

function paymentIntentId(
  value: string | Stripe.PaymentIntent | null,
): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

function chargeId(value: string | Stripe.Charge | null): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

function sessionCurrency(session: Stripe.Checkout.Session): string {
  if (!session.currency || !/^[a-z]{3}$/i.test(session.currency)) {
    throw new WebhookProcessingError("stripe_currency_unavailable", true);
  }
  return session.currency.toUpperCase();
}

function normalizedCountry(value: string | null | undefined): string | null {
  if (value == null || value.trim() === "") {
    return null;
  }
  const country = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw new WebhookProcessingError("stripe_country_invalid", false);
  }
  return country;
}

function mergeBillingCountries(
  ...values: Array<string | null | undefined>
): string | null {
  const countries = values
    .map(normalizedCountry)
    .filter((country): country is string => country !== null);
  const distinct = new Set(countries);
  if (distinct.size > 1) {
    throw new WebhookProcessingError("billing_country_conflict", true);
  }
  return countries[0] ?? null;
}

function getSessionCountry(session: Stripe.Checkout.Session) {
  return normalizedCountry(
    session.customer_details?.address?.country,
  );
}

function getChargeCountry(charge: Stripe.Charge) {
  return normalizedCountry(charge.billing_details.address?.country);
}

function verifySandboxObject(livemode: boolean) {
  if (livemode) {
    throw new WebhookProcessingError("live_event_not_supported", false);
  }
}

function validatePaymentIntent(
  intent: Stripe.PaymentIntent,
  payment: PaymentRecord,
  expectedPaymentIntentId: string,
) {
  if (
    intent.id !== expectedPaymentIntentId
    || intent.livemode
    || intent.amount !== payment.amount_minor
    || intent.currency.toUpperCase() !== payment.currency
  ) {
    throw new WebhookProcessingError("payment_intent_mismatch", false);
  }
}

function validateCharge(
  charge: Stripe.Charge,
  payment: PaymentRecord,
  expectedPaymentIntentId: string,
) {
  if (
    charge.livemode
    || charge.amount !== payment.amount_minor
    || charge.amount_captured !== payment.amount_minor
    || charge.currency.toUpperCase() !== payment.currency
    || !charge.paid
    || !charge.captured
    || paymentIntentId(charge.payment_intent) !== expectedPaymentIntentId
  ) {
    throw new WebhookProcessingError("charge_mismatch", false);
  }
}

async function loadPaymentByCheckoutSession(
  adminClient: AdminClient,
  session: Stripe.Checkout.Session,
): Promise<PaymentRecord> {
  const result = await adminClient
    .from("payments")
    .select(
      "id,user_id,provider,payment_type,amount_minor,currency,status,membership_price_quote_id,checkout_initiated_at,provider_checkout_session_id,provider_payment_id",
    )
    .eq("provider", "stripe")
    .eq("provider_checkout_session_id", session.id)
    .maybeSingle();

  if (result.error) {
    throw new WebhookProcessingError("database_lookup_failed", true);
  }
  if (!result.data) {
    throw new WebhookProcessingError("payment_relationship_not_ready", true);
  }

  const payment = parsePaymentRecord(result.data);
  if (!payment) {
    throw new WebhookProcessingError("payment_record_invalid", false);
  }
  if (
    payment.provider_checkout_session_id !== session.id
    || session.client_reference_id !== payment.id
  ) {
    throw new WebhookProcessingError("checkout_ownership_mismatch", false);
  }

  const amount = positiveSafeInteger(session.amount_total);
  if (amount === null || amount !== payment.amount_minor) {
    throw new WebhookProcessingError("payment_amount_mismatch", false);
  }
  if (sessionCurrency(session) !== payment.currency) {
    throw new WebhookProcessingError("payment_currency_mismatch", false);
  }

  return payment;
}

async function retrieveSession(
  stripe: Stripe,
  eventSession: Stripe.Checkout.Session,
): Promise<Stripe.Checkout.Session> {
  const session = await stripe.checkout.sessions.retrieve(eventSession.id);
  verifySandboxObject(session.livemode);

  if (
    eventSession.livemode
    || eventSession.mode !== "payment"
    || session.id !== eventSession.id
    || session.mode !== "payment"
  ) {
    throw new WebhookProcessingError("checkout_session_state_invalid", false);
  }
  if (
    !["complete", "expired"].includes(session.status ?? "")
    || eventSession.status !== session.status
  ) {
    throw new WebhookProcessingError("checkout_session_state_invalid", true);
  }
  if (
    eventSession.client_reference_id !== session.client_reference_id
    || positiveSafeInteger(eventSession.amount_total) === null
    || positiveSafeInteger(eventSession.amount_total)
      !== positiveSafeInteger(session.amount_total)
    || sessionCurrency(eventSession) !== sessionCurrency(session)
  ) {
    throw new WebhookProcessingError("checkout_session_snapshot_mismatch", false);
  }

  const snapshotIntentId = paymentIntentId(eventSession.payment_intent);
  const currentIntentId = paymentIntentId(session.payment_intent);
  if (
    snapshotIntentId !== null
    && currentIntentId !== null
    && snapshotIntentId !== currentIntentId
  ) {
    throw new WebhookProcessingError("payment_intent_mismatch", false);
  }

  return session;
}

async function loadChargeForIntent(
  stripe: Stripe,
  intent: Stripe.PaymentIntent,
): Promise<Stripe.Charge | null> {
  const latestChargeId = chargeId(intent.latest_charge);
  if (!latestChargeId) {
    return null;
  }

  const charge = await stripe.charges.retrieve(latestChargeId);
  if (charge.id !== latestChargeId) {
    throw new WebhookProcessingError("charge_identity_mismatch", false);
  }
  return charge;
}

function eventTimestamp(event: Stripe.Event): string {
  if (!Number.isSafeInteger(event.created) || event.created <= 0) {
    throw new WebhookProcessingError("event_timestamp_invalid", false);
  }
  return new Date(event.created * 1000).toISOString();
}

function processorArgs(
  event: Stripe.Event,
  payloadSha256: string,
  payment: PaymentRecord,
  session: Stripe.Checkout.Session,
  intentId: string | null,
  paymentStatus: "paid" | "unpaid",
  country: string | null,
  disputeId: string | null = null,
  disputeStatus: string | null = null,
  refunds: RefundSnapshot[] = [],
): ProcessorArgs {
  return {
    p_event_id: event.id,
    p_payload_sha256: payloadSha256,
    p_event_type: event.type,
    p_event_created_at: eventTimestamp(event),
    p_payment_id: payment.id,
    p_checkout_session_id: session.id,
    p_payment_intent_id: intentId,
    p_payment_status: paymentStatus,
    p_amount_minor: payment.amount_minor,
    p_currency: payment.currency,
    p_billing_country: country,
    p_dispute_id: disputeId,
    p_dispute_status: disputeStatus,
    p_refunds: refunds,
  };
}

async function buildCheckoutSessionArgs(
  event: Stripe.Event,
  eventType: CheckoutEventType,
  eventSession: Stripe.Checkout.Session,
  payloadSha256: string,
  stripe: Stripe,
  adminClient: AdminClient,
): Promise<ProcessorArgs> {
  const session = await retrieveSession(stripe, eventSession);
  const payment = await loadPaymentByCheckoutSession(adminClient, session);

  const expectedStatus =
    eventType === "checkout.session.expired" ? "expired" : "complete";
  if (session.status !== expectedStatus) {
    throw new WebhookProcessingError("checkout_session_state_conflict", true);
  }

  if (session.payment_status === "no_payment_required") {
    throw new WebhookProcessingError("free_membership_not_supported", false);
  }
  if (session.payment_status !== "paid" && session.payment_status !== "unpaid") {
    throw new WebhookProcessingError("checkout_payment_state_invalid", true);
  }

  const intentId =
    paymentIntentId(session.payment_intent)
    ?? paymentIntentId(eventSession.payment_intent);
  if (
    payment.provider_payment_id !== null
    && intentId !== null
    && payment.provider_payment_id !== intentId
  ) {
    throw new WebhookProcessingError("payment_intent_mismatch", false);
  }

  let intent: Stripe.PaymentIntent | null = null;
  let charge: Stripe.Charge | null = null;
  if (intentId !== null) {
    intent = await stripe.paymentIntents.retrieve(intentId, {
      expand: ["latest_charge"],
    });
    verifySandboxObject(intent.livemode);
    validatePaymentIntent(intent, payment, intentId);
    if (intent.status === "succeeded") {
      charge = await loadChargeForIntent(stripe, intent);
      if (charge) {
        validateCharge(charge, payment, intentId);
      }
    }
  }

  const paymentStatus: "paid" | "unpaid" =
    session.payment_status === "paid" ? "paid" : "unpaid";
  if (paymentStatus === "paid") {
    if (
      intent === null
      || intent.status !== "succeeded"
      || intent.amount_received !== payment.amount_minor
    ) {
      throw new WebhookProcessingError("successful_payment_unverified", true);
    }
  } else if (intent?.status === "succeeded") {
    throw new WebhookProcessingError("checkout_payment_state_conflict", true);
  }

  if (
    eventType === "checkout.session.async_payment_succeeded"
    && paymentStatus !== "paid"
  ) {
    throw new WebhookProcessingError("delayed_payment_not_succeeded", true);
  }
  if (
    eventType === "checkout.session.async_payment_failed"
    && paymentStatus !== "unpaid"
  ) {
    throw new WebhookProcessingError("failed_payment_state_conflict", true);
  }
  if (
    eventType === "checkout.session.expired"
    && paymentStatus !== "unpaid"
  ) {
    throw new WebhookProcessingError("expired_session_payment_conflict", true);
  }

  const country = mergeBillingCountries(
    getSessionCountry(session),
    charge ? getChargeCountry(charge) : null,
  );

  return processorArgs(
    event,
    payloadSha256,
    payment,
    session,
    intentId,
    paymentStatus,
    country,
  );
}

async function loadSessionForPaymentIntent(
  stripe: Stripe,
  paymentIntent: Stripe.PaymentIntent,
): Promise<Stripe.Checkout.Session> {
  const sessions = await stripe.checkout.sessions.list({
    payment_intent: paymentIntent.id,
    limit: 2,
  });
  const matches = sessions.data.filter(
    (session) =>
      session.mode === "payment"
      && paymentIntentId(session.payment_intent) === paymentIntent.id,
  );

  if (matches.length !== 1 || sessions.has_more) {
    throw new WebhookProcessingError(
      "checkout_session_relationship_ambiguous",
      true,
    );
  }

  return stripe.checkout.sessions.retrieve(matches[0].id);
}

async function retrieveAuthoritativeCharge(
  stripe: Stripe,
  chargeObject: Stripe.Charge,
): Promise<Stripe.Charge> {
  const charge = await stripe.charges.retrieve(chargeObject.id, {
    expand: ["payment_intent"],
  });
  verifySandboxObject(charge.livemode);
  if (
    charge.id !== chargeObject.id
    || chargeObject.livemode
    || chargeObject.amount !== charge.amount
    || chargeObject.currency.toUpperCase() !== charge.currency.toUpperCase()
    || (
      paymentIntentId(chargeObject.payment_intent) !== null
      && paymentIntentId(chargeObject.payment_intent)
        !== paymentIntentId(charge.payment_intent)
    )
  ) {
    throw new WebhookProcessingError("charge_identity_mismatch", false);
  }
  return charge;
}

async function buildChargeContext(
  stripe: Stripe,
  adminClient: AdminClient,
  eventCharge: Stripe.Charge,
) {
  const charge = await retrieveAuthoritativeCharge(stripe, eventCharge);
  const intentId = paymentIntentId(charge.payment_intent);
  if (!intentId) {
    throw new WebhookProcessingError("payment_intent_unavailable", true);
  }

  const intent = await stripe.paymentIntents.retrieve(intentId, {
    expand: ["latest_charge"],
  });
  verifySandboxObject(intent.livemode);
  if (
    intent.status !== "succeeded"
    || intent.amount_received !== charge.amount_captured
    || paymentIntentId(charge.payment_intent) !== intent.id
  ) {
    throw new WebhookProcessingError("successful_payment_unverified", true);
  }

  const sessionFromList = await loadSessionForPaymentIntent(stripe, intent);
  const session = await retrieveSession(stripe, sessionFromList);
  const payment = await loadPaymentByCheckoutSession(adminClient, session);

  validatePaymentIntent(intent, payment, intentId);
  validateCharge(charge, payment, intentId);
  if (payment.provider_payment_id !== null && payment.provider_payment_id !== intentId) {
    throw new WebhookProcessingError("payment_intent_mismatch", false);
  }
  if (session.status !== "complete" || session.payment_status !== "paid") {
    throw new WebhookProcessingError("checkout_payment_state_conflict", true);
  }

  const country = mergeBillingCountries(
    getSessionCountry(session),
    getChargeCountry(charge),
  );

  return { charge, intent, intentId, payment, session, country };
}

function refundStatus(
  status: string | null,
): RefundSnapshot["status"] {
  switch (status) {
    case "created":
      return "created";
    case "pending":
    case "requires_action":
      return "pending";
    case "succeeded":
      return "succeeded";
    case "failed":
      return "failed";
    case "canceled":
      return "cancelled";
    default:
      throw new WebhookProcessingError("refund_status_unsupported", true);
  }
}

async function loadRefundSnapshots(
  stripe: Stripe,
  charge: Stripe.Charge,
  paymentIntentIdValue: string,
  currency: string,
): Promise<RefundSnapshot[]> {
  const refunds: Stripe.Refund[] = [];
  let page = await stripe.refunds.list({ charge: charge.id, limit: 100 });
  refunds.push(...page.data);

  let pages = 1;
  while (page.has_more) {
    if (pages >= MAX_REFUND_PAGES || page.data.length === 0) {
      throw new WebhookProcessingError("refund_history_incomplete", true);
    }
    const lastRefund = page.data[page.data.length - 1];
    page = await stripe.refunds.list({
      charge: charge.id,
      limit: 100,
      starting_after: lastRefund.id,
    });
    refunds.push(...page.data);
    pages += 1;
  }

  if (refunds.length === 0 && charge.amount_refunded > 0) {
    throw new WebhookProcessingError("refund_history_incomplete", true);
  }

  let successfulTotal = 0;
  const snapshots = refunds.map((refund): RefundSnapshot => {
    const amount = positiveSafeInteger(refund.amount);
    const refundChargeId = chargeId(refund.charge);
    const refundIntentId = paymentIntentId(refund.payment_intent);
    if (
      amount === null
      || refund.currency.toUpperCase() !== currency
      || refundChargeId !== charge.id
      || (refundIntentId !== null && refundIntentId !== paymentIntentIdValue)
      || (refund.reason != null && refund.reason.length > 80)
    ) {
      throw new WebhookProcessingError("refund_details_mismatch", false);
    }

    const status = refundStatus(refund.status);
    if (status === "succeeded") {
      successfulTotal += amount;
    }
    return {
      id: refund.id,
      amount,
      status,
      reason: refund.reason ?? null,
    };
  });

  if (
    successfulTotal > charge.amount
    || successfulTotal > Number.MAX_SAFE_INTEGER
  ) {
    throw new WebhookProcessingError("refund_total_invalid", false);
  }

  return snapshots;
}

async function buildRefundArgs(
  event: Stripe.ChargeRefundedEvent,
  payloadSha256: string,
  stripe: Stripe,
  adminClient: AdminClient,
): Promise<ProcessorArgs> {
  const context = await buildChargeContext(stripe, adminClient, event.data.object);
  if (context.charge.amount_refunded <= 0) {
    throw new WebhookProcessingError("refund_amount_unavailable", true);
  }
  const refunds = await loadRefundSnapshots(
    stripe,
    context.charge,
    context.intentId,
    context.payment.currency,
  );
  if (refunds.length === 0) {
    throw new WebhookProcessingError("refund_history_incomplete", true);
  }

  return processorArgs(
    event,
    payloadSha256,
    context.payment,
    context.session,
    context.intentId,
    "paid",
    context.country,
    null,
    null,
    refunds,
  );
}

function closedDisputeStatus(status: Stripe.Dispute.Status): "won" | "lost" {
  if (status === "lost") {
    return "lost";
  }
  if (
    status === "won"
    || status === "warning_closed"
    || status === "prevented"
  ) {
    return "won";
  }
  throw new WebhookProcessingError("dispute_not_closed", true);
}

async function buildDisputeArgs(
  event: Stripe.ChargeDisputeCreatedEvent | Stripe.ChargeDisputeClosedEvent,
  eventType: "charge.dispute.created" | "charge.dispute.closed",
  payloadSha256: string,
  stripe: Stripe,
  adminClient: AdminClient,
): Promise<ProcessorArgs> {
  const eventDispute = event.data.object;
  const dispute = await stripe.disputes.retrieve(eventDispute.id, {
    expand: ["charge", "payment_intent"],
  });
  verifySandboxObject(dispute.livemode);
  if (dispute.id !== eventDispute.id) {
    throw new WebhookProcessingError("dispute_identity_mismatch", false);
  }

  const disputeChargeId = chargeId(dispute.charge);
  if (!disputeChargeId) {
    throw new WebhookProcessingError("dispute_charge_unavailable", true);
  }
  const chargeObject = typeof dispute.charge === "string"
    ? await stripe.charges.retrieve(disputeChargeId)
    : dispute.charge;
  const context = await buildChargeContext(stripe, adminClient, chargeObject);
  const disputeIntentId = paymentIntentId(dispute.payment_intent);
  if (
    disputeIntentId !== null
    && disputeIntentId !== context.intentId
  ) {
    throw new WebhookProcessingError("dispute_payment_mismatch", false);
  }

  const status = eventType === "charge.dispute.created"
    ? "open"
    : closedDisputeStatus(dispute.status);

  return processorArgs(
    event,
    payloadSha256,
    context.payment,
    context.session,
    context.intentId,
    "paid",
    context.country,
    dispute.id,
    status,
  );
}

function parseProcessorResult(value: unknown): ProcessorResult | null {
  if (
    !isRecord(value)
    || typeof value.status !== "string"
    || typeof value.code !== "string"
  ) {
    return null;
  }
  return { status: value.status, code: value.code };
}

async function processEvent(
  event: Stripe.Event,
  body: Uint8Array,
  stripe: Stripe,
  adminClient: AdminClient,
): Promise<Response> {
  const payloadSha256 = createHash("sha256").update(body).digest("hex");
  let args: ProcessorArgs;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      args = await buildCheckoutSessionArgs(
        event,
        event.type,
        event.data.object,
        payloadSha256,
        stripe,
        adminClient,
      );
      break;
    case "charge.refunded":
      args = await buildRefundArgs(
        event,
        payloadSha256,
        stripe,
        adminClient,
      );
      break;
    case "charge.dispute.created":
      args = await buildDisputeArgs(
        event,
        event.type,
        payloadSha256,
        stripe,
        adminClient,
      );
      break;
    case "charge.dispute.closed":
      args = await buildDisputeArgs(
        event,
        event.type,
        payloadSha256,
        stripe,
        adminClient,
      );
      break;
    default:
      return jsonResponse({ ok: true, code: "event_ignored" }, 200);
  }

  const result = await adminClient.rpc(
    "process_verified_stripe_payment_event",
    args,
  );
  if (result.error) {
    throw new WebhookProcessingError("database_processing_failed", true);
  }

  const processorResult = parseProcessorResult(result.data);
  if (!processorResult) {
    throw new WebhookProcessingError("database_response_invalid", true);
  }

  if (
    processorResult.status === "processed"
    || processorResult.status === "duplicate"
  ) {
    return jsonResponse(
      { ok: true, code: processorResult.code },
      200,
    );
  }
  if (processorResult.status === "retryable") {
    throw new WebhookProcessingError("event_processing_retryable", true);
  }
  if (processorResult.status === "rejected") {
    return jsonResponse(
      { ok: false, code: "event_rejected" },
      422,
    );
  }

  throw new WebhookProcessingError("database_response_invalid", true);
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return jsonResponse({ ok: false, code: "signature_required" }, 400);
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (
    !secretKey?.startsWith("sk_test_")
    || !webhookSecret?.startsWith("whsec_")
  ) {
    console.error("Stripe sandbox webhook configuration is unavailable.");
    return retryResponse("webhook_unavailable");
  }

  const rawBody = await readRawBody(request);
  if (!rawBody.ok) {
    return jsonResponse(
      { ok: false, code: rawBody.code },
      rawBody.status,
      rawBody.status === 503,
    );
  }

  let stripe: Stripe;
  let event: Stripe.Event;
  try {
    stripe = new Stripe(secretKey);
    event = stripe.webhooks.constructEvent(
      rawBody.body,
      signature,
      webhookSecret,
    );
  } catch {
    return jsonResponse({ ok: false, code: "invalid_signature" }, 400);
  }

  if (!SUPPORTED_EVENTS.has(event.type)) {
    return jsonResponse({ ok: true, code: "event_ignored" }, 200);
  }
  if (event.livemode || event.account) {
    return jsonResponse({ ok: false, code: "unsupported_event_source" }, 400);
  }

  const admin = createAdminClient();
  if (!admin.ok) {
    console.error("Stripe webhook database configuration is unavailable.");
    return retryResponse("webhook_unavailable");
  }

  try {
    return await processEvent(event, rawBody.body, stripe, admin.client);
  } catch (error) {
    if (error instanceof WebhookProcessingError) {
      if (error.retryable) {
        console.error("Stripe webhook processing will be retried.");
        return retryResponse(error.code);
      }
      console.error("Stripe webhook event validation failed.");
      return jsonResponse({ ok: false, code: error.code }, 422);
    }

    console.error("Stripe webhook processing failed.");
    return retryResponse("webhook_processing_failed");
  }
}
