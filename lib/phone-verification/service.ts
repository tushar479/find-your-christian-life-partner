import type { getOnboardingAccess } from "@/lib/onboarding/auth";
import {
  isChallengeId,
  isOtpCode,
  isPhoneE164,
  type PhoneVerificationPolicy,
} from "./validation";

type OnboardingAccess = Awaited<ReturnType<typeof getOnboardingAccess>>;
type AuthenticatedAccess = Extract<
  OnboardingAccess,
  { status: "authenticated" }
>;

export type ProviderFailureCategory =
  | "rate_limited"
  | "unsupported_destination"
  | "unavailable"
  | "invalid_response";

export type ProviderStartResult =
  | { ok: true; providerVerificationId: string }
  | {
      ok: false;
      category: ProviderFailureCategory;
      httpStatus?: number;
      twilioErrorCode?: number;
    };

export type ProviderCheckResult =
  | { ok: true; status: "approved" | "incorrect_code" | "expired" }
  | { ok: false; category: ProviderFailureCategory };

export interface PhoneVerificationProvider {
  startVerification(phoneE164: string): Promise<ProviderStartResult>;
  checkVerification(
    providerVerificationId: string,
    code: string,
  ): Promise<ProviderCheckResult>;
}

export type RpcCallResult =
  | { ok: true; data: unknown }
  | { ok: false };

export interface TrustedPhoneVerificationRpc {
  reserve(userId: string): Promise<RpcCallResult>;
  attach(
    userId: string,
    challengeId: string,
    providerVerificationId: string,
  ): Promise<RpcCallResult>;
  claim(userId: string, challengeId: string): Promise<RpcCallResult>;
  release(
    userId: string,
    challengeId: string,
    claimId: string,
    failureCode: "invalid_code" | "provider_unavailable" | "provider_expired",
  ): Promise<RpcCallResult>;
  record(
    userId: string,
    challengeId: string,
    claimId: string,
    providerVerificationId: string,
  ): Promise<RpcCallResult>;
}

export type SafeFailureCategory =
  | "incorrect_code"
  | "expired"
  | "rate_limited"
  | "unsupported_destination"
  | "unavailable"
  | "invalid_response";

export type PhoneVerificationActionResult =
  | {
      ok: true;
      code: "verification_started";
      challengeId: string;
      expiresAt: string;
      resendAvailableAt: string;
    }
  | { ok: true; code: "verified" }
  | {
      ok: false;
      code:
        | "unauthenticated"
        | "email_unconfirmed"
        | "disabled"
        | "invalid_input"
        | "phone_required"
        | "already_verified"
        | SafeFailureCategory;
      retryAt?: string;
    };

export type FailureStage =
  | "phone_read"
  | "reservation"
  | "provider_start"
  | "provider_attachment"
  | "verification_claim"
  | "provider_check"
  | "verification_release"
  | "verification_record";

export interface PhoneVerificationServiceDependencies {
  getPolicy(): PhoneVerificationPolicy;
  getProvider(): PhoneVerificationProvider | null;
  getRpc(): TrustedPhoneVerificationRpc | null;
  loadOwnPhone(
    access: AuthenticatedAccess,
  ): Promise<{ ok: true; phoneE164: string | null } | { ok: false }>;
  logFailure(event: {
    failureStage: FailureStage;
    category: SafeFailureCategory;
    httpStatus?: number;
    twilioErrorCode?: number;
  }): void;
}

type JsonRecord = Record<string, unknown>;
const MIN_CLAIM_REMAINING_MS = 15_000;
const RECORD_CLAIM_REMAINING_MS = 5_000;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function accessFailure(
  access: OnboardingAccess,
): PhoneVerificationActionResult | null {
  if (access.status === "authenticated") {
    return null;
  }

  if (access.status === "unauthenticated") {
    return { ok: false, code: "unauthenticated" };
  }

  if (access.status === "email-unconfirmed") {
    return { ok: false, code: "email_unconfirmed" };
  }

  return { ok: false, code: "unavailable" };
}

function getRpcCode(data: unknown): string | null {
  return isRecord(data) && typeof data.code === "string" ? data.code : null;
}

function rpcSucceeded(data: unknown, expectedCodes: readonly string[]): boolean {
  return (
    isRecord(data) &&
    data.ok === true &&
    typeof data.code === "string" &&
    expectedCodes.includes(data.code)
  );
}

