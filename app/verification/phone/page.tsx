import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import OnboardingDataMessage from "@/app/onboarding/_components/data-message";
import PhoneVerificationClient from "@/app/verification/phone/_components/phone-verification-client";
import { requireOnboardingPageAccess } from "@/lib/onboarding/auth";
import { getTwilioVerifyConfig } from "@/lib/phone-verification/twilio";
import {
  getPhoneVerificationPolicy,
  isPhoneE164,
} from "@/lib/phone-verification/validation";

export const metadata: Metadata = {
  title: "Verify your mobile number",
  robots: { index: false, follow: false },
};

export default function PhoneVerificationPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f6f1] px-4 py-10 text-slate-900 sm:px-6">
          <p className="mx-auto mt-12 max-w-xl" role="status">
            Checking your sign-in...
          </p>
        </main>
      }
    >
      <PhoneVerificationPageContent />
    </Suspense>
  );
}

async function PhoneVerificationPageContent() {
  await connection();
  const access = await requireOnboardingPageAccess();

  if (access.status === "unavailable") {
    return (
      <PhoneVerificationPageMessage
        message="We couldn't verify your sign-in. Refresh the page to try again."
        title="Your sign-in needs attention"
      />
    );
  }

  const { data, error } = await access.supabase
    .from("private_contacts")
    .select(
      "phone_e164,phone_country_code,verified_phone_e164,phone_verified_at",
    )
    .eq("user_id", access.userId)
    .maybeSingle();

  if (error) {
    console.error("Unable to load phone verification page data.", {
      failureStage: "phone_page_load",
      category: "unavailable",
    });
    return (
      <PhoneVerificationPageMessage
        message="We couldn't load your mobile verification status. Refresh the page to try again."
        title="Your verification status is temporarily unavailable"
      />
    );
  }

  const phoneE164 =
    typeof data?.phone_e164 === "string" && isPhoneE164(data.phone_e164)
      ? data.phone_e164
      : null;
  const hasPhone = phoneE164 !== null;
  const countryCode =
    typeof data?.phone_country_code === "string" &&
    /^\+[1-9][0-9]{0,2}$/.test(data.phone_country_code)
      ? data.phone_country_code
      : null;
  const maskedPhone =
    phoneE164 === null
      ? null
      : `${countryCode ? `${countryCode} ` : ""}••••••${phoneE164.slice(-4)}`;
  const isVerified =
    phoneE164 !== null &&
    data?.verified_phone_e164 === phoneE164 &&
    typeof data.phone_verified_at === "string";

  const policy = getPhoneVerificationPolicy();
  const developmentRecipientAllowed =
    policy.environment === "production" ||
    (policy.environment === "development" &&
      phoneE164 !== null &&
      Boolean(policy.devAllowedRecipients?.has(phoneE164)));
  const verificationAvailable =
    hasPhone &&
    policy.sendPolicyValid &&
    policy.checkPolicyValid &&
    policy.sendEnabled &&
    policy.checkEnabled &&
    getTwilioVerifyConfig() !== null &&
    developmentRecipientAllowed;

  return (
    <PhoneVerificationClient
      hasPhone={hasPhone}
      isVerified={isVerified}
      key={`${hasPhone ? "phone" : "none"}:${maskedPhone ?? ""}:${isVerified}`}
      maskedPhone={maskedPhone}
      verificationAvailable={verificationAvailable}
    />
  );
}

function PhoneVerificationPageMessage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <main className="min-h-screen bg-[#f8f6f1] px-4 py-10 text-slate-900 sm:px-6">
      <div className="mx-auto mt-12 max-w-xl">
        <OnboardingDataMessage
          message={message}
          retryHref="/verification/phone"
          title={title}
        />
      </div>
    </main>
  );
}
