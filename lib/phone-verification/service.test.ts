import assert from "node:assert/strict";
import test from "node:test";
import {
  createPhoneVerificationService,
  type PhoneVerificationProvider,
  type PhoneVerificationServiceDependencies,
  type RpcCallResult,
  type TrustedPhoneVerificationRpc,
} from "./service";
import {
  getPhoneVerificationPolicy,
  type PhoneVerificationPolicy,
} from "./validation";

const userId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";
const challengeId = "33333333-3333-4333-8333-333333333333";
const claimId = "44444444-4444-4444-8444-444444444444";
const phoneE164 = "+14155550123";
const providerVerificationId = `VE${"a".repeat(32)}`;
const code = "123456";

test("send and check policies default to disabled", () => {
  const policy = getPhoneVerificationPolicy({ NODE_ENV: "test" });

  assert.equal(policy.sendEnabled, false);
  assert.equal(policy.checkEnabled, false);
  assert.equal(policy.sendPolicyValid, true);
  assert.equal(policy.checkPolicyValid, true);
});

const authenticatedAccess = {
  status: "authenticated",
  userId,
  supabase: {} as never,
} as const;

const unconfirmedAccess = {
  status: "email-unconfirmed",
  userId,
} as const;

const unauthenticatedAccess = { status: "unauthenticated" } as const;

function success(data: unknown): RpcCallResult {
  return { ok: true, data };
}

function error(): RpcCallResult {
  return { ok: false };
}

function reserved() {
  return {
    ok: true,
    code: "reserved",
    challenge_id: challengeId,
    phone_e164: phoneE164,
    expires_at: "2026-12-04T22:00:00.000Z",
    resend_available_at: "2026-12-04T21:56:00.000Z",
    send_count: 1,
  };
}

function claimed() {
  return {
    ok: true,
    code: "claimed",
    challenge_id: challengeId,
    phone_e164: phoneE164,
    provider_verification_id: providerVerificationId,
    claim_id: claimId,
    claim_expires_at: new Date(Date.now() + 60_000).toISOString(),
    attempt_count: 1,
  };
}

interface HarnessOptions {
  policy?: Partial<PhoneVerificationPolicy>;
  provider?: Partial<PhoneVerificationProvider> | null;
  rpc?: Partial<TrustedPhoneVerificationRpc> | null;
  savedPhone?: { ok: true; phoneE164: string | null } | { ok: false };
}

function createHarness(options: HarnessOptions = {}) {
  const calls = {
    reserve: [] as string[],
    attach: [] as Array<[string, string, string]>,
    claim: [] as Array<[string, string]>,
    release: [] as Array<[string, string, string, string]>,
    record: [] as Array<[string, string, string, string]>,
    starts: [] as string[],
    checks: [] as Array<[string, string]>,
    logs: [] as Array<{
      failureStage: string;
      category: string;
      httpStatus?: number;
      twilioErrorCode?: number;
    }>,
  };

  const policy: PhoneVerificationPolicy = {
    sendPolicyValid: true,
    checkPolicyValid: true,
    sendEnabled: true,
    checkEnabled: true,
    environment: "development",
    devAllowedRecipients: new Set([phoneE164]),
    ...options.policy,
  };

  const provider: PhoneVerificationProvider = {
    async startVerification(destination) {
      calls.starts.push(destination);
      return options.provider?.startVerification
        ? options.provider.startVerification(destination)
        : { ok: true, providerVerificationId };
    },
    async checkVerification(providerId, submittedCode) {
      calls.checks.push([providerId, submittedCode]);
      return options.provider?.checkVerification
        ? options.provider.checkVerification(providerId, submittedCode)
        : { ok: true, status: "approved" };
    },
  };

  const rpc: TrustedPhoneVerificationRpc = {
    async reserve(memberId) {
      calls.reserve.push(memberId);
      return options.rpc?.reserve
        ? options.rpc.reserve(memberId)
        : success(reserved());
    },
    async attach(memberId, id, providerId) {
      calls.attach.push([memberId, id, providerId]);
      return options.rpc?.attach
        ? options.rpc.attach(memberId, id, providerId)
        : success({ ok: true, code: "provider_attached" });
    },
    async claim(memberId, id) {
      calls.claim.push([memberId, id]);
      return options.rpc?.claim
        ? options.rpc.claim(memberId, id)
        : success(claimed());
    },
    async release(memberId, id, currentClaimId, failureCode) {
      calls.release.push([memberId, id, currentClaimId, failureCode]);
      return options.rpc?.release
        ? options.rpc.release(memberId, id, currentClaimId, failureCode)
        : success({
            ok: true,
            code:
              failureCode === "provider_expired"
                ? "challenge_expired"
                : failureCode,
          });
    },
    async record(memberId, id, currentClaimId, providerId) {
      calls.record.push([memberId, id, currentClaimId, providerId]);
      return options.rpc?.record
        ? options.rpc.record(memberId, id, currentClaimId, providerId)
        : success({ ok: true, code: "verified" });
    },
  };

  const dependencies: PhoneVerificationServiceDependencies = {
    getPolicy: () => policy,
    getProvider: () => (options.provider === null ? null : provider),
    getRpc: () => (options.rpc === null ? null : rpc),
    async loadOwnPhone() {
      return options.savedPhone ?? { ok: true, phoneE164 };
    },
    logFailure(event) {
      calls.logs.push(event);
    },
  };

  return {
    service: createPhoneVerificationService(dependencies),
    calls,
  };
}

