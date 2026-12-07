import type { Metadata } from "next";
import {
  PrimaryButton,
  PublicLayout,
  SectionHeading,
} from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "Membership | Find Your Christian Life Partner",
  description:
    "Learn when annual membership is available and how pricing and activation work.",
};

const points = [
  {
    title: "Payment follows approval",
    description:
      "There is no payment required to submit your profile for administrative review.",
  },
  {
    title: "Country-specific pricing",
    description:
      "Pricing varies across India, Canada, the United States, and other markets.",
  },
  {
    title: "Activation is a separate step",
    description:
      "Administrative approval alone does not activate membership or unlock member discovery.",
  },
  {
    title: "Annual membership",
    description:
      "The membership term and expiry details will be displayed before payment.",
  },
];

export default function MembershipPage() {
  return (
    <PublicLayout>
      <main>
        <section className="bg-[#f8f6f1] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
              Membership
            </p>
            <h1 className="mt-4 font-serif text-4xl leading-tight text-[#18314f] sm:text-6xl">
              A clear commitment, after approval
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#4c5865]">
              Annual membership is available after your profile has been
              administratively approved. No checkout or payment is required
              to submit your profile for review.
            </p>
          </div>
        </section>
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-7xl">
            <SectionHeading
              description="We will show the applicable membership details before you decide whether to pay."
              eyebrow="What to expect"
              title="Understand membership before you commit"
            />
            <div className="mt-12 grid gap-5 sm:grid-cols-2">
              {points.map((point, index) => (
                <article
                  className="rounded-2xl border border-[#e7e1d6] bg-[#fbfaf7] p-7"
                  key={point.title}
                >
                  <p className="font-serif text-3xl text-[#b38a45]">
                    0{index + 1}
                  </p>
                  <h2 className="mt-5 text-lg font-semibold text-[#18314f]">
                    {point.title}
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[#52606d]">
                    {point.description}
                  </p>
                </article>
              ))}
            </div>
            <p className="mx-auto mt-10 max-w-2xl rounded-xl border border-[#d9c9a7] bg-[#fbf8f0] p-5 text-center font-semibold leading-7 text-[#18314f]">
              Membership pricing will be displayed before payment.
            </p>
            <p className="mx-auto mt-5 max-w-2xl text-center text-sm leading-6 text-[#65717d]">
              Payment methods and renewal options will be described when the
              membership payment flow is available. No payment is collected on
              this page.
            </p>
            <div className="mt-8 text-center">
              <PrimaryButton href="/how-it-works">See How It Works</PrimaryButton>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
