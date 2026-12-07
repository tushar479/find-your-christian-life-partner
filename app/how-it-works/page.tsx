import type { Metadata } from "next";
import Link from "next/link";
import {
  PrimaryButton,
  PublicLayout,
  SectionHeading,
} from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "How It Works | Find Your Christian Life Partner",
  description:
    "Understand the registration, verification, review, payment, activation, and discovery journey.",
};

const journey = [
  {
    title: "Registration",
    description: "Create an account to begin your private profile journey.",
  },
  {
    title: "Email verification",
    description: "Confirm the email address associated with your account.",
  },
  {
    title: "Phone verification",
    description: "Verify your phone number as part of your profile setup.",
  },
  {
    title: "Profile completion",
    description: "Add the required information to present yourself thoughtfully.",
  },
  {
    title: "Photo upload",
    description: "Upload profile photos for the review process.",
  },
  {
    title: "Consent",
    description:
      "Review and accept the current required documents when they are published.",
  },
  {
    title: "Administrative review",
    description:
      "Submit your completed profile for review. Approval does not activate membership.",
  },
  {
    title: "Annual payment",
    description:
      "If approved, review the country-specific membership pricing before paying.",
  },
  {
    title: "Membership activation",
    description:
      "Membership becomes active only after payment is verified and activation is completed.",
  },
  {
    title: "Member discovery",
    description:
      "Connect with eligible members after your membership is active.",
  },
];

export default function HowItWorksPage() {
  return (
    <PublicLayout>
      <main>
        <section className="bg-[#f8f6f1] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
              The member journey
            </p>
            <h1 className="mt-4 font-serif text-4xl leading-tight text-[#18314f] sm:text-6xl">
              Clear steps, considered at every stage
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#4c5865]">
              Take the process at your own pace. You will know what is
              expected before moving to the next step.
            </p>
          </div>
        </section>
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-5xl">
            <SectionHeading
              eyebrow="From account to connection"
              title="Your path, in order"
            />
            <ol className="relative mt-12 space-y-4 before:absolute before:bottom-6 before:left-[1.05rem] before:top-6 before:w-px before:bg-[#d9c9a7] sm:space-y-5">
              {journey.map((step, index) => (
                <li className="relative flex gap-5 sm:gap-7" key={step.title}>
                  <span className="z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d9c9a7] bg-[#fbf8f0] font-serif text-sm text-[#80622f]">
                    {index + 1}
                  </span>
                  <div className="mb-1 flex-1 rounded-2xl border border-[#e9e4da] bg-[#fbfaf7] p-5 sm:p-6">
                    <h2 className="font-serif text-xl text-[#18314f] sm:text-2xl">
                      {step.title}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-[#52606d]">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <aside className="mt-10 rounded-2xl border border-[#d9c9a7] bg-[#fbf8f0] p-6 sm:p-7">
              <h2 className="font-semibold text-[#18314f]">
                Approval is not activation
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#52606d]">
                Administrative approval is followed by annual membership
                payment. Member discovery is not available until verified
                payment and membership activation are complete.
              </p>
            </aside>
            <div className="mt-9 text-center">
              <PrimaryButton href="/signup">Begin Your Journey</PrimaryButton>
              <p className="mt-4 text-sm text-[#65717d]">
                Already registered?{" "}
                <Link
                  className="font-semibold text-[#18314f] underline decoration-[#b38a45] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18314f]"
                  href="/login"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