test("send requires an authenticated, email-confirmed member", async () => {
  const harness = createHarness();

  assert.deepEqual(
    await harness.service.requestPhoneVerification(unauthenticatedAccess),
    { ok: false, code: "unauthenticated" },
  );
  assert.deepEqual(
    await harness.service.requestPhoneVerification(unconfirmedAccess),
    { ok: false, code: "email_unconfirmed" },
  );
  assert.equal(harness.calls.reserve.length, 0);
  assert.equal(harness.calls.starts.length, 0);
});

test("the disabled send switch prevents reservation and provider access", async () => {
  const harness = createHarness({
    policy: { sendEnabled: false },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "disabled" },
  );
  assert.equal(harness.calls.reserve.length, 0);
  assert.equal(harness.calls.starts.length, 0);
});

test("send is disabled when checking is disabled", async () => {
  const harness = createHarness({
    policy: { sendEnabled: true, checkEnabled: false },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "disabled" },
  );
  assert.equal(harness.calls.reserve.length, 0);
  assert.equal(harness.calls.starts.length, 0);
});

test("missing provider configuration fails before consuming send quota", async () => {
  const harness = createHarness({ provider: null });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.equal(harness.calls.reserve.length, 0);
  assert.equal(harness.calls.starts.length, 0);
});

test("development sends require an allowlist and an allowed saved phone", async () => {
  const noAllowlist = createHarness({
    policy: { devAllowedRecipients: null },
  });
  const notAllowed = createHarness({
    policy: { devAllowedRecipients: new Set(["+14155550124"]) },
  });

  assert.deepEqual(
    await noAllowlist.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.deepEqual(
    await notAllowed.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.equal(noAllowlist.calls.reserve.length, 0);
  assert.equal(notAllowed.calls.reserve.length, 0);
});

test("missing saved phone and reservation limits do not call the provider", async () => {
  const noPhone = createHarness({
    savedPhone: { ok: true, phoneE164: null },
  });
  const limited = createHarness({
    rpc: {
      async reserve() {
        return success({ ok: false, code: "phone_send_limit" });
      },
    },
  });

  assert.deepEqual(
    await noPhone.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "phone_required" },
  );
  assert.deepEqual(
    await limited.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "rate_limited" },
  );
  assert.equal(noPhone.calls.reserve.length, 0);
  assert.equal(limited.calls.starts.length, 0);
});

test("resend cooldown returns only its safe retry timestamp", async () => {
  const retryAt = new Date(Date.now() + 30_000).toISOString();
  const harness = createHarness({
    rpc: {
      async reserve() {
        return success({
          ok: false,
          code: "resend_cooldown",
          retry_at: retryAt,
        });
      },
    },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "rate_limited", retryAt },
  );
  assert.equal(harness.calls.starts.length, 0);
});

test("already-verified phones are rejected by the reservation result", async () => {
  const harness = createHarness({
    rpc: {
      async reserve() {
        return success({ ok: false, code: "phone_already_verified" });
      },
    },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "already_verified" },
  );
  assert.equal(harness.calls.starts.length, 0);
});

