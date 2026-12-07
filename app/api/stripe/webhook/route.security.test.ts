import assert from "node:assert/strict";
import { mock, test } from "node:test";
import Stripe from "stripe";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const quoteId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const paymentId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const sessionId = "cs_test_checkout";
const paymentIntentId = "pi_test_payment";
const chargeId = "ch_test_charge";
const disputeId = "dp_test_dispute";
const secretKey = "sk_test_webhook";
const webhookSecret = "whsec_webhook_test_secret";

type TestRecord = Record<string, unknown>;

const signatureStripe = new Stripe(secretKey);
const state: {
  session: TestRecord;
  sessions: TestRecord[];
  intent: TestRecord;
  charge: TestRecord;
  dispute: TestRecord;
  refunds: TestRecord[];
  payment: TestRecord;
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcResult: TestRecord;
  rpcError: boolean;
  lookupError: boolean;
  apiFailure: string | null;
} = {
  session: {},
  sessions: [],
  intent: {},
  charge: {},
  dispute: {},
  refunds: [],
  payment: {},
  rpcCalls: [],
  rpcResult: { status: "processed", code: "payment_paid" },
  rpcError: false,
  lookupError: false,
  apiFailure: null,
};

function freshSession(overrides: TestRecord = {}): TestRecord {
  return {
    id: sessionId,
    object: "checkout.session",
    livemode: false,
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    client_reference_id: paymentId,
    amount_total: 12900,
    currency: "cad",
    payment_intent: paymentIntentId,
    customer_details: {
      address: { country: "CA" },
    },
    ...overrides,
  };
}

function freshIntent(overrides: TestRecord = {}): TestRecord {
  return {
    id: paymentIntentId,
    object: "payment_intent",
    livemode: false,
    status: "succeeded",
    amount: 12900,
    amount_received: 12900,
    currency: "cad",
    latest_charge: chargeId,
    ...overrides,
  };
}

function freshCharge(overrides: TestRecord = {}): TestRecord {
  return {
    id: chargeId,
    object: "charge",
    livemode: false,
    paid: true,
    captured: true,
    amount: 12900,
    amount_captured: 12900,
    amount_refunded: 0,
    currency: "cad",
    payment_intent: paymentIntentId,
    billing_details: {
      address: { country: "CA" },
    },
    ...overrides,
  };
}

function freshPayment(overrides: TestRecord = {}): TestRecord {
  return {
    id: paymentId,
    user_id: userId,
    provider: "stripe",
    payment_type: "membership",
    amount_minor: 12900,
    currency: "CAD",
    status: "pending",
    membership_price_quote_id: quoteId,
    checkout_initiated_at: new Date().toISOString(),
    provider_checkout_session_id: sessionId,
    provider_payment_id: null,
    ...overrides,
  };
}

function resetState() {
  state.session = freshSession();
  state.sessions = [state.session];
  state.intent = freshIntent();
  state.charge = freshCharge();
  state.dispute = {
    id: disputeId,
    object: "dispute",
    livemode: false,
    status: "needs_response",
    charge: chargeId,
    payment_intent: paymentIntentId,
  };
  state.refunds = [];
  state.payment = freshPayment();
  state.rpcCalls = [];
  state.rpcResult = { status: "processed", code: "payment_paid" };
  state.rpcError = false;
  state.lookupError = false;
  state.apiFailure = null;
  process.env.STRIPE_SECRET_KEY = secretKey;
  process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
}

const adminClient = {
  from(table: string) {
    assert.equal(table, "payments");
    const filters: Record<string, unknown> = {};
    const builder = {
      select() {
        return this;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        return this;
      },
      maybeSingle: async () => {
        if (state.lookupError) {
          return { data: null, error: { code: "08006" } };
        }
        if (
          filters.provider !== "stripe"
          || filters.provider_checkout_session_id !== sessionId
        ) {
          return { data: null, error: null };
        }
        return { data: state.payment, error: null };
      },
    };
    return builder;
  },
  async rpc(name: string, args: Record<string, unknown>) {
    state.rpcCalls.push({ name, args });
    if (state.rpcError) {
      return { data: null, error: { code: "08006" } };
    }
    return { data: state.rpcResult, error: null };
  },
};

