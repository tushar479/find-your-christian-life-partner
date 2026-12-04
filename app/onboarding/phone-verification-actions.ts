"use server";

import "server-only";

import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createPhoneVerificationService,
  type RpcCallResult,
  type TrustedPhoneVerificationRpc,
} from "@/lib/phone-verification/service";
import { getConfiguredTwilioVerifyProvider } from "@/lib/phone-verification/twilio";
import { getPhoneVerificationPolicy } from "@/lib/phone-verification/validation";

function isExpectedNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError"))
  );
}

async function executeRpc(
  query: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<RpcCallResult> {
  try {
    const result = await query;
    return result.error === null
      ? { ok: true, data: result.data }
      : { ok: false };
  } catch (error) {
    if (isExpectedNetworkFailure(error)) {
      return { ok: false };
    }
    throw error;
  }
}

function createTrustedRpc(): TrustedPhoneVerificationRpc | null {
  const admin = createAdminClient();
  if (!admin.ok) {
    return null;
  }

  return {
    reserve(userId) {
      return executeRpc(
        admin.client.rpc("reserve_phone_verification", {
          p_user_id: userId,
        }),
      );
    },
    attach(userId, challengeId, providerVerificationId) {
      return executeRpc(
        admin.client.rpc("attach_phone_verification_provider", {
          p_user_id: userId,
          p_challenge_id: challengeId,
          p_provider_verification_id: providerVerificationId,
        }),
      );
    },
    claim(userId, challengeId) {
      return executeRpc(
        admin.client.rpc("claim_phone_verification_check", {
          p_user_id: userId,
          p_challenge_id: challengeId,
        }),
      );
    },
    release(userId, challengeId, claimId, failureCode) {
      return executeRpc(
        admin.client.rpc("release_phone_verification_check", {
          p_user_id: userId,
          p_challenge_id: challengeId,
          p_claim_id: claimId,
          p_failure_code: failureCode,
        }),
      );
    },
    record(userId, challengeId, claimId, providerVerificationId) {
      return executeRpc(
        admin.client.rpc("record_phone_verification", {
          p_user_id: userId,
          p_challenge_id: challengeId,
          p_claim_id: claimId,
          p_provider_verification_id: providerVerificationId,
          p_provider_status: "approved",
        }),
      );
    },
  };
}

const service = createPhoneVerificationService({
  getPolicy: getPhoneVerificationPolicy,
  getProvider: getConfiguredTwilioVerifyProvider,
  getRpc: createTrustedRpc,
  async loadOwnPhone(access) {
    try {
      const { data, error } = await access.supabase
        .from("private_contacts")
        .select("phone_e164")
        .eq("user_id", access.userId)
        .maybeSingle();

      if (error) {
        return { ok: false };
      }

      return {
        ok: true,
        phoneE164:
          typeof data?.phone_e164 === "string" ? data.phone_e164 : null,
      };
    } catch (error) {
      if (isExpectedNetworkFailure(error)) {
        return { ok: false };
      }
      throw error;
    }
  },
  logFailure(event) {
    console.error("Phone verification operation failed.", event);
  },
});

export async function requestPhoneVerification() {
  const access = await getOnboardingAccess();
  return service.requestPhoneVerification(access);
}

export async function verifyPhoneCode(
  challengeId: unknown,
  code: unknown,
) {
  const access = await getOnboardingAccess();
  return service.verifyPhoneCode(access, challengeId, code);
}