function mapDatabaseFailure(
  code: string | null,
): PhoneVerificationActionResult {
  if (code === "phone_not_available") {
    return { ok: false, code: "phone_required" };
  }
  if (code === "phone_already_verified") {
    return { ok: false, code: "already_verified" };
  }
  if (
    code === "account_send_limit" ||
    code === "phone_send_limit" ||
    code === "resend_cooldown" ||
    code === "verification_check_in_progress" ||
    code === "attempt_limit" ||
    code === "verification_check_limit"
  ) {
    return { ok: false, code: "rate_limited" };
  }
  if (
    code === "challenge_not_found" ||
    code === "challenge_expired" ||
    code === "challenge_not_active" ||
    code === "phone_changed" ||
    code === "stale_claim"
  ) {
    return { ok: false, code: "expired" };
  }

  return { ok: false, code: "unavailable" };
}

function readReservation(data: unknown):
  | {
      challengeId: string;
      phoneE164: string;
      expiresAt: string;
      resendAvailableAt: string;
    }
  | null {
  if (
    !isRecord(data) ||
    data.ok !== true ||
    data.code !== "reserved" ||
    !isChallengeId(data.challenge_id) ||
    !isPhoneE164(data.phone_e164) ||
    typeof data.expires_at !== "string" ||
    !Number.isFinite(Date.parse(data.expires_at)) ||
    typeof data.resend_available_at !== "string" ||
    !Number.isFinite(Date.parse(data.resend_available_at))
  ) {
    return null;
  }

  return {
    challengeId: data.challenge_id,
    phoneE164: data.phone_e164,
    expiresAt: data.expires_at,
    resendAvailableAt: data.resend_available_at,
  };
}

function readClaim(
  data: unknown,
  expectedChallengeId: string,
):
  | {
      claimId: string;
      providerVerificationId: string;
      expiresAt: number;
    }
  | null {
  if (
    !isRecord(data) ||
    data.ok !== true ||
    data.code !== "claimed" ||
    data.challenge_id !== expectedChallengeId ||
    !isChallengeId(data.claim_id) ||
    typeof data.provider_verification_id !== "string" ||
    !/^VE[0-9a-fA-F]{32}$/.test(data.provider_verification_id) ||
    typeof data.claim_expires_at !== "string" ||
    !Number.isFinite(Date.parse(data.claim_expires_at))
  ) {
    return null;
  }

  return {
    claimId: data.claim_id,
    providerVerificationId: data.provider_verification_id,
    expiresAt: Date.parse(data.claim_expires_at),
  };
}

function logFailure(
  dependencies: PhoneVerificationServiceDependencies,
  failureStage: FailureStage,
  category: SafeFailureCategory,
  diagnostics?: { httpStatus?: number; twilioErrorCode?: number },
) {
  const event: {
    failureStage: FailureStage;
    category: SafeFailureCategory;
    httpStatus?: number;
    twilioErrorCode?: number;
  } = { failureStage, category };

  if (
    typeof diagnostics?.httpStatus === "number" &&
    Number.isInteger(diagnostics.httpStatus) &&
    diagnostics.httpStatus >= 100 &&
    diagnostics.httpStatus <= 599
  ) {
    event.httpStatus = diagnostics.httpStatus;
  }
  if (
    typeof diagnostics?.twilioErrorCode === "number" &&
    Number.isSafeInteger(diagnostics.twilioErrorCode)
  ) {
    event.twilioErrorCode = diagnostics.twilioErrorCode;
  }

  dependencies.logFailure(event);
}