class StripeMock {
  webhooks = signatureStripe.webhooks;
  checkout = {
    sessions: {
      retrieve: async (id: string) => {
        if (state.apiFailure === "session") {
          throw new Error("Stripe session failure");
        }
        assert.equal(id, sessionId);
        return state.session;
      },
      list: async () => {
        if (state.apiFailure === "session_list") {
          throw new Error("Stripe session-list failure");
        }
        return { data: state.sessions, has_more: false };
      },
    },
  };
  paymentIntents = {
    retrieve: async (id: string) => {
      if (state.apiFailure === "payment_intent") {
        throw new Error("Stripe PaymentIntent failure");
      }
      assert.equal(id, paymentIntentId);
      return state.intent;
    },
  };
  charges = {
    retrieve: async (id: string) => {
      if (state.apiFailure === "charge") {
        throw new Error("Stripe charge failure");
      }
      assert.equal(id, chargeId);
      return state.charge;
    },
  };
  disputes = {
    retrieve: async (id: string) => {
      if (state.apiFailure === "dispute") {
        throw new Error("Stripe dispute failure");
      }
      assert.equal(id, disputeId);
      return state.dispute;
    },
  };
  refunds = {
    list: async () => ({
      data: state.refunds,
      has_more: false,
    }),
  };

  constructor(key: string) {
    assert.equal(key, secretKey);
  }
}

function installModuleMock(
  specifier: string,
  exports: Record<string, unknown>,
) {
  const moduleMock = Reflect.get(mock, "module");
  if (typeof moduleMock !== "function") {
    throw new Error("Node module mocking is unavailable.");
  }
  Reflect.apply(moduleMock, mock, [specifier, { exports }]);
}

installModuleMock("@/lib/supabase/admin", {
  createAdminClient: () => ({ ok: true, client: adminClient }),
});
installModuleMock("stripe", { default: StripeMock });

const routePromise = import("./route");

function stripeEvent(type: string, object: TestRecord): TestRecord {
  return {
    id: "evt_test_delivery",
    object: "event",
    api_version: "2025-04-30.basil",
    created: Math.floor(Date.now() / 1000),
    data: { object },
    livemode: false,
    pending_webhooks: 1,
    request: null,
    type,
  };
}

function signedRequest(
  type: string,
  object: TestRecord,
  signatureOverride?: string,
) {
  const body = JSON.stringify(stripeEvent(type, object));
  const signature =
    signatureOverride
    ?? signatureStripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: webhookSecret,
    });

  return new Request("https://app.example.test/api/stripe/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
    body,
  });
}

async function responseJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

async function postEvent(type: string, object: TestRecord) {
  const { POST } = await routePromise;
  return POST(signedRequest(type, object));
}

test("webhook rejects missing and invalid Stripe signatures", async () => {
  const { POST } = await routePromise;
  resetState();
  const missing = await POST(
    new Request("https://app.example.test/api/stripe/webhook", {
      method: "POST",
      body: JSON.stringify(stripeEvent("checkout.session.completed", freshSession())),
    }),
  );
  assert.equal(missing.status, 400);
  assert.equal(state.rpcCalls.length, 0);

  const invalid = await POST(
    signedRequest(
      "checkout.session.completed",
      freshSession(),
      "t=1,v1=invalid",
    ),
  );
  assert.equal(invalid.status, 400);
  assert.equal(state.rpcCalls.length, 0);
});

