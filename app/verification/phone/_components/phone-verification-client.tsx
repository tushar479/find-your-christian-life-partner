"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import {
  requestPhoneVerification,
  verifyPhoneCode,
} from "@/app/onboarding/phone-verification-actions";
import type { PhoneVerificationActionResult } from "@/lib/phone-verification/service";

type PhoneVerificationClientProps = {
  hasPhone: boolean;
  maskedPhone: string | null;
  isVerified: boolean;
  verificationAvailable: boolean;
};

type VerificationScreen = "verify" | "code" | "verified";
type VerificationOperation = "send" | "verify";
type FailedActionResult = Extract<PhoneVerificationActionResult, { ok: false }>;

const CODE_PATTERN = /^[0-9]{6}$/;

function failureMessage(
  result: FailedActionResult,
  operation: VerificationOperation,
) {
  switch (result.code) {
    case "unauthenticated":
      return "Your session has ended. Please sign in again.";
    case "email_unconfirmed":
      return "Confirm your email address before verifying your mobile number.";
    case "disabled":
      return "Mobile verification is not available yet.";
    case "phone_required":
      return "Add a mobile number before requesting a verification code.";
    case "already_verified":
      return "Your mobile number is already verified.";
    case "invalid_input":
      return "Enter the six-digit verification code.";
    case "incorrect_code":
      return "That code didn't match. Try again.";
    case "expired":
      return "This code is no longer valid. Request another code or check your saved number.";
    case "rate_limited":
      if (result.retryAt) {
        return "Please wait until the resend cooldown ends before requesting another code.";
      }
      return operation === "verify"
        ? "Too many attempts or a check is still processing. Wait a little before trying again."
        : "Too many requests. Wait a little before trying again.";
    case "unsupported_destination":
      return "We can't send a code to this number right now. Check your saved number or contact support.";
    case "unavailable":
    case "invalid_response":
      return "Mobile verification is temporarily unavailable. Please try again later.";
  }
}

function remainingSeconds(timestamp: string | null) {
  if (!timestamp) {
    return 0;
  }

  const retryAt = Date.parse(timestamp);
  return Number.isFinite(retryAt)
    ? Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
    : 0;
}

