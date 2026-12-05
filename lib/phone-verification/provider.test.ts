import assert from "node:assert/strict";
import test from "node:test";
import {
  createTwilioVerifyProvider,
  getTwilioVerifyConfig,
  type TwilioVerifyConfig,
} from "./twilio";

const config: TwilioVerifyConfig = {
  accountSid: `AC${"a".repeat(32)}`,
  apiKeySid: `SK${"b".repeat(32)}`,
  apiKeySecret: "test-api-secret",
  verifyServiceSid: `VA${"c".repeat(32)}`,
};
const phoneE164 = "+14155550123";
const verificationId = `VE${"d".repeat(32)}`;

test("missing or malformed credentials fail closed", () => {
  assert.equal(getTwilioVerifyConfig({}), null);
  assert.equal(
    getTwilioVerifyConfig({
      TWILIO_ACCOUNT_SID: "invalid",
      TWILIO_API_KEY_SID: config.apiKeySid,
      TWILIO_API_KEY_SECRET: config.apiKeySecret,
      TWILIO_VERIFY_SERVICE_SID: config.verifyServiceSid,
    }),
    null,
  );
});

function response(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fakeFetch(nextResponse: Response | (() => Promise<Response>)) {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    requests.push({ input, init });
    return typeof nextResponse === "function"
      ? nextResponse()
      : nextResponse;
  };
  return { fetchImpl, requests };
}

test("starts an SMS verification using the saved E.164 destination", async () => {
  const fake = fakeFetch(
    response({ sid: verificationId, status: "pending" }),
  );
  const provider = createTwilioVerifyProvider(config, fake.fetchImpl);

  const result = await provider.startVerification(phoneE164);

  assert.deepEqual(result, { ok: true, providerVerificationId: verificationId });
  assert.equal(fake.requests.length, 1);
  assert.equal(
    String(fake.requests[0].input),
    `https://verify.twilio.com/v2/Services/${config.verifyServiceSid}/Verifications`,
  );
  const headers = new Headers(fake.requests[0].init?.headers);
  assert.equal(
    headers.get("Authorization"),
    `Basic ${Buffer.from(`${config.apiKeySid}:${config.apiKeySecret}`).toString("base64")}`,
  );
  assert.equal(
    headers.get("Content-Type"),
    "application/x-www-form-urlencoded",
  );
  const body = fake.requests[0].init?.body;
  assert.ok(body instanceof URLSearchParams);
  assert.equal(body.get("To"), phoneE164);
  assert.equal(body.get("Channel"), "sms");
});

test("checks using the provider SID without sending a destination number", async () => {
  const fake = fakeFetch(response({ status: "approved" }));
  const provider = createTwilioVerifyProvider(config, fake.fetchImpl);

  const result = await provider.checkVerification(verificationId, "123456");

  assert.deepEqual(result, { ok: true, status: "approved" });
  const body = fake.requests[0].init?.body;
  assert.ok(body instanceof URLSearchParams);
  assert.equal(body.get("VerificationSid"), verificationId);
  assert.equal(body.get("Code"), "123456");
  assert.equal(body.has("To"), false);
});

test("maps pending verification checks to incorrect code", async () => {
  const provider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ status: "pending" })).fetchImpl,
  );

  assert.deepEqual(await provider.checkVerification(verificationId, "123456"), {
    ok: true,
    status: "incorrect_code",
  });
});

test("maps terminal verification states and a missing SID to expired", async () => {
  const provider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ status: "max_attempts_reached" })).fetchImpl,
  );
  const missingSidProvider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ message: "not found" }, 404)).fetchImpl,
  );

  assert.deepEqual(
    await provider.checkVerification(verificationId, "123456"),
    { ok: true, status: "expired" },
  );
  assert.deepEqual(
    await missingSidProvider.checkVerification(verificationId, "123456"),
    { ok: true, status: "expired" },
  );
});

test("maps provider rate limits and unsupported destinations safely", async () => {
  const limitedProvider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ code: 60203, message: "private details" }, 429))
      .fetchImpl,
  );
  const unsupportedProvider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ code: 60205, message: "private details" }, 403))
      .fetchImpl,
  );

  assert.deepEqual(
    await limitedProvider.startVerification(phoneE164),
    {
      ok: false,
      category: "rate_limited",
      httpStatus: 429,
      twilioErrorCode: 60203,
    },
  );
  assert.deepEqual(
    await unsupportedProvider.startVerification(phoneE164),
    {
      ok: false,
      category: "unsupported_destination",
      httpStatus: 403,
      twilioErrorCode: 60205,
    },
  );
});

test("includes only safe diagnostics for Twilio HTTP failures", async () => {
  const cases = [
    {
      status: 401,
      payload: { code: 20003, message: "private response details" },
      expected: {
        ok: false,
        category: "unavailable",
        httpStatus: 401,
        twilioErrorCode: 20003,
      },
    },
    {
      status: 403,
      payload: { message: "private response details" },
      expected: {
        ok: false,
        category: "unavailable",
        httpStatus: 403,
      },
    },
    {
      status: 400,
      payload: { code: 60205, message: "private response details" },
      expected: {
        ok: false,
        category: "unsupported_destination",
        httpStatus: 400,
        twilioErrorCode: 60205,
      },
    },
    {
      status: 429,
      payload: { code: 20429, message: "private response details" },
      expected: {
        ok: false,
        category: "rate_limited",
        httpStatus: 429,
        twilioErrorCode: 20429,
      },
    },
  ] as const;

  for (const { status, payload, expected } of cases) {
    const provider = createTwilioVerifyProvider(
      config,
      fakeFetch(response(payload, status)).fetchImpl,
    );
    const result = await provider.startVerification(phoneE164);

    assert.deepEqual(result, expected);
    assert.equal(JSON.stringify(result).includes("private response details"), false);
  }
});

test("rejects malformed provider responses without returning their contents", async () => {
  const malformedProvider = createTwilioVerifyProvider(
    config,
    fakeFetch(response({ sid: "not-a-verification-sid", status: "pending" }))
      .fetchImpl,
  );
  const invalidJsonFetch: typeof fetch = async () =>
    new Response("{", {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  const invalidJsonProvider = createTwilioVerifyProvider(
    config,
    invalidJsonFetch,
  );

  assert.deepEqual(
    await malformedProvider.startVerification(phoneE164),
    { ok: false, category: "invalid_response" },
  );
  assert.deepEqual(
    await invalidJsonProvider.startVerification(phoneE164),
    { ok: false, category: "invalid_response", httpStatus: 400 },
  );
});

test("maps network timeouts to unavailable and does not retry", async () => {
  let requestCount = 0;
  const timeoutFetch: typeof fetch = async () => {
    requestCount += 1;
    const error = new Error("test timeout");
    error.name = "TimeoutError";
    throw error;
  };
  const provider = createTwilioVerifyProvider(config, timeoutFetch);

  assert.deepEqual(await provider.startVerification(phoneE164), {
    ok: false,
    category: "unavailable",
  });
  assert.equal(requestCount, 1);
});

test("rejects invalid local inputs before making provider requests", async () => {
  const fake = fakeFetch(response({ sid: verificationId, status: "pending" }));
  const provider = createTwilioVerifyProvider(config, fake.fetchImpl);

  assert.deepEqual(await provider.startVerification("not-a-phone"), {
    ok: false,
    category: "invalid_response",
  });
  assert.deepEqual(await provider.checkVerification(verificationId, "12345"), {
    ok: false,
    category: "invalid_response",
  });
  assert.equal(fake.requests.length, 0);
});
