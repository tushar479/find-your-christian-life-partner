import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PublicLayout } from "@/app/_components/public-site";
import { getOnboardingAccess } from "@/lib/onboarding/auth";
import { loadMatchmakingSettings } from "@/lib/member/matchmaking-settings";
import CheckoutForm from "./_components/checkout-form";
import { loadMembershipCheckoutEligibility } from "./eligibility";
import {
  formatMinorAmount,
  formatQuoteExpiry,
  getMembershipCountryCode,
  parseMembershipCheckoutQuote,
} from "./checkout-quote";

function CheckoutMessage({
  title,
  message,
  href = "/membership",
  linkText = "Back to membership",
}: {
  title: string;
  message: string;
  href?: string;
  linkText?: string;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
      <section className="rounded-2xl border border-[#e7e1d6] bg-white p-7 shadow-sm">
        <h1 className="font-serif text-3xl text-[#18314f]">{title}</h1>
        <p className="mt-4 leading-7 text-[#52606d]">{message}</p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e]"
          href={href}
        >
          {linkText}
        </Link>
      </section>
    </main>
  );
}

export default function MembershipCheckoutPage() {
  return (
    <PublicLayout>
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
            <p role="status">Loading your membership quote...</p>
          </main>
        }
      >
        <MembershipCheckoutContent />
      </Suspense>
    </PublicLayout>
  );
}

