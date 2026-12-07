import type { Metadata } from "next";
import { PublicLayout, SectionHeading } from "@/app/_components/public-site";

export const metadata: Metadata = {
  title: "Contact | Find Your Christian Life Partner",
  description:
    "Find updates about contacting Find Your Christian Life Partner support.",
};

export default function ContactPage() {
  return (
    <PublicLayout>
      <main>
        <section className="bg-[#f8f6f1] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#92713a]">
              Contact
            </p>
            <h1 className="mt-4 font-serif text-4xl leading-tight text-[#18314f] sm:text-6xl">
              We&apos;re preparing our support channels
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#4c5865]">
              A verified support contact will be published here once it is
              configured. We do not currently publish a support email, phone
              number, or physical address.
            </p>
          </div>
        </section>
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
          <div className="mx-auto max-w-4xl rounded-3xl border border-[#e7e1d6] bg-[#fbfaf7] p-7 sm:p-10">
            <SectionHeading
              align="left"
              description="Please do not send passwords, verification codes, or sensitive account information through an unverified channel."
              eyebrow="Support information"
              title="A contact route will be added here"
            />
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
