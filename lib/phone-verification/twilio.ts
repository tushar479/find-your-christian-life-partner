import "server-only";

import type {
  PhoneVerificationProvider,
  ProviderCheckResult,
  ProviderFailureCategory,
  ProviderStartResult,
} from "./service";
import { isOtpCode, isPhoneE164 } from "./validation";

export interface TwilioVerifyConfig {
  accountSid: string;
  apiKeySid: string;
  apiKeySecret: string;
  verifyServiceSid: string;
}

const ACCOUNT_SID_PATTERN = /^AC[0-9a-fA-F]{32}$/;
const API_KEY_SID_PATTERN = /^SK[0-9a-fA-F]{32}$/;
const VERIFY_SERVICE_SID_PATTERN = /^VA[0-9a-fA-F]{32}$/;
const VERIFICATION_SID_PATTERN = /^VE[0-9a-fA-F]{32}$/;
const TWILIO_VERIFY_BASE_URL = "https://verify.twilio.com/v2";
const REQUEST_TIMEOUT_MS = 10_000;
interface TwilioEnvironment {
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_API_KEY_SID?: string;
  TWILIO_API_KEY_SECRET?: string;
  TWILIO_VERIFY_SERVICE_SID?: string;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readConfig(env: TwilioEnvironment): TwilioVerifyConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID;
  const apiKeySid = env.TWILIO_API_KEY_SID;
  const apiKeySecret = env.TWILIO_API_KEY_SECRET;
  const verifyServiceSid = env.TWILIO_VERIFY_SERVICE_SID;

  if (
    !accountSid ||
    !ACCOUNT_SID_PATTERN.test(accountSid) ||
    !apiKeySid ||
    !API_KEY_SID_PATTERN.test(apiKeySid) ||
    !apiKeySecret ||
    apiKeySecret.trim() === "" ||
    !verifyServiceSid ||
    !VERIFY_SERVICE_SID_PATTERN.test(verifyServiceSid)
  ) {
    return null;
  }

  return { accountSid, apiKeySid, apiKeySecret, verifyServiceSid };
}

function isExpectedNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError"))
  );
}

function providerFailure(
  category: ProviderFailureCategory,
  diagnostics?: { httpStatus?: number; twilioErrorCode?: number },
): ProviderStartResult {
  return {
    ok: false,
    category,
    ...(diagnostics?.httpStatus !== undefined
      ? { httpStatus: diagnostics.httpStatus }
      : {}),
    ...(diagnostics?.twilioErrorCode !== undefined
      ? { twilioErrorCode: diagnostics.twilioErrorCode }
      : {}),
  };
}

function readTwilioErrorCode(payload: unknown): number | undefined {
  return isRecord(payload) &&
    typeof payload.code === "number" &&
    Number.isSafeInteger(payload.code)
    ? payload.code
    : undefined;
}

function mapHttpFailure(
  status: number,
  providerCode: number | undefined,
  operation: "start" | "check",
): ProviderFailureCategory | "expired" {
  if (providerCode === 60205) {
    return "unsupported_destination";
  }

  if (operation === "check" && (status === 404 || providerCode === 60202)) {
    return "expired";
  }

  if (
    status === 429 ||
    providerCode === 60202 ||
    providerCode === 60203 ||
    providerCode === 60212 ||
    providerCode === 60245 ||
    providerCode === 20429
  ) {
    return "rate_limited";
  }

  return "unavailable";
}

function mapCheckStatus(status: unknown): ProviderCheckResult {
  if (status === "approved") {
    return { ok: true, status: "approved" };
  }

  if (status === "pending") {
    return { ok: true, status: "incorrect_code" };
  }

  if (
    status === "expired" ||
    status === "deleted" ||
    status === "max_attempts_reached" ||
    status === "canceled" ||
    status === "failed"
  ) {
    return { ok: true, status: "expired" };
  }

  return { ok: false, category: "invalid_response" };
}

export function getTwilioVerifyConfig(
  env?: TwilioEnvironment,
): TwilioVerifyConfig | null {
  return readConfig(
    env ?? {
      TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
      TWILIO_API_KEY_SID: process.env.TWILIO_API_KEY_SID,
      TWILIO_API_KEY_SECRET: process.env.TWILIO_API_KEY_SECRET,
      TWILIO_VERIFY_SERVICE_SID: process.env.TWILIO_VERIFY_SERVICE_SID,
    },
  );
}

export function createTwilioVerifyProvider(
  config: TwilioVerifyConfig,
  fetchImpl: typeof fetch = globalThis.fetch,
): PhoneVerificationProvider {
  const authorization =
    "Basic " +
    Buffer.from(`${config.apiKeySid}:${config.apiKeySecret}`).toString(
      "base64",
    );
  const servicePath = `${TWILIO_VERIFY_BASE_URL}/Services/${config.verifyServiceSid}`;

  async function post(
    path: string,
    fields: Record<string, string>,
    operation: "start" | "check",
  ): Promise<
    | { ok: true; payload: unknown }
    | {
        ok: false;
        category: ProviderFailureCategory | "expired";
        httpStatus?: number;
        twilioErrorCode?: number;
      }
  > {
    let response: Response;

    try {
      response = await fetchImpl(`${servicePath}/${path}`, {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (isExpectedNetworkFailure(error)) {
        return { ok: false, category: "unavailable" };
      }
      throw error;
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        return {
          ok: false,
          category: "invalid_response",
          httpStatus: response.status,
        };
      }
      if (isExpectedNetworkFailure(error)) {
        return {
          ok: false,
          category: "unavailable",
          httpStatus: response.status,
        };
      }
      throw error;
    }

    if (!response.ok) {
      const twilioErrorCode = readTwilioErrorCode(payload);
      return {
        ok: false,
        category: mapHttpFailure(
          response.status,
          twilioErrorCode,
          operation,
        ),
        httpStatus: response.status,
        ...(twilioErrorCode !== undefined ? { twilioErrorCode } : {}),
      };
    }

    return { ok: true, payload };
  }

  return {
    async startVerification(phoneE164) {
      if (!isPhoneE164(phoneE164)) {
        return providerFailure("invalid_response");
      }

      const result = await post(
        "Verifications",
        { To: phoneE164, Channel: "sms" },
        "start",
      );
      if (!result.ok) {
        return providerFailure(
          result.category === "expired" ? "invalid_response" : result.category,
          result,
        );
      }

      if (
        !isRecord(result.payload) ||
        result.payload.status !== "pending" ||
        typeof result.payload.sid !== "string" ||
        !VERIFICATION_SID_PATTERN.test(result.payload.sid)
      ) {
        return providerFailure("invalid_response");
      }

      return { ok: true, providerVerificationId: result.payload.sid };
    },

    async checkVerification(providerVerificationId, code) {
      if (
        !VERIFICATION_SID_PATTERN.test(providerVerificationId) ||
        !isOtpCode(code)
      ) {
        return { ok: false, category: "invalid_response" };
      }

      const result = await post(
        "VerificationCheck",
        { VerificationSid: providerVerificationId, Code: code },
        "check",
      );
      if (!result.ok) {
        if (result.category === "expired") {
          return { ok: true, status: "expired" };
        }
        return { ok: false, category: result.category };
      }

      if (!isRecord(result.payload)) {
        return { ok: false, category: "invalid_response" };
      }

      return mapCheckStatus(result.payload.status);
    },
  };
}

export function getConfiguredTwilioVerifyProvider():
  | PhoneVerificationProvider
  | null {
  const config = getTwilioVerifyConfig();
  return config ? createTwilioVerifyProvider(config) : null;
}