export default function PhoneVerificationClient({
  hasPhone,
  maskedPhone,
  isVerified,
  verificationAvailable,
}: PhoneVerificationClientProps) {
  const router = useRouter();
  const otpInput = useRef<HTMLInputElement>(null);
  const [screen, setScreen] = useState<VerificationScreen>(
    isVerified ? "verified" : "verify",
  );
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [resendAvailableAt, setResendAvailableAt] = useState<string | null>(
    null,
  );
  const [, setCountdownTick] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const secondsRemaining = remainingSeconds(resendAvailableAt);

  useEffect(() => {
    if (!resendAvailableAt || secondsRemaining === 0) {
      return;
    }

    const timer = window.setInterval(() => {
      const secondsLeft = remainingSeconds(resendAvailableAt);
      setCountdownTick((tick) => tick + 1);
      if (secondsLeft === 0) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendAvailableAt, secondsRemaining]);

  function clearChallenge() {
    setChallengeId(null);
    setResendAvailableAt(null);
    setOtpError(null);
    if (otpInput.current) {
      otpInput.current.value = "";
    }
  }

  function handleSend() {
    if (!hasPhone || !verificationAvailable || pending) {
      return;
    }

    setMessage(null);
    startTransition(async () => {
      try {
        const result = await requestPhoneVerification();
        if (result.ok) {
          if (result.code === "verification_started") {
            setChallengeId(result.challengeId);
            setResendAvailableAt(result.resendAvailableAt);
            setScreen("code");
            setMessage(null);
            return;
          }

          setScreen("verified");
          clearChallenge();
          router.refresh();
          return;
        }

        if (result.code === "already_verified") {
          setScreen("verified");
          clearChallenge();
          router.refresh();
          return;
        }

        if (result.code === "rate_limited" && result.retryAt) {
          setResendAvailableAt(result.retryAt);
        }

        if (result.code === "phone_required") {
          router.refresh();
        }

        setMessage(failureMessage(result, "send"));
      } catch {
        setMessage(
          "We couldn't confirm the request. Please wait briefly before trying again.",
        );
      }
    });
  }

  function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challengeId || !verificationAvailable || pending) {
      return;
    }

    const input = otpInput.current;
    const code = input?.value ?? "";
    if (!CODE_PATTERN.test(code)) {
      setOtpError("Enter all six digits using 0 through 9.");
      return;
    }

    setMessage(null);
    setOtpError(null);
    startTransition(async () => {
      try {
        const result = await verifyPhoneCode(challengeId, code);
        if (input) {
          input.value = "";
        }

        if (result.ok) {
          if (result.code === "verified") {
            setScreen("verified");
            clearChallenge();
            router.refresh();
          } else {
            setMessage(
              "We couldn't confirm the verification yet. Please try again.",
            );
          }
          return;
        }

        if (result.code === "expired") {
          clearChallenge();
          setScreen("verify");
          router.refresh();
        } else if (result.code === "phone_required") {
          clearChallenge();
          setScreen("verify");
          router.refresh();
        } else if (result.code === "already_verified") {
          setScreen("verified");
          clearChallenge();
          router.refresh();
          return;
        }

        const safeMessage = failureMessage(result, "verify");
        if (
          result.code === "incorrect_code" ||
          result.code === "invalid_input"
        ) {
          setOtpError(safeMessage);
        } else {
          setMessage(safeMessage);
        }
      } catch {
        if (input) {
          input.value = "";
        }
        setMessage(
          "We couldn't confirm the verification yet. Wait briefly, then try again.",
        );
      }
    });
  }

  const showSignInLink = message?.startsWith("Your session has ended.");
  const showAccountLink = message?.startsWith("Confirm your email address");

  return (
    <main className="min-h-screen bg-[#f8f6f1] px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-6 border-b border-[#e7e2d8] pb-4">
          <Link
            className="rounded-sm text-base font-semibold tracking-tight text-[#18314f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
            href="/"
          >
            Find Your Christian Life Partner
          </Link>
        </header>

        <section
          aria-labelledby="phone-verification-heading"
          className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-sm sm:p-8"
        >
          {screen === "verified" ? (
            <div className="space-y-5">
              <div
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-full bg-green-50 text-2xl font-semibold text-green-800"
              >
                ✓
              </div>
              <div>
                <h1
                  className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl"
                  id="phone-verification-heading"
                >
                  Mobile number verified
                </h1>
                <p className="mt-3 leading-7 text-slate-700" role="status">
                  Your mobile number has been verified successfully.
                </p>
                {maskedPhone && (
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    {maskedPhone}
                  </p>
                )}
              </div>
              <p className="text-sm leading-6 text-slate-600">
                This confirms access to your saved mobile number only.
              </p>
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#18314f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                href="/onboarding/review"
              >
                Continue
              </Link>
            </div>
          ) : screen === "code" && challengeId ? (
            <div className="space-y-5">
              <div>
                <h1
                  className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl"
                  id="phone-verification-heading"
                >
                  Enter verification code
                </h1>
                <p className="mt-3 leading-7 text-slate-700">
                  Enter the six-digit code sent to your mobile number.
                </p>
                {maskedPhone && (
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    {maskedPhone}
                  </p>
                )}
              </div>

              {!verificationAvailable && (
                <p
                  className="rounded-lg border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm leading-6 text-[#5b4827]"
                  role="status"
                >
                  Mobile verification is not available yet.
                </p>
              )}

              <form className="space-y-4" onSubmit={handleVerify} noValidate>
                <div>
                  <label
                    className="block text-sm font-medium text-slate-800"
                    htmlFor="phone-verification-code"
                  >
                    Six-digit verification code
                  </label>
                  <input
                    aria-describedby={
                      otpError
                        ? "phone-code-help phone-code-error"
                        : "phone-code-help"
                    }
                    aria-invalid={otpError !== null}
                    autoComplete="one-time-code"
                    className="mt-1.5 block min-h-12 w-full rounded-lg border border-slate-300 px-4 py-3 text-lg tracking-[0.3em] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] aria-invalid:border-red-700"
                    id="phone-verification-code"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    onInput={(event) => {
                      const input = event.currentTarget;
                      input.value = input.value
                        .replace(/[^0-9]/g, "")
                        .slice(0, 6);
                      if (otpError) {
                        setOtpError(null);
                      }
                    }}
                    pattern="[0-9]{6}"
                    ref={otpInput}
                    type="text"
                  />
                  <p
                    className="mt-1.5 text-sm text-slate-600"
                    id="phone-code-help"
                  >
                    Use the six-digit code from the message.
                  </p>
                  {otpError && (
                    <p
                      className="mt-2 text-sm font-medium text-red-800"
                      id="phone-code-error"
                      role="alert"
                    >
                      {otpError}
                    </p>
                  )}
                </div>

                <button
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#18314f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={pending || !verificationAvailable}
                  type="submit"
                >
                  {pending ? "Verifying..." : "Verify mobile number"}
                </button>
              </form>

              <div className="space-y-2 border-t border-[#e8e4dc] pt-4">
                {secondsRemaining > 0 ? (
                  <p
                    aria-live="off"
                    className="text-sm text-slate-600"
                    role="timer"
                  >
                    Resend code in {secondsRemaining} seconds
                  </p>
                ) : (
                  <button
                    className="inline-flex min-h-11 items-center rounded-lg border border-[#c8a562] px-4 py-2.5 text-sm font-semibold text-[#18314f] hover:bg-[#fbf8f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={pending || !verificationAvailable}
                    onClick={handleSend}
                    type="button"
                  >
                    {pending ? "Please wait..." : "Resend code"}
                  </button>
                )}
                <Link
                  className="block min-h-11 text-sm font-medium text-[#18314f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                  href="/onboarding/basic"
                  onClick={clearChallenge}
                >
                  Change mobile number
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h1
                  className="text-2xl font-semibold tracking-tight text-[#18314f] sm:text-3xl"
                  id="phone-verification-heading"
                >
                  Verify your mobile number
                </h1>
                <p className="mt-3 leading-7 text-slate-700">
                  We&apos;ll send a verification code to confirm that you can
                  receive messages at this number.
                </p>
              </div>

              {!hasPhone ? (
                <div className="space-y-3">
                  <p className="text-sm leading-6 text-slate-700" role="status">
                    Add a mobile number before requesting a verification code.
                  </p>
                  <Link
                    className="inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                    href="/onboarding/basic"
                  >
                    Add mobile number
                  </Link>
                </div>
              ) : (
                <>
                  {maskedPhone && (
                    <p className="text-base font-medium text-slate-800">
                      {maskedPhone}
                    </p>
                  )}

                  {!verificationAvailable ? (
                    <p
                      className="rounded-lg border border-[#e5d9bd] bg-[#fbf8f0] px-4 py-3 text-sm leading-6 text-[#5b4827]"
                      role="status"
                    >
                      Mobile verification is not available yet.
                    </p>
                  ) : (
                    <button
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#18314f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={pending || secondsRemaining > 0}
                      onClick={handleSend}
                      type="button"
                    >
                      {pending ? "Sending..." : "Send verification code"}
                    </button>
                  )}

                  {secondsRemaining > 0 && (
                    <p
                      aria-live="off"
                      className="text-sm text-slate-600"
                      role="timer"
                    >
                      Try again in {secondsRemaining} seconds
                    </p>
                  )}

                  <Link
                    className="inline-flex min-h-11 items-center text-sm font-medium text-[#18314f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                    href="/onboarding/basic"
                  >
                    Change mobile number
                  </Link>
                </>
              )}
            </div>
          )}

          {message && (
            <div className="mt-5 space-y-2" role="alert">
              <p className="text-sm leading-6 text-red-800">{message}</p>
              {showSignInLink && (
                <Link
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-[#18314f] underline underline-offset-2"
                  href="/login"
                >
                  Sign in again
                </Link>
              )}
              {showAccountLink && (
                <Link
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-[#18314f] underline underline-offset-2"
                  href="/account"
                >
                  Go to your account
                </Link>
              )}
            </div>
          )}

          {screen !== "verified" && (
            <div className="mt-6 border-t border-[#e8e4dc] pt-4">
              <Link
                className="inline-flex min-h-11 items-center text-sm font-medium text-[#18314f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                href="/onboarding/review"
              >
                Back to Profile Summary
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