test("valid signature processes a successful payment with the exact RPC contract", async () => {
  resetState();
  const response = await postEvent(
    "checkout.session.completed",
    freshSession(),
  );
  const body = await responseJson(response);
  assert.equal(response.status, 200);
  assert.equal(body.code, "payment_paid");
  assert.equal(state.rpcCalls.length, 1);
  const { name, args } = state.rpcCalls[0];
  assert.equal(name, "process_verified_stripe_payment_event");
  assert.deepEqual(Object.keys(args).sort(), [
    "p_amount_minor",
    "p_billing_country",
    "p_checkout_session_id",
    "p_currency",
    "p_dispute_id",
    "p_dispute_status",
    "p_event_created_at",
    "p_event_id",
    "p_event_type",
    "p_payload_sha256",
    "p_payment_id",
    "p_payment_intent_id",
    "p_payment_status",
    "p_refunds",
  ]);
  assert.equal(args.p_event_type, "checkout.session.completed");
  assert.equal(args.p_payment_id, paymentId);
  assert.equal(args.p_checkout_session_id, sessionId);
  assert.equal(args.p_payment_intent_id, paymentIntentId);
  assert.equal(args.p_payment_status, "paid");
  assert.equal(args.p_amount_minor, 12900);
  assert.equal(args.p_currency, "CAD");
  assert.equal(args.p_billing_country, "CA");
  assert.match(String(args.p_payload_sha256), /^[a-f0-9]{64}$/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("duplicate event delivery remains idempotent through the processor", async () => {
  resetState();
  state.rpcResult = { status: "duplicate", code: "event_duplicate" };
  const event = signedRequest(
    "checkout.session.completed",
    freshSession(),
  );
  const { POST } = await routePromise;
  const first = await POST(event.clone());
  const second = await POST(event);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await responseJson(second)).code, "event_duplicate");
  assert.equal(state.rpcCalls.length, 2);
});

test("delayed success, asynchronous failure, and expiry use verified states", async () => {
  resetState();
  let response = await postEvent(
    "checkout.session.async_payment_succeeded",
    freshSession(),
  );
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_payment_status, "paid");

  resetState();
  state.session = freshSession({ payment_status: "unpaid" });
  state.sessions = [state.session];
  state.intent = freshIntent({
    status: "requires_payment_method",
    amount_received: 0,
    latest_charge: null,
  });
  state.charge = freshCharge({
    paid: false,
    captured: false,
    amount_captured: 0,
  });
  response = await postEvent(
    "checkout.session.async_payment_failed",
    freshSession({ payment_status: "unpaid" }),
  );
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_payment_status, "unpaid");

  resetState();
  state.session = freshSession({
    status: "expired",
    payment_status: "unpaid",
    payment_intent: null,
  });
  state.sessions = [state.session];
  response = await postEvent(
    "checkout.session.expired",
    freshSession({
      status: "expired",
      payment_status: "unpaid",
      payment_intent: null,
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_payment_status, "unpaid");
});

test("refund events use authoritative refund records and normalized statuses", async () => {
  resetState();
  state.charge = freshCharge({ amount_refunded: 500 });
  state.refunds = [
    {
      id: "re_test_success",
      amount: 500,
      status: "succeeded",
      currency: "cad",
      charge: chargeId,
      payment_intent: paymentIntentId,
      reason: "requested_by_customer",
    },
    {
      id: "re_test_cancelled",
      amount: 100,
      status: "canceled",
      currency: "cad",
      charge: chargeId,
      payment_intent: paymentIntentId,
      reason: null,
    },
  ];

  const response = await postEvent("charge.refunded", freshCharge());
  assert.equal(response.status, 200);
  assert.deepEqual(state.rpcCalls[0].args.p_refunds, [
    {
      id: "re_test_success",
      amount: 500,
      status: "succeeded",
      reason: "requested_by_customer",
    },
    {
      id: "re_test_cancelled",
      amount: 100,
      status: "cancelled",
      reason: null,
    },
  ]);
});

test("dispute creation and closure map to processor-supported states", async () => {
  resetState();
  let response = await postEvent("charge.dispute.created", state.dispute);
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_dispute_id, disputeId);
  assert.equal(state.rpcCalls[0].args.p_dispute_status, "open");

  resetState();
  state.dispute = { ...state.dispute, status: "warning_closed" };
  response = await postEvent("charge.dispute.closed", state.dispute);
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_dispute_status, "won");

  resetState();
  state.dispute = { ...state.dispute, status: "lost" };
  response = await postEvent("charge.dispute.closed", state.dispute);
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_dispute_status, "lost");
});

test("amount, currency, and conflicting billing-country mismatches fail closed", async () => {
  resetState();
  let response = await postEvent(
    "checkout.session.completed",
    freshSession({ amount_total: 1 }),
  );
  assert.equal(response.status, 422);
  assert.equal(state.rpcCalls.length, 0);

  resetState();
  response = await postEvent(
    "checkout.session.completed",
    freshSession({ currency: "usd" }),
  );
  assert.equal(response.status, 422);
  assert.equal(state.rpcCalls.length, 0);

  resetState();
  state.session = freshSession({
    customer_details: { address: { country: "US" } },
  });
  state.sessions = [state.session];
  response = await postEvent(
    "checkout.session.completed",
    freshSession({
      customer_details: { address: { country: "US" } },
    }),
  );
  assert.equal(response.status, 503);
  assert.equal(state.rpcCalls.length, 0);

  resetState();
  state.session = freshSession({
    customer_details: { address: { country: "US" } },
  });
  state.sessions = [state.session];
  state.charge = freshCharge({
    billing_details: { address: { country: "US" } },
  });
  state.rpcResult = {
    status: "processed",
    code: "payment_paid_country_review_required",
  };
  response = await postEvent(
    "checkout.session.completed",
    freshSession({
      customer_details: { address: { country: "US" } },
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_billing_country, "US");
  assert.equal(
    (await responseJson(response)).code,
    "payment_paid_country_review_required",
  );
});

test("Stripe and database failures return retryable responses without processing", async () => {
  resetState();
  state.apiFailure = "session";
  let response = await postEvent(
    "checkout.session.completed",
    freshSession(),
  );
  assert.equal(response.status, 503);
  assert.equal(state.rpcCalls.length, 0);

  resetState();
  state.lookupError = true;
  response = await postEvent(
    "checkout.session.completed",
    freshSession(),
  );
  assert.equal(response.status, 503);
  assert.equal(state.rpcCalls.length, 0);

  resetState();
  state.rpcError = true;
  response = await postEvent(
    "checkout.session.completed",
    freshSession(),
  );
  assert.equal(response.status, 503);
  assert.equal(state.rpcCalls.length, 1);
  assert.equal(response.headers.get("retry-after"), "30");
});