export function createPhoneVerificationService(
  dependencies: PhoneVerificationServiceDependencies,
) {
  async function requestPhoneVerification(
    access: OnboardingAccess,
  ): Promise<PhoneVerificationActionResult> {
    if (access.status !== "authenticated") {
      return (
        accessFailure(access) ?? { ok: false, code: "unavailable" }
      );
    }

    const policy = dependencies.getPolicy();
    if (
      !policy.sendPolicyValid ||
      !policy.checkPolicyValid ||
      policy.environment === null
    ) {
      return { ok: false, code: "unavailable" };
    }
    if (!policy.sendEnabled || !policy.checkEnabled) {
      return { ok: false, code: "disabled" };
    }

    const provider = dependencies.getProvider();
    if (!provider) {
      logFailure(dependencies, "provider_start", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    let developmentPhone: string | null = null;
    if (policy.environment === "development") {
      if (!policy.devAllowedRecipients?.size) {
        return { ok: false, code: "unavailable" };
      }

      const savedPhone = await dependencies.loadOwnPhone(access);
      if (!savedPhone.ok) {
        logFailure(dependencies, "phone_read", "unavailable");
        return { ok: false, code: "unavailable" };
      }
      if (!isPhoneE164(savedPhone.phoneE164)) {
        return { ok: false, code: "phone_required" };
      }
      if (!policy.devAllowedRecipients.has(savedPhone.phoneE164)) {
        return { ok: false, code: "unavailable" };
      }
      developmentPhone = savedPhone.phoneE164;
    }

    const rpc = dependencies.getRpc();
    if (!rpc) {
      logFailure(dependencies, "reservation", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const reservationResult = await rpc.reserve(access.userId);
    if (!reservationResult.ok) {
      logFailure(dependencies, "reservation", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const reservation = readReservation(reservationResult.data);
    if (!reservation) {
      const databaseCode = getRpcCode(reservationResult.data);
      if (
        databaseCode === "resend_cooldown" &&
        isRecord(reservationResult.data) &&
        typeof reservationResult.data.retry_at === "string" &&
        Number.isFinite(Date.parse(reservationResult.data.retry_at))
      ) {
        return {
          ok: false,
          code: "rate_limited",
          retryAt: reservationResult.data.retry_at,
        };
      }
      if (databaseCode) {
        return mapDatabaseFailure(databaseCode);
      }
      logFailure(dependencies, "reservation", "invalid_response");
      return { ok: false, code: "invalid_response" };
    }

    if (
      policy.environment === "development" &&
      (developmentPhone !== reservation.phoneE164 ||
        !policy.devAllowedRecipients?.has(reservation.phoneE164))
    ) {
      return { ok: false, code: "unavailable" };
    }

    const startResult = await provider.startVerification(
      reservation.phoneE164,
    );
    if (!startResult.ok) {
      logFailure(
        dependencies,
        "provider_start",
        startResult.category,
        startResult,
      );
      return { ok: false, code: startResult.category };
    }
    if (!/^VE[0-9a-fA-F]{32}$/.test(startResult.providerVerificationId)) {
      logFailure(dependencies, "provider_start", "invalid_response");
      return { ok: false, code: "invalid_response" };
    }

    const attach = () =>
      rpc.attach(
        access.userId,
        reservation.challengeId,
        startResult.providerVerificationId,
      );
    let attachmentResult = await attach();
    if (!attachmentResult.ok) {
      attachmentResult = await attach();
    }
    if (
      !attachmentResult.ok ||
      !rpcSucceeded(attachmentResult.data, ["provider_attached"])
    ) {
      const databaseCode = attachmentResult.ok
        ? getRpcCode(attachmentResult.data)
        : null;
      const failure = databaseCode
        ? mapDatabaseFailure(databaseCode)
        : { ok: false as const, code: "unavailable" as const };
      logFailure(
        dependencies,
        "provider_attachment",
        failure.code === "expired" ? "expired" : "unavailable",
      );
      return failure;
    }

    return {
      ok: true,
      code: "verification_started",
      challengeId: reservation.challengeId,
      expiresAt: reservation.expiresAt,
      resendAvailableAt: reservation.resendAvailableAt,
    };
  }

  async function verifyPhoneCode(
    access: OnboardingAccess,
    challengeId: unknown,
    code: unknown,
  ): Promise<PhoneVerificationActionResult> {
    if (access.status !== "authenticated") {
      return (
        accessFailure(access) ?? { ok: false, code: "unavailable" }
      );
    }
    if (!isChallengeId(challengeId) || !isOtpCode(code)) {
      return { ok: false, code: "invalid_input" };
    }

    const policy = dependencies.getPolicy();
    if (!policy.checkPolicyValid) {
      return { ok: false, code: "unavailable" };
    }
    if (!policy.checkEnabled) {
      return { ok: false, code: "disabled" };
    }

    const provider = dependencies.getProvider();
    if (!provider) {
      logFailure(dependencies, "provider_check", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const rpc = dependencies.getRpc();
    if (!rpc) {
      logFailure(dependencies, "verification_claim", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const claimResult = await rpc.claim(access.userId, challengeId);
    if (!claimResult.ok) {
      logFailure(dependencies, "verification_claim", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const claim = readClaim(claimResult.data, challengeId);
    if (!claim) {
      const databaseCode = getRpcCode(claimResult.data);
      if (databaseCode) {
        return mapDatabaseFailure(databaseCode);
      }
      logFailure(dependencies, "verification_claim", "invalid_response");
      return { ok: false, code: "invalid_response" };
    }

    if (claim.expiresAt - Date.now() <= MIN_CLAIM_REMAINING_MS) {
      const releaseResult = await rpc.release(
        access.userId,
        challengeId,
        claim.claimId,
        "provider_unavailable",
      );
      if (!releaseResult.ok) {
        logFailure(dependencies, "verification_release", "unavailable");
        return { ok: false, code: "unavailable" };
      }

      const releaseCode = getRpcCode(releaseResult.data);
      if (rpcSucceeded(releaseResult.data, ["provider_unavailable"])) {
        return { ok: false, code: "unavailable" };
      }
      if (releaseCode === "stale_claim" || releaseCode === "challenge_expired") {
        return { ok: false, code: "expired" };
      }

      logFailure(dependencies, "verification_release", "unavailable");
      return { ok: false, code: "unavailable" };
    }

    const checkResult = await provider.checkVerification(
      claim.providerVerificationId,
      code,
    );

    if (!checkResult.ok) {
      const releaseResult = await rpc.release(
        access.userId,
        challengeId,
        claim.claimId,
        "provider_unavailable",
      );
      if (!releaseResult.ok) {
        logFailure(dependencies, "verification_release", "unavailable");
        return { ok: false, code: "unavailable" };
      }
      const releaseCode = getRpcCode(releaseResult.data);
      if (releaseCode === "challenge_expired" || releaseCode === "stale_claim") {
        return { ok: false, code: "expired" };
      }
      if (!rpcSucceeded(releaseResult.data, ["provider_unavailable"])) {
        logFailure(dependencies, "verification_release", "unavailable");
        return { ok: false, code: "unavailable" };
      }
      logFailure(dependencies, "provider_check", checkResult.category);
      return { ok: false, code: checkResult.category };
    }

    if (checkResult.status === "incorrect_code" || checkResult.status === "expired") {
      const failureCode =
        checkResult.status === "incorrect_code"
          ? "invalid_code"
          : "provider_expired";
      const releaseResult = await rpc.release(
        access.userId,
        challengeId,
        claim.claimId,
        failureCode,
      );
      if (!releaseResult.ok) {
        logFailure(dependencies, "verification_release", "unavailable");
        return { ok: false, code: "unavailable" };
      }

      const expectedCodes =
        checkResult.status === "incorrect_code"
          ? ["invalid_code", "attempt_limit"]
          : ["challenge_expired"];
      if (!rpcSucceeded(releaseResult.data, expectedCodes)) {
        const databaseCode = getRpcCode(releaseResult.data);
        logFailure(
          dependencies,
          "verification_release",
          databaseCode === "stale_claim" ? "expired" : "unavailable",
        );
        return mapDatabaseFailure(databaseCode);
      }

      return {
        ok: false,
        code:
          checkResult.status === "incorrect_code"
            ? getRpcCode(releaseResult.data) === "attempt_limit"
              ? "rate_limited"
              : "incorrect_code"
            : "expired",
      };
    }

    if (
      claim.expiresAt - Date.now() <= RECORD_CLAIM_REMAINING_MS
    ) {
      logFailure(dependencies, "verification_record", "expired");
      return { ok: false, code: "expired" };
    }

    const record = () =>
      rpc.record(
        access.userId,
        challengeId,
        claim.claimId,
        claim.providerVerificationId,
      );

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const recordResult = await record();
      if (!recordResult.ok) {
        if (attempt === 0) {
          continue;
        }
        logFailure(dependencies, "verification_record", "unavailable");
        return { ok: false, code: "unavailable" };
      }

      if (rpcSucceeded(recordResult.data, ["verified", "already_verified"])) {
        return { ok: true, code: "verified" };
      }

      const databaseCode = getRpcCode(recordResult.data);
      if (databaseCode) {
        return mapDatabaseFailure(databaseCode);
      }
      if (attempt === 0) {
        continue;
      }

      logFailure(dependencies, "verification_record", "invalid_response");
      return { ok: false, code: "invalid_response" };
    }

    logFailure(dependencies, "verification_record", "unavailable");
    return { ok: false, code: "unavailable" };
  }

  return { requestPhoneVerification, verifyPhoneCode };
}