test("a phone changed after the allowlist pre-check is never sent", async () => {
  const harness = createHarness({
    rpc: {
      async reserve() {
        return success({
          ...reserved(),
          phone_e164: "+14155550124",
        });
      },
    },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.equal(harness.calls.reserve.length, 1);
  assert.equal(harness.calls.starts.length, 0);
});

test("a successful send uses the RPC phone and returns no phone or provider SID", async () => {
  const harness = createHarness();

  const result = await harness.service.requestPhoneVerification(
    authenticatedAccess,
  );

  assert.deepEqual(result, {
    ok: true,
    code: "verification_started",
    challengeId,
    expiresAt: "2026-12-04T22:00:00.000Z",
    resendAvailableAt: "2026-12-04T21:56:00.000Z",
  });
  assert.deepEqual(harness.calls.reserve, [userId]);
  assert.deepEqual(harness.calls.starts, [phoneE164]);
  assert.deepEqual(harness.calls.attach, [
    [userId, challengeId, providerVerificationId],
  ]);
  assert.equal(JSON.stringify(result).includes(phoneE164), false);
  assert.equal(JSON.stringify(result).includes(providerVerificationId), false);
});

test("provider timeouts and malformed responses do not retry or refund sends", async () => {
  const timeout = createHarness({
    provider: {
      async startVerification() {
        return { ok: false, category: "unavailable" };
      },
    },
  });
  const malformed = createHarness({
    provider: {
      async startVerification() {
        return { ok: false, category: "invalid_response" };
      },
    },
  });

  assert.deepEqual(
    await timeout.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.deepEqual(
    await malformed.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "invalid_response" },
  );
  assert.equal(timeout.calls.reserve.length, 1);
  assert.equal(timeout.calls.starts.length, 1);
  assert.equal(timeout.calls.attach.length, 0);
  assert.equal(malformed.calls.reserve.length, 1);
  assert.equal(malformed.calls.attach.length, 0);
});

test("provider HTTP diagnostics are logged but not returned to the caller", async () => {
  const harness = createHarness({
    provider: {
      async startVerification() {
        return {
          ok: false,
          category: "unavailable",
          httpStatus: 401,
          twilioErrorCode: 20003,
        };
      },
    },
  });

  const result = await harness.service.requestPhoneVerification(
    authenticatedAccess,
  );

  assert.deepEqual(result, { ok: false, code: "unavailable" });
  assert.deepEqual(harness.calls.logs, [
    {
      failureStage: "provider_start",
      category: "unavailable",
      httpStatus: 401,
      twilioErrorCode: 20003,
    },
  ]);
  assert.equal("httpStatus" in result, false);
  assert.equal("twilioErrorCode" in result, false);
});

test("provider SID attachment retries only the same database operation", async () => {
  let attachCalls = 0;
  const harness = createHarness({
    rpc: {
      async attach() {
        attachCalls += 1;
        return attachCalls === 1
          ? error()
          : success({ ok: true, code: "provider_attached" });
      },
    },
  });

  const result = await harness.service.requestPhoneVerification(
    authenticatedAccess,
  );

  assert.equal(result.ok, true);
  assert.equal(attachCalls, 2);
  assert.equal(harness.calls.starts.length, 1);
});

test("persistent provider SID attachment failure does not resend", async () => {
  const harness = createHarness({
    rpc: {
      async attach() {
        return error();
      },
    },
  });

  assert.deepEqual(
    await harness.service.requestPhoneVerification(authenticatedAccess),
    { ok: false, code: "unavailable" },
  );
  assert.equal(harness.calls.attach.length, 2);
  assert.equal(harness.calls.starts.length, 1);
});

test("invalid challenge IDs and non-ASCII or malformed codes never claim", async () => {
  const harness = createHarness();

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      "not-a-uuid",
      code,
    ),
    { ok: false, code: "invalid_input" },
  );
  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      "１２３４５６",
    ),
    { ok: false, code: "invalid_input" },
  );
  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      "12345",
    ),
    { ok: false, code: "invalid_input" },
  );
  assert.equal(harness.calls.claim.length, 0);
  assert.equal(harness.calls.checks.length, 0);
});

test("a challenge not owned by the authenticated member never reaches Twilio", async () => {
  const harness = createHarness({
    rpc: {
      async claim(memberId) {
        assert.equal(memberId, otherUserId);
        return success({ ok: false, code: "challenge_not_found" });
      },
    },
  });
  const otherMemberAccess = {
    status: "authenticated",
    userId: otherUserId,
    supabase: {} as never,
  } as const;

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      otherMemberAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "expired" },
  );
  assert.equal(harness.calls.checks.length, 0);
});

test("a near-expired claim is released before calling the provider", async () => {
  const harness = createHarness({
    rpc: {
      async claim() {
        return success({
          ...claimed(),
          claim_expires_at: new Date(Date.now() + 5_000).toISOString(),
        });
      },
    },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "unavailable" },
  );
  assert.equal(harness.calls.checks.length, 0);
  assert.equal(harness.calls.release[0][3], "provider_unavailable");
});

