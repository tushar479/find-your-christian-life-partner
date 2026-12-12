import assert from "node:assert/strict";
import { mock, test } from "node:test";

const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const quoteId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const paymentId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const secretMarker = "sk_test_do_not_log_this_value";

type TestPayment = {
  id: string;
  user_id: string;
  amount_minor: number;
  currency: string;
  status: string;
  membership_price_quote_id: string;
  provider_checkout_session_id: string | null;
  application_idempotency_key: string;
};

const state = {
  access: {} as Record<string, unknown>,
  authCalls: 0,
  account: { role: "member", account_status: "pending" } as Record<
    string,
    unknown
  >,
  accountError: null as { code: string; message: string } | null,
  profile: { profile_status: "approved" } as Record<string, unknown>,
  profileError: null as { code: string; message: string } | null,
  quote: {} as Record<string, unknown> | null,
  quoteError: false,
  paymentsEnabled: true,
  freeAccessEnabled: false,
  settingsError: false,
  quoteCalls: 0,
  quoteArguments: [] as Array<Record<string, unknown> | undefined>,
  payments: [] as TestPayment[],
  paymentInsertCalls: 0,
  paymentInsertFails: false,
  stripeCreateCalls: [] as Array<{
    params: Record<string, unknown>;
    idempotencyKey: string | undefined;
  }>,
  stripeRetrieveCalls: [] as string[],
  stripeCreateFails: false,
  logs: [] as string[],
};

