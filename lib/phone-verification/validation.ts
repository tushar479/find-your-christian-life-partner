export type PhoneVerificationEnvironment = "development" | "production";

export interface PhoneVerificationPolicy {
  sendPolicyValid: boolean;
  checkPolicyValid: boolean;
  sendEnabled: boolean;
  checkEnabled: boolean;
  environment: PhoneVerificationEnvironment | null;
  devAllowedRecipients: ReadonlySet<string> | null;
}

const CHALLENGE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_E164_PATTERN = /^\+[1-9][0-9]{1,14}$/;
const OTP_PATTERN = /^[0-9]{6}$/;

export function isChallengeId(value: unknown): value is string {
  return typeof value === "string" && CHALLENGE_ID_PATTERN.test(value);
}

export function isPhoneE164(value: unknown): value is string {
  return typeof value === "string" && PHONE_E164_PATTERN.test(value);
}

export function isOtpCode(value: unknown): value is string {
  return typeof value === "string" && OTP_PATTERN.test(value);
}

function parseBoolean(
  value: string | undefined,
  defaultValue: boolean,
): { valid: boolean; value: boolean } {
  if (value === undefined) {
    return { valid: true, value: defaultValue };
  }

  if (value === "true") {
    return { valid: true, value: true };
  }

  if (value === "false") {
    return { valid: true, value: false };
  }

  return { valid: false, value: false };
}

function parseAllowedRecipients(
  value: string | undefined,
): ReadonlySet<string> | null {
  if (value === undefined || value.trim() === "") {
    return null;
  }

  const recipients = value.split(",").map((recipient) => recipient.trim());
  if (recipients.some((recipient) => !isPhoneE164(recipient))) {
    return null;
  }

  return new Set(recipients);
}

export function getPhoneVerificationPolicy(
  env: NodeJS.ProcessEnv = process.env,
): PhoneVerificationPolicy {
  const send = parseBoolean(env.PHONE_VERIFICATION_SEND_ENABLED, false);
  const check = parseBoolean(env.PHONE_VERIFICATION_CHECK_ENABLED, false);
  const configuredEnvironment =
    env.PHONE_VERIFICATION_ENVIRONMENT?.trim() || "development";
  const environment =
    configuredEnvironment === "development" ||
    configuredEnvironment === "production"
      ? configuredEnvironment
      : null;

  return {
    sendPolicyValid: send.valid && environment !== null,
    checkPolicyValid: check.valid,
    sendEnabled: send.value,
    checkEnabled: check.value,
    environment,
    devAllowedRecipients: parseAllowedRecipients(
      env.PHONE_VERIFICATION_DEV_ALLOWED_RECIPIENTS,
    ),
  };
}
