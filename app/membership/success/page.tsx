import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PublicLayout } from "@/app/_components/public-site";
import { getOnboardingAccess } from "@/lib/onboarding/auth";

export default function MembershipSuccessPage() {
  return (
    <PublicLayout>
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-2xl px-5 py-16 sm:px-8">
            <p role="status">Checking your payment status...</p>
          </main>
        }
      >
        <MembershipSuccessContent />
      </Suspense>
    </PublicLayout>
  );
}

async function MembershipSuccessContent() {
  await connection();

  let access: Awaited<ReturnType<typeof getOnboardingAccess>> | null = null;
  let sessionUnavailable = false;
  try {
    access = await getOnboardingAccess();
  } catch {
    console.error("Membership payment status session could not be verified.");
    sessionUnavailable = true;
  }

  if (sessionUnavailable || !access) {
    return <PaymentPendingMessage />;
  }

  if (access.status === "unauthenticated") {
    redirect("/login");
  }
  if (access.status === "email-unconfirmed") {
    redirect("/account");
  }
  if (access.status !== "authenticated") {
    return <PaymentPendingMessage />;
  }

  let membershipActivated = false;
  let statusLookupFailed = false;
  try {
    const result = await access.supabase
      .from("users")
      .select("account_status")
      .eq("id", access.userId)
      .maybeSingle();

    if (result.error) {
      console.error("Membership payment status lookup failed.");
      statusLookupFailed = true;
    } else {
      membershipActivated = result.data?.account_status === "active";
    }
  } catch {
    console.error("Membership payment status lookup failed.");
    statusLookupFailed = true;
  }

  if (statusLookupFailed) {
    return <PaymentPendingMessage />;
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-16 sm:px-8">
      <section
        aria-labelledby="membership-success-heading"
        className="rounded-2xl border border-[#e7e1d6] bg-white p-7 shadow-sm sm:p-9"
        role="status"
      >
        <h1
          className="font-serif text-3xl text-[#18314f]"
          id="membership-success-heading"
        >
          {membershipActivated
            ? "Membership activated"
            : "Payment verification pending"}
        </h1>
        <p className="mt-4 leading-7 text-[#52606d]">
          {membershipActivated
            ? "Our trusted payment processing has confirmed your payment and membership activation."
            : "Your payment is not yet confirmed. Membership remains inactive until our trusted Stripe webhook verifies the payment and activates your account."}
        </p>
        <p className="mt-3 text-sm leading-6 text-[#65717d]">
          This page does not activate membership. A Checkout redirect or
          session identifier is not proof of payment.
        </p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e]"
          href="/account"
        >
          Go to your account
        </Link>
      </section>
    </main>
  );
}

function PaymentPendingMessage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-16 sm:px-8">
      <section
        aria-labelledby="membership-success-heading"
        className="rounded-2xl border border-[#e7e1d6] bg-white p-7 shadow-sm sm:p-9"
        role="status"
      >
        <h1
          className="font-serif text-3xl text-[#18314f]"
          id="membership-success-heading"
        >
          Payment verification pending
        </h1>
        <p className="mt-4 leading-7 text-[#52606d]">
          We couldn&apos;t confirm activation yet. Membership remains inactive until
          our trusted Stripe webhook verifies the payment.
        </p>
        <Link
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e]"
          href="/account"
        >
          Go to your account
        </Link>
      </section>
    </main>
  );
}