function freshQuote(overrides: Record<string, unknown> = {}) {
  return {
    quote_id: quoteId,
    user_id: userId,
    country_code: "CA",
    pricing_region: "CA",
    currency: "CAD",
    term_months: 12,
    payable_amount_minor: 12900,
    pricing_version: 3,
    country_verified: false,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

function resetState() {
  state.access = {
    status: "authenticated",
    userId,
    supabase: {
      rpc: async (name: string, args?: Record<string, unknown>) => {
        if (name === "get_matchmaking_settings") {
          return state.settingsError
            ? { data: null, error: { code: "42883" } }
            : { data: [{ payments_enabled: state.paymentsEnabled, temporary_free_access_enabled: state.freeAccessEnabled }], error: null };
        }
        assert.equal(name, "get_own_membership_price_quote");
        state.quoteCalls += 1;
        state.quoteArguments.push(args);
        if (state.quoteError) {
          return { data: null, error: { code: "42883" } };
        }
        return {
          data: state.quote ? [state.quote] : [],
          error: null,
        };
      },
    },
  };
  state.authCalls = 0;
  state.account = { role: "member", account_status: "pending" };
  state.accountError = null;
  state.profile = { profile_status: "approved" };
  state.profileError = null;
  state.quote = freshQuote();
  state.quoteError = false;
  state.paymentsEnabled = true;
  state.freeAccessEnabled = false;
  state.settingsError = false;
  state.quoteCalls = 0;
  state.quoteArguments = [];
  state.payments = [];
  state.paymentInsertCalls = 0;
  state.paymentInsertFails = false;
  state.stripeCreateCalls = [];
  state.stripeRetrieveCalls = [];
  state.stripeCreateFails = false;
  state.logs = [];
  process.env.STRIPE_SECRET_KEY = secretMarker;
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_checkout";
}

function paymentQuery(table: string) {
  let action: "select" | "insert" | "update" = "select";
  let payload: Record<string, unknown> = {};
  const filters: Record<string, unknown> = {};

  const result = () => {
    if (table === "users") {
      return { data: state.account, error: state.accountError };
    }
    if (table === "profiles") {
      return { data: state.profile, error: state.profileError };
    }

    if (action === "insert") {
      state.paymentInsertCalls += 1;
      if (state.paymentInsertFails) {
        return { data: null, error: { code: "23514" } };
      }

      const applicationKey = String(payload.application_idempotency_key);
      if (
        state.payments.some(
          (payment) => payment.application_idempotency_key === applicationKey,
        )
      ) {
        return { data: null, error: { code: "23505" } };
      }

      const payment = {
        ...payload,
        id: paymentId,
        provider_checkout_session_id: null,
      } as TestPayment;
      state.payments.push(payment);
      return { data: payment, error: null };
    }

    const payment = state.payments.find((candidate) =>
      Object.entries(filters).every(
        ([column, value]) => candidate[column as keyof TestPayment] === value,
      ),
    );
    if (action === "update" && payment) {
      Object.assign(payment, payload);
      return { data: null, error: null };
    }
    return { data: payment ?? null, error: null };
  };

  const builder = {
    select() {
      return this;
    },
    eq(column: string, value: unknown) {
      filters[column] = value;
      return this;
    },
    maybeSingle: async () => result(),
    single: async () => result(),
    insert(value: Record<string, unknown>) {
      action = "insert";
      payload = value;
      return this;
    },
    update(value: Record<string, unknown>) {
      action = "update";
      payload = value;
      return this;
    },
    then(
      resolve: (value: ReturnType<typeof result>) => unknown,
      reject?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve(result()).then(resolve, reject);
    },
  };

  return builder;
}

const adminClient = {
  from(table: string) {
    return paymentQuery(table);
  },
};

class StripeMock {
  static errors = { StripeError: class StripeError extends Error {} };
  checkout = {
    sessions: {
      create: async (
        params: Record<string, unknown>,
        options?: { idempotencyKey?: string },
      ) => {
        state.stripeCreateCalls.push({
          params,
          idempotencyKey: options?.idempotencyKey,
        });
        if (state.stripeCreateFails) {
          throw new Error(secretMarker);
        }
        const session = {
          id: "cs_test_checkout",
          url: "https://checkout.stripe.example/session",
          status: "open",
        };
        return session;
      },
      retrieve: async (id: string) => {
        state.stripeRetrieveCalls.push(id);
        return {
          id,
          url: "https://checkout.stripe.example/session",
          status: "open",
        };
      },
    },
  };

  constructor(key: string) {
    assert.equal(key, secretMarker);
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

installModuleMock("@/lib/onboarding/auth", {
  getOnboardingAccess: async () => {
    state.authCalls += 1;
    return state.access;
  },
});
installModuleMock("@/lib/supabase/admin", {
  createAdminClient: () => ({ ok: true, client: adminClient }),
});
installModuleMock("stripe", { default: StripeMock });

const routePromise = import("./route");

function request(
  body: unknown = { quoteId },
  origin = "https://app.example.test",
) {
  return new Request("https://app.example.test/api/stripe/checkout", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function responseJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

test("checkout rejects cross-origin, unauthenticated, and unconfirmed requests", async () => {
  const { POST } = await routePromise;
  resetState();
  const crossOrigin = await POST(request({ quoteId }, "https://evil.example"));
  assert.equal(crossOrigin.status, 403);
  assert.equal(state.authCalls, 0);

  resetState();
  state.access = { status: "unauthenticated" };
  const unauthenticated = await POST(request());
  assert.equal(unauthenticated.status, 401);

  resetState();
  state.access = { status: "email-unconfirmed", userId };
  const unconfirmed = await POST(request());
  assert.equal(unconfirmed.status, 403);
  assert.equal(state.quoteCalls, 0);
});

test("payment control blocks checkout independently of free access and fails closed on lookup failure", async () => {
  const { POST } = await routePromise;
  for (const freeAccessEnabled of [false, true]) {
    resetState();
    state.paymentsEnabled = false;
    state.freeAccessEnabled = freeAccessEnabled;
    const disabled = await POST(request());
    assert.equal(disabled.status, 503);
    assert.equal((await responseJson(disabled)).code, "payments_disabled");
    assert.equal(state.stripeCreateCalls.length, 0);
    assert.equal(state.paymentInsertCalls, 0);

    resetState();
    state.freeAccessEnabled = freeAccessEnabled;
    const enabled = await POST(request());
    assert.equal(enabled.status, 201);
    assert.equal(state.stripeCreateCalls.length, 1);
  }
  resetState();
  state.settingsError = true;
  const unavailable = await POST(request());
  assert.equal(unavailable.status, 503);
  assert.equal(state.stripeCreateCalls.length, 0);
});

test("checkout requires a pending member with an approved profile", async () => {
  const { POST } = await routePromise;
  resetState();
  state.account = { role: "admin", account_status: "pending" };
  const admin = await POST(request());
  assert.equal(admin.status, 403);
  assert.equal(state.quoteCalls, 0);

  resetState();
  state.account = { role: "member", account_status: "active" };
  const active = await POST(request());
  assert.equal(active.status, 403);

  resetState();
  state.profile = { profile_status: "under_review" };
  const unapproved = await POST(request());
  assert.equal(unapproved.status, 403);
  assert.equal(state.paymentInsertCalls, 0);
});

test("eligibility lookup failures identify the failing query without logging database messages", async () => {
  const { POST } = await routePromise;
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    state.logs.push(JSON.stringify(args));
  };

  try {
    resetState();
    state.accountError = {
      code: "42501",
      message: `${secretMarker}: users.role permission denied`,
    };
    const accountFailure = await POST(request());
    assert.equal(accountFailure.status, 503);
    assert.match(state.logs.join(" "), /account eligibility lookup failed/);
    assert.match(state.logs.join(" "), /42501/);
    assert.doesNotMatch(state.logs.join(" "), new RegExp(secretMarker));
    assert.equal(state.quoteCalls, 0);

    resetState();
    state.profileError = {
      code: "42501",
      message: `${secretMarker}: profiles permission denied`,
    };
    const profileFailure = await POST(request());
    assert.equal(profileFailure.status, 503);
    assert.match(state.logs.join(" "), /profile eligibility lookup failed/);
    assert.match(state.logs.join(" "), /42501/);
    assert.doesNotMatch(state.logs.join(" "), new RegExp(secretMarker));
    assert.equal(state.quoteCalls, 0);
  } finally {
    console.error = originalError;
  }
});

test("checkout accepts only a quote identifier and validates the owned quote", async () => {
  const { POST } = await routePromise;
  resetState();
  const tampered = await POST(
    request({ quoteId, amount: 1, currency: "USD", userId, pricingVersion: 999 }),
  );
  assert.equal(tampered.status, 400);
  assert.equal(state.quoteCalls, 0);

  resetState();
  state.quote = freshQuote({ user_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" });
  const foreignQuote = await POST(request());
  assert.equal(foreignQuote.status, 400);

  resetState();
  state.quote = freshQuote({
    expires_at: new Date(Date.now() - 1000).toISOString(),
  });
  const expired = await POST(request());
  assert.equal(expired.status, 409);

  resetState();
  state.quote = freshQuote({ currency: "USD" });
  const ineligibleCountry = await POST(request());
  assert.equal(ineligibleCountry.status, 422);
  assert.equal(state.paymentInsertCalls, 0);

  resetState();
  state.quote = freshQuote({
    country_code: "ZZZ",
    pricing_region: "ZZZ",
    currency: "USD",
  });
  const invalidCountry = await POST(request());
  assert.equal(invalidCountry.status, 422);
  assert.equal(state.paymentInsertCalls, 0);
});

test("checkout uses the stored quote and creates one idempotent payment attempt", async () => {
  const { POST } = await routePromise;
  resetState();
  const response = await POST(request());
  const body = await responseJson(response);
  assert.equal(response.status, 201);
  assert.equal(body.ok, true);
  assert.equal(body.checkoutUrl, "https://checkout.stripe.example/session");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(state.payments.length, 1);
  assert.equal(state.payments[0].user_id, userId);
  assert.equal(state.payments[0].amount_minor, 12900);
  assert.equal(state.payments[0].currency, "CAD");
  assert.equal(state.payments[0].membership_price_quote_id, quoteId);
  assert.equal(state.payments[0].status, "pending");
  assert.equal(state.stripeCreateCalls.length, 1);

  const stripeParams = state.stripeCreateCalls[0].params as {
    billing_address_collection: string;
    success_url: string;
    cancel_url: string;
    line_items: Array<{
      price_data: { unit_amount: number; currency: string };
    }>;
  };
  assert.equal(stripeParams.billing_address_collection, "required");
  assert.equal(
    stripeParams.success_url,
    "https://app.example.test/membership/success?session_id={CHECKOUT_SESSION_ID}",
  );
  assert.equal(
    stripeParams.cancel_url,
    "https://app.example.test/membership/cancel",
  );
  assert.equal(stripeParams.line_items[0].price_data.unit_amount, 12900);
  assert.equal(stripeParams.line_items[0].price_data.currency, "cad");

  const retry = await POST(request());
  const retryBody = await responseJson(retry);
  assert.equal(retry.status, 200);
  assert.equal(retryBody.code, "checkout_reused");
  assert.equal(state.payments.length, 1);
  assert.equal(state.stripeCreateCalls.length, 1);
  assert.deepEqual(state.stripeRetrieveCalls, ["cs_test_checkout"]);
});

test("checkout rejects an existing payment linked to a different quote", async () => {
  const { POST } = await routePromise;
  resetState();
  state.payments.push({
    id: paymentId,
    user_id: userId,
    amount_minor: 12900,
    currency: "CAD",
    status: "created",
    membership_price_quote_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    provider_checkout_session_id: null,
    application_idempotency_key:
      `membership-checkout:${userId}:${quoteId}`,
  });

  const response = await POST(request());
  const body = await responseJson(response);
  assert.equal(response.status, 409);
  assert.equal(body.code, "idempotency_conflict");
  assert.equal(state.paymentInsertCalls, 0);
  assert.equal(state.stripeCreateCalls.length, 0);
});

test("checkout fails closed when the quote RPC is unavailable", async () => {
  const { POST } = await routePromise;
  resetState();
  state.quoteError = true;
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    state.logs.push(args.map(String).join(" "));
  };
  try {
    const response = await POST(request());
    assert.equal(response.status, 503);
    assert.equal(state.paymentInsertCalls, 0);
  } finally {
    console.error = originalError;
  }
});

test("concurrent duplicate requests share one payment idempotency key", async () => {
  const { POST } = await routePromise;
  resetState();
  const [first, second] = await Promise.all([POST(request()), POST(request())]);
  assert.ok([200, 201].includes(first.status));
  assert.ok([200, 201].includes(second.status));
  assert.equal((await responseJson(first)).ok, true);
  assert.equal((await responseJson(second)).ok, true);
  assert.equal(state.payments.length, 1);
  assert.ok(state.stripeCreateCalls.length >= 1);
  assert.ok(
    state.stripeCreateCalls.every(
      (call) =>
        call.idempotencyKey
        === state.stripeCreateCalls[0].idempotencyKey,
    ),
  );
});

test("checkout fails closed when membership payment database support is absent", async () => {
  const { POST } = await routePromise;
  resetState();
  state.paymentInsertFails = true;
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    state.logs.push(args.map(String).join(" "));
  };
  try {
    const response = await POST(request());
    assert.equal(response.status, 503);
    assert.equal(state.stripeCreateCalls.length, 0);
  } finally {
    console.error = originalError;
  }
});

test("Stripe failures return a safe error while retaining the payment attempt", async () => {
  const { POST } = await routePromise;
  resetState();
  state.stripeCreateFails = true;
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    state.logs.push(args.map(String).join(" "));
  };
  try {
    const response = await POST(request());
    const body = await responseJson(response);
    assert.equal(response.status, 502);
    assert.equal(body.code, "checkout_unavailable");
    assert.equal(state.payments.length, 1);
    assert.equal(state.payments[0].status, "created");
    assert.equal(
      `${JSON.stringify(body)} ${state.logs.join(" ")}`.includes(secretMarker),
      false,
    );
  } finally {
    console.error = originalError;
  }
});