test("verification access is independent from the send kill switch", async () => {
  const harness = createHarness({
    policy: { sendEnabled: false, checkEnabled: true },
  });

  const result = await harness.service.verifyPhoneCode(
    authenticatedAccess,
    challengeId,
    code,
  );
  assert.deepEqual(result, { ok: true, code: "verified" });
  assert.equal(JSON.stringify(result).includes(phoneE164), false);
  assert.equal(JSON.stringify(result).includes(providerVerificationId), false);
  assert.equal(harness.calls.reserve.length, 0);
  assert.equal(harness.calls.claim.length, 1);
  assert.equal(harness.calls.checks.length, 1);
  assert.equal(harness.calls.record.length, 1);
});

test("a disabled check policy prevents claim and provider access", async () => {
  const harness = createHarness({
    policy: { checkEnabled: false },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "disabled" },
  );
  assert.equal(harness.calls.claim.length, 0);
  assert.equal(harness.calls.checks.length, 0);
});

test("expired and invalidated challenges never reach the provider", async () => {
  const harness = createHarness({
    rpc: {
      async claim() {
        return success({ ok: false, code: "challenge_expired" });
      },
    },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "expired" },
  );
  assert.equal(harness.calls.checks.length, 0);
});

test("incorrect, expired, and unavailable provider results release the claim", async () => {
  const incorrect = createHarness({
    provider: {
      async checkVerification() {
        return { ok: true, status: "incorrect_code" };
      },
    },
  });
  const expired = createHarness({
    provider: {
      async checkVerification() {
        return { ok: true, status: "expired" };
      },
    },
  });
  const unavailable = createHarness({
    provider: {
      async checkVerification() {
        return { ok: false, category: "unavailable" };
      },
    },
  });

  assert.deepEqual(
    await incorrect.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "incorrect_code" },
  );
  assert.deepEqual(
    await expired.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "expired" },
  );
  assert.deepEqual(
    await unavailable.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "unavailable" },
  );
  assert.equal(incorrect.calls.release[0][3], "invalid_code");
  assert.equal(expired.calls.release[0][3], "provider_expired");
  assert.equal(unavailable.calls.release[0][3], "provider_unavailable");
});

test("recording retries the same database operation without another provider check", async () => {
  let recordCalls = 0;
  const harness = createHarness({
    rpc: {
      async record() {
        recordCalls += 1;
        return recordCalls === 1
          ? error()
          : success({ ok: true, code: "already_verified" });
      },
    },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: true, code: "verified" },
  );
  assert.equal(recordCalls, 2);
  assert.equal(harness.calls.checks.length, 1);
  assert.deepEqual(harness.calls.record, [
    [userId, challengeId, claimId, providerVerificationId],
    [userId, challengeId, claimId, providerVerificationId],
  ]);
});

test("persistent recording failure never returns success", async () => {
  const harness = createHarness({
    rpc: { async record() { return error(); } },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "unavailable" },
  );
  assert.equal(harness.calls.record.length, 2);
  assert.equal(harness.calls.checks.length, 1);
});

test("a phone change during verification prevents a success result", async () => {
  const harness = createHarness({
    rpc: {
      async record() {
        return success({ ok: false, code: "phone_changed" });
      },
    },
  });

  assert.deepEqual(
    await harness.service.verifyPhoneCode(
      authenticatedAccess,
      challengeId,
      code,
    ),
    { ok: false, code: "expired" },
  );
  assert.equal(harness.calls.record.length, 1);
});

test("logs contain only the failure stage and safe category", async () => {
  const harness = createHarness({
    provider: {
      async checkVerification() {
        return { ok: false, category: "unavailable" };
      },
    },
  });

  await harness.service.verifyPhoneCode(authenticatedAccess, challengeId, code);

  assert.deepEqual(harness.calls.logs, [
    { failureStage: "provider_check", category: "unavailable" },
  ]);
  const logged = JSON.stringify(harness.calls.logs);
  assert.equal(logged.includes(phoneE164), false);
  assert.equal(logged.includes(providerVerificationId), false);
  assert.equal(logged.includes(code), false);
});

test("member identity is always derived from authenticated access", async () => {
  const harness = createHarness();

  await harness.service.requestPhoneVerification(authenticatedAccess);

  assert.deepEqual(harness.calls.reserve, [userId]);
  assert.equal(harness.calls.reserve.includes(otherUserId), false);
});
