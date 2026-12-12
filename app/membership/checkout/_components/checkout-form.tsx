"use client";

import { useRef, useState, type FormEvent } from "react";

type CheckoutResponse = {
  ok?: unknown;
  code?: unknown;
  checkoutUrl?: unknown;
};

function isRecord(value: unknown): value is CheckoutResponse {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getCheckoutErrorMessage(code: unknown) {
  switch (code) {
    case "unauthenticated":
      return "Please sign in before continuing to payment.";
    case "email_unconfirmed":
      return "Confirm your email address before continuing to payment.";
    case "payments_disabled":
      return "Membership payments are temporarily unavailable. Please check back later.";
    case "ineligible":
      return "Your account is not currently eligible for membership checkout.";
    case "quote_expired":
      return "This price quote has expired. Reload the page for a fresh quote.";
    case "country_not_eligible":
      return "Membership pricing is not currently available for your country.";
    case "payment_not_checkoutable":
    case "checkout_session_not_open":
      return "This payment attempt is no longer available. Reload the page to continue.";
    default:
      return "Checkout is temporarily unavailable. Please try again.";
  }
}

function isStripeCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.stripe.com";
  } catch {
    return false;
  }
}

export default function CheckoutForm({ quoteId }: { quoteId: string }) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const requestInFlight = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!acknowledged || requestInFlight.current) {
      return;
    }

    requestInFlight.current = true;
    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteId }),
        cache: "no-store",
      });
      const payload: unknown = await response.json();

      if (!isRecord(payload) || !response.ok || payload.ok !== true) {
        setErrorMessage(
          getCheckoutErrorMessage(isRecord(payload) ? payload.code : null),
        );
        return;
      }

      if (!isStripeCheckoutUrl(payload.checkoutUrl)) {
        setErrorMessage("Checkout is temporarily unavailable. Please try again.");
        return;
      }

      window.location.assign(payload.checkoutUrl);
    } catch {
      setErrorMessage("Checkout is temporarily unavailable. Please try again.");
    } finally {
      requestInFlight.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
      <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
        <input
          checked={acknowledged}
          className="mt-1 size-4 accent-[#18314f]"
          onChange={(event) => setAcknowledged(event.currentTarget.checked)}
          required
          type="checkbox"
        />
        <span>
          I have read and explicitly acknowledge the payment and refund policy
          above.
        </span>
      </label>
      {errorMessage && (
        <p aria-live="polite" className="text-sm text-red-700" role="alert">
          {errorMessage}
        </p>
      )}
      <button
        className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#18314f] px-6 py-3 font-semibold text-white hover:bg-[#10253e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f] disabled:cursor-not-allowed disabled:opacity-50"
        disabled={!acknowledged || isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Connecting to Stripe..." : "Continue to Stripe Checkout"}
      </button>
    </form>
  );
}