async function MembershipCheckoutContent() {
  await connection();

  let access: Awaited<ReturnType<typeof getOnboardingAccess>> | null = null;
  let sessionUnavailable = false;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Membership checkout session could not be verified.");
    sessionUnavailable = true;
  }

  if (sessionUnavailable || !access) {
    return (
      <CheckoutMessage
        message="We couldn't verify your session. Please try again."
        title="Membership checkout unavailable"
      />
    );
  }

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status !== "authenticated") {
    return (
      <CheckoutMessage
        message="We couldn't verify your account. Please try again."
        title="Membership checkout unavailable"
      />
    );
  }

  const settings = await loadMatchmakingSettings(access.supabase);
  if (!settings) {
    return (
      <CheckoutMessage
        message="We couldn't verify payment availability. Please try again."
        title="Membership checkout unavailable"
      />
    );
  }
  if (!settings.paymentsEnabled) {
    return (
      <CheckoutMessage
        message="Membership payments are temporarily unavailable. Please check back later."
        title="Membership checkout unavailable"
      />
    );
  }

  const eligibility = await loadMembershipCheckoutEligibility(
    access.supabase,
    access.userId,
  );
  if (eligibility.status === "unavailable") {
    console.error("Membership checkout eligibility lookup failed.", {
      errorCode: eligibility.errorCode,
    });
    return (
      <CheckoutMessage
        message="We couldn't confirm your membership eligibility. Please try again."
        title="Membership checkout unavailable"
      />
    );
  }

  if (eligibility.status === "account-missing") {
    return (
      <CheckoutMessage
        message="We couldn't confirm your account. Please try again."
        title="Membership checkout unavailable"
      />
    );
  }
  if (eligibility.status === "account-ineligible") {
    return (
      <CheckoutMessage
        message="Checkout is available after profile approval and before membership activation."
        title="Membership checkout isn't available"
        href="/account"
        linkText="Go to your account"
      />
    );
  }
  if (
    eligibility.status === "profile-missing"
    || eligibility.status === "profile-unapproved"
  ) {
    return (
      <CheckoutMessage
        message="Your profile must be approved before you can purchase membership."
        title="Membership approval required"
        href="/onboarding/review"
        linkText="View your profile status"
      />
    );
  }

  const countryCode = getMembershipCountryCode(eligibility.countryCode);
  if (!countryCode) {
    return (
      <CheckoutMessage
        message="Update your country of residence before requesting membership pricing."
        title="Country of residence unavailable"
        href="/onboarding/location"
        linkText="Update residence details"
      />
    );
  }

  let quoteData: unknown;
  let quoteUnavailable = false;
  try {
    const quoteResult = await access.supabase.rpc("get_membership_quote", {
      p_country_code: countryCode,
    });
    if (quoteResult.error) {
      console.error("Membership checkout quote creation failed.", {
        errorCode: quoteResult.error.code ?? null,
      });
      quoteUnavailable = true;
    } else {
      quoteData = quoteResult.data;
    }
  } catch {
    console.error("Membership checkout quote creation failed.");
    quoteUnavailable = true;
  }

  if (quoteUnavailable) {
    return (
      <CheckoutMessage
        message="We couldn't load current membership pricing. Please try again."
        title="Pricing unavailable"
      />
    );
  }

  const parsedQuote = parseMembershipCheckoutQuote(
    quoteData,
    countryCode,
  );
  if (parsedQuote.status === "expired") {
    return (
      <CheckoutMessage
        message="This membership quote has expired. Reload the page to request a fresh quote."
        title="Quote expired"
        href="/membership/checkout"
        linkText="Get a fresh quote"
      />
    );
  }
  if (parsedQuote.status !== "ready") {
    console.error("Membership checkout quote response was invalid.");
    return (
      <CheckoutMessage
        message="We couldn't verify the membership quote. Please try again."
        title="Pricing unavailable"
      />
    );
  }

  const quote = parsedQuote.quote;
  const countryName =
    new Intl.DisplayNames(["en"], { type: "region" }).of(quote.countryCode)
    ?? quote.countryCode;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
          Membership checkout
        </p>
        <h1 className="mt-3 font-serif text-4xl text-[#18314f]">
          Review your annual membership
        </h1>
        <p className="mt-4 leading-7 text-[#52606d]">
          Confirm the price and payment policy before continuing to Stripe.
        </p>
      </header>

      <section
        aria-labelledby="membership-quote-heading"
        className="mt-8 rounded-2xl border border-[#e7e1d6] bg-white p-6 shadow-sm sm:p-8"
      >
        <h2
          className="font-serif text-2xl text-[#18314f]"
          id="membership-quote-heading"
        >
          Your membership quote
        </h2>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-slate-600">Country</dt>
            <dd className="mt-1 font-semibold text-[#18314f]">{countryName}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-600">Currency</dt>
            <dd className="mt-1 font-semibold text-[#18314f]">
              {quote.currency}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-600">Annual price</dt>
            <dd className="mt-1 font-semibold text-[#18314f]">
              {formatMinorAmount(quote.baseAmountMinor, quote.currency)}
            </dd>
          </div>
          {quote.discountAmountMinor > 0 && (
            <div>
              <dt className="text-sm text-slate-600">Discount</dt>
              <dd className="mt-1 font-semibold text-[#18314f]">
                -{formatMinorAmount(quote.discountAmountMinor, quote.currency)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-slate-600">Final payable amount</dt>
            <dd className="mt-1 text-xl font-semibold text-[#18314f]">
              {formatMinorAmount(quote.payableAmountMinor, quote.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-600">Membership term</dt>
            <dd className="mt-1 font-semibold text-[#18314f]">
              {quote.termMonths} months
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm text-slate-600">Quote expires</dt>
            <dd className="mt-1 font-semibold text-[#18314f]">
              {formatQuoteExpiry(quote.expiresAt)}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="membership-payment-policy-heading"
        className="mt-6 rounded-2xl border border-[#d9c9a7] bg-[#fbf8f0] p-6"
      >
        <h2
          className="font-semibold text-[#18314f]"
          id="membership-payment-policy-heading"
        >
          Payment and refund policy
        </h2>
        <p className="mt-3 leading-7 text-[#4c5865]">
          One-time payment for 12 months of membership. No automatic renewal.
          Membership fees are generally non-refundable once activated, except
          where required by law.
        </p>
      </section>

      <CheckoutForm quoteId={quote.quoteId} />
    </main>
  );
}
