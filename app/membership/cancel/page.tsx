import Link from "next/link";
import { PublicLayout } from "@/app/_components/public-site";

export default function MembershipCancelPage() {
  return (
    <PublicLayout>
      <main className="mx-auto w-full max-w-2xl px-5 py-16 sm:px-8">
        <section
          aria-labelledby="membership-cancel-heading"
          className="rounded-2xl border border-[#e7e1d6] bg-white p-7 shadow-sm sm:p-9"
        >
          <h1
            className="font-serif text-3xl text-[#18314f]"
            id="membership-cancel-heading"
          >
            Checkout cancelled
          </h1>
          <p className="mt-4 leading-7 text-[#52606d]">
            This Checkout session was cancelled. Your membership has not been
            activated; activation only follows payment verification by our
            trusted Stripe webhook.
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#18314f] px-5 py-2.5 font-semibold text-white hover:bg-[#10253e]"
            href="/membership/checkout"
          >
            Return to membership checkout
          </Link>
        </section>
      </main>
    </PublicLayout>
  );
}
